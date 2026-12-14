import { AppError } from "./errors";

/* ==========================================================================
   LLM CALL (OpenRouter)  (lib/server/ — server only)
   OpenRouter exposes one OpenAI-compatible API in front of many models.

   Free models share upstream pools, so any single one can be rate limited at
   any moment. Instead of failing, we try a short list of models in order and
   use the first one that answers. Set OPENROUTER_MODEL to a comma-separated
   list to control the order (first = preferred).

   API docs: https://openrouter.ai/docs/api-reference/chat-completion
   ========================================================================== */

const OPENROUTER_ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";
const REQUEST_TIMEOUT_MS = 45_000;
const DEFAULT_MODELS = [
  "nvidia/nemotron-3-ultra-550b-a55b:free",
  "google/gemma-4-31b-it:free",
  "recursive/flint-v1.1:free"
];

// Failures worth retrying with a different model. An invalid key or a bad
// model id will not improve by trying again.
const RETRYABLE_CODES = new Set([
  "llm_rate_limited",
  "llm_failed",
  "llm_empty",
  "llm_unreachable",
  "llm_timeout"
]);

function getModels() {
  const fromEnv = String(process.env.OPENROUTER_MODEL || "")
    .split(",")
    .map((model) => model.trim())
    .filter(Boolean);

  return fromEnv.length > 0 ? fromEnv : DEFAULT_MODELS;
}

/** One request to one model. Throws AppError on failure. */
async function callModel(model, messages, apiKey) {
  let response;

  try {
    response = await fetch(OPENROUTER_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        // OpenRouter uses this for attribution on its dashboard.
        "X-Title": "AI Research Assistant"
      },
      body: JSON.stringify({
        model,
        messages,
        // Low temperature = more grounded, less creative. Right for research.
        temperature: 0.2,
        // The prompt asks for under 200 words; this cap leaves headroom so a
        // compliant answer is never cut off mid-sentence.
        max_tokens: 900
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
  } catch (error) {
    const timedOut = error.name === "TimeoutError";
    throw new AppError(
      504,
      timedOut
        ? "The AI model took too long to respond. Please try again."
        : "Could not reach the AI model provider.",
      timedOut ? "llm_timeout" : "llm_unreachable"
    );
  }

  if (response.status === 401 || response.status === 403) {
    throw new AppError(
      502,
      "The AI provider rejected the API key.",
      "llm_unauthorized"
    );
  }

  if (response.status === 429) {
    throw new AppError(
      429,
      "Every configured AI model is rate limited right now. Please try again in a minute.",
      "llm_rate_limited"
    );
  }

  if (!response.ok) {
    // OpenRouter explains the real problem (unknown model id, upstream error).
    // Log it for us, but keep the browser message simple.
    const detail = await response.text().catch(() => "");
    console.error(
      `OpenRouter error ${response.status} for ${model}:`,
      detail.slice(0, 400)
    );

    throw new AppError(
      502,
      `The AI model returned an error (${response.status}).`,
      "llm_failed"
    );
  }

  const data = await response.json().catch(() => null);
  const choice = data?.choices?.[0];
  const answer = choice?.message?.content?.trim();

  if (choice?.finish_reason === "length") {
    console.warn(
      `Model ${model} hit the max_tokens limit; the answer may be truncated.`
    );
  }

  if (!answer) {
    throw new AppError(
      502,
      "The AI model returned an empty answer.",
      "llm_empty"
    );
  }

  return answer;
}

/**
 * Ask the model chain to answer using the given messages.
 * Returns the answer as a plain string.
 */
export async function askModel(messages) {
  const apiKey = process.env.OPENROUTER_API_KEY;

  if (!apiKey) {
    throw new AppError(
      500,
      "The AI model is not configured. Add OPENROUTER_API_KEY to .env.local.",
      "llm_not_configured"
    );
  }

  const models = getModels();
  let lastError = null;

  for (const model of models) {
    try {
      return await callModel(model, messages, apiKey);
    } catch (error) {
      if (!(error instanceof AppError) || !RETRYABLE_CODES.has(error.code)) {
        throw error;
      }

      // Try the next model, and leave a trail for debugging.
      console.warn(`Model ${model} failed (${error.code}); trying the next one.`);
      lastError = error;
    }
  }

  throw lastError;
}
