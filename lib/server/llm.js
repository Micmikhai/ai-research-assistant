import { AppError } from "./errors";

/* ==========================================================================
   LLM CALL (OpenRouter)  (lib/server/ — server only)
   OpenRouter exposes one OpenAI-compatible API in front of many models.

   Free models share upstream pools, so any single one can be rate limited at
   any moment. Instead of failing, we try a short list of models in order and
   use the first one that answers. Set OPENROUTER_MODEL to a comma-separated
   list to control the order (first = preferred).

   Two things this file has to get right on free models:

   1. Reasoning models count hidden "thinking" tokens against max_tokens. If
      thinking uses up the whole cap, the reply is empty even though the HTTP
      request succeeded. So we first ask for reasoning to be disabled (fast),
      and if the endpoint requires reasoning we retry it with low effort and
      a larger cap.

   2. The chain shares one time budget. The route's maxDuration is 60s and web
      search can take up to 15s before this runs, so we stop trying long before
      the platform would kill the function mid-chain.

   API docs: https://openrouter.ai/docs/api-reference/chat-completion
   ========================================================================== */

const OPENROUTER_ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";

// Whole-chain budget. Search (<=15s) + this (<=38s) + loading context and
// saving history (~3s) stays under maxDuration = 60s.
const TOTAL_BUDGET_MS = 38_000;
const MAX_ATTEMPT_MS = 22_000;
const MIN_ATTEMPT_MS = 5_000;

// The prompt asks for under 200 words (~300 tokens). Without reasoning,
// 1200 tokens leaves plenty of headroom. With low-effort reasoning, 1600
// covers both the thinking and the answer.
const FAST_MAX_TOKENS = 1200;
const REASONING_MAX_TOKENS = 1600;
const NO_REASONING = { enabled: false, exclude: true };
const LOW_REASONING = { effort: "low" };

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
async function callModel(
  model,
  messages,
  apiKey,
  { timeoutMs, maxTokens, reasoning }
) {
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
        max_tokens: maxTokens,
        ...(reasoning ? { reasoning } : {})
      }),
      signal: AbortSignal.timeout(timeoutMs)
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

    // Some endpoints refuse to turn reasoning off. The chain catches this
    // code and retries the same model with low-effort reasoning, so it is an
    // expected step rather than an error worth logging as one.
    if (response.status === 400 && /reasoning/i.test(detail)) {
      console.warn(
        `Model ${model} requires reasoning; retrying it with low effort.`
      );
      throw new AppError(
        502,
        "This AI model requires reasoning.",
        "llm_reasoning_required"
      );
    }

    // OpenRouter explains the real problem (unknown model id, upstream error).
    // Log it for us, but keep the browser message simple.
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

  // Reading the body can also be cut off by the attempt timeout (headers
  // arrived, model still writing). Do not swallow that as an empty answer:
  // an aborted read is a timeout, and reporting it as "empty" is misleading.
  let raw;
  try {
    raw = await response.text();
  } catch (error) {
    const timedOut =
      error.name === "TimeoutError" || error.name === "AbortError";
    throw new AppError(
      504,
      timedOut
        ? "The AI model took too long to respond. Please try again."
        : "Could not reach the AI model provider.",
      timedOut ? "llm_timeout" : "llm_unreachable"
    );
  }

  if (!raw.trim()) {
    console.warn(`Model ${model} returned HTTP 200 with an empty body.`);
    throw new AppError(
      502,
      "The AI model returned an empty answer.",
      "llm_empty"
    );
  }

  let data = null;
  try {
    data = JSON.parse(raw);
  } catch {
    // Leave data as null; the diagnostics below will log the raw body.
  }

  const choice = data?.choices?.[0];
  const answer = choice?.message?.content?.trim();

  if (choice?.finish_reason === "length") {
    console.warn(
      `Model ${model} hit the max_tokens limit ` +
        `(reasoning_tokens=${
          data?.usage?.completion_tokens_details?.reasoning_tokens ?? "?"
        }); the answer may be truncated.`
    );
  }

  if (!answer) {
    const detail = data?.error
      ? JSON.stringify(data.error)
      : raw.replace(/\s+/g, " ").slice(0, 300);

    console.warn(
      `Model ${model} returned an empty answer ` +
        `(finish_reason=${choice?.finish_reason ?? "unknown"}, ` +
        `reasoning_tokens=${
          data?.usage?.completion_tokens_details?.reasoning_tokens ?? "?"
        }, body=${detail || "<empty>"}).`
    );

    throw new AppError(
      502,
      "The AI model returned an empty answer.",
      "llm_empty"
    );
  }

  return answer;
}

