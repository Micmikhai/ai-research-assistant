import { AppError } from "./errors";

/* ==========================================================================
   TAVILY SEARCH  (lib/server/ — server only)
   Tavily is a search API built for AI apps: you send a query, it returns the
   most relevant pages plus their extracted text. That text is what the LLM
   will read in Phase 4.

   API docs: https://docs.tavily.com/documentation/api-reference/endpoint/search

   Only API routes may import this file, because it reads API keys from the
   server environment.
   ========================================================================== */

const TAVILY_ENDPOINT = "https://api.tavily.com/search";
const REQUEST_TIMEOUT_MS = 15_000;
const SNIPPET_LENGTH = 280;

function truncate(text, length) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  return clean.length > length ? `${clean.slice(0, length)}…` : clean;
}

/** Only plain web links are rendered in the sources panel. */
function safeHttpUrl(value) {
  try {
    const url = new URL(String(value || ""));
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }
    return url.href;
  } catch {
    return null;
  }
}

/**
 * Search the web with Tavily.
 * Returns an array of sources: { id, title, url, snippet, content }.
 */
export async function searchWeb(query, { maxResults = 5 } = {}) {
  const apiKey = process.env.TAVILY_API_KEY;

  if (!apiKey) {
    throw new AppError(
      500,
      "Web search is not configured. Add TAVILY_API_KEY to .env.local.",
      "search_not_configured"
    );
  }

  let response;

  try {
    response = await fetch(TAVILY_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        query,
        max_results: maxResults,
        // "basic" costs 1 credit; "advanced" costs 2 and is unnecessary here.
        search_depth: "basic",
        include_answer: false,
        include_raw_content: false
      }),
      // Give up after 15 seconds instead of hanging forever.
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
  } catch (error) {
    const timedOut = error.name === "TimeoutError";
    throw new AppError(
      504,
      timedOut
        ? "The web search timed out. Please try again."
        : "Could not reach the web search service.",
      timedOut ? "search_timeout" : "search_unreachable"
    );
  }

  if (response.status === 401 || response.status === 403) {
    throw new AppError(
      502,
      "The web search service rejected the API key.",
      "search_unauthorized"
    );
  }

  if (response.status === 429) {
    throw new AppError(
      429,
      "The search quota is exhausted. Please try again later.",
      "search_rate_limited"
    );
  }

  if (!response.ok) {
    throw new AppError(
      502,
      `The web search service returned an error (${response.status}).`,
      "search_failed"
    );
  }

  const data = await response.json().catch(() => null);
  const results = Array.isArray(data?.results) ? data.results : [];

  // Drop results without an http(s) URL before they reach the sources panel.
  const usable = results
    .map((result) => ({ ...result, url: safeHttpUrl(result.url) }))
    .filter((result) => result.url);

  if (usable.length === 0) {
    throw new AppError(
      404,
      "No sources were found for that question. Try rephrasing it.",
      "no_results"
    );
  }

  return usable.map((result, index) => ({
    id: index + 1,
    title: result.title || result.url,
    url: result.url,
    snippet: truncate(result.content, SNIPPET_LENGTH),
    // Full extracted page text, used for the LLM prompt in Phase 4.
    content: result.content || ""
  }));
}