/**
 * Turn the per-model failure trail into one honest error for the browser.
 * Reporting only the last model's error made it look like the chain never ran.
 */
function summarizeFailures(attempts) {
  if (attempts.length === 0) {
    return new AppError(
      504,
      "The AI models ran out of time. Please try again.",
      "llm_timeout"
    );
  }

  const codes = new Set(attempts.map((attempt) => attempt.code));

  if (codes.size === 1) {
    const code = attempts[0].code;

    if (code === "llm_rate_limited") {
      return new AppError(
        429,
        "Every configured AI model is rate limited right now. Please try again in a minute.",
        "llm_rate_limited"
      );
    }

    if (code === "llm_timeout") {
      return new AppError(
        504,
        "The AI model took too long to answer. Please try again.",
        "llm_timeout"
      );
    }

    if (code === "llm_empty") {
      return new AppError(
        502,
        "Every configured AI model returned an empty answer. Please try again.",
        "llm_empty"
      );
    }

    return new AppError(
      502,
      "The AI model returned an error. Please try again.",
      "llm_failed"
    );
  }

  const sawEmpty = codes.has("llm_empty");

  return new AppError(
    502,
    sawEmpty
      ? "The AI models Mira tried were busy or returned an empty answer. Please try again in a minute."
      : "The AI models Mira tried were busy or timed out. Please try again in a minute.",
    "llm_unavailable"
  );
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
  const deadline = Date.now() + TOTAL_BUDGET_MS;
  const attempts = [];

  for (let index = 0; index < models.length; index += 1) {
    const model = models[index];
    const remaining = deadline - Date.now();

    if (remaining < MIN_ATTEMPT_MS) {
      console.warn(
        `Skipping remaining models: only ${remaining}ms of the AI budget left.`
      );
      break;
    }

    // Split what is left between the models still waiting, so an early slow
    // failure cannot starve the rest of the chain.
    const modelsLeft = models.length - index;
    const timeoutMs = Math.max(
      MIN_ATTEMPT_MS,
      Math.min(MAX_ATTEMPT_MS, Math.floor(remaining / modelsLeft))
    );

    try {
      return await callModel(model, messages, apiKey, {
        timeoutMs,
        maxTokens: FAST_MAX_TOKENS,
        reasoning: NO_REASONING
      });
    } catch (fastError) {
      let error = fastError;

      // Reasoning is mandatory for this endpoint: retry it with low effort.
      if (error instanceof AppError && error.code === "llm_reasoning_required") {
        const fallbackRemaining = deadline - Date.now();

        if (fallbackRemaining >= MIN_ATTEMPT_MS) {
          // Give the mandatory-reasoning retry all the time still left in the
          // chain budget: thinking + answering is slower than a plain call.
          const fallbackTimeout = Math.max(
            MIN_ATTEMPT_MS,
            Math.min(TOTAL_BUDGET_MS, fallbackRemaining - 500)
          );

          try {
            return await callModel(model, messages, apiKey, {
              timeoutMs: fallbackTimeout,
              maxTokens: REASONING_MAX_TOKENS,
              reasoning: LOW_REASONING
            });
          } catch (reasoningError) {
            error =
              reasoningError instanceof AppError &&
              reasoningError.code === "llm_reasoning_required"
                ? new AppError(
                    502,
                    "The AI model could not run with low reasoning.",
                    "llm_failed"
                  )
                : reasoningError;
          }
        } else {
          error = new AppError(
            504,
            "The AI models ran out of time. Please try again.",
            "llm_timeout"
          );
        }
      }

      if (!(error instanceof AppError) || !RETRYABLE_CODES.has(error.code)) {
        throw error;
      }

      attempts.push({ model, code: error.code });
      console.warn(`Model ${model} failed (${error.code}); trying the next one.`);
    }
  }

  console.warn(
    `AI model chain exhausted: ${
      attempts.map((attempt) => `${attempt.model}=${attempt.code}`).join(", ") ||
      "no attempt had enough time left"
    }`
  );

  throw summarizeFailures(attempts);
}
