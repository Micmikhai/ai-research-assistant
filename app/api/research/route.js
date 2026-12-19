import { NextResponse } from "next/server";
import { runResearch } from "@/lib/server/research";
import { AppError } from "@/lib/server/errors";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getCurrentUser } from "@/lib/supabase/server";
import { consumeResearchQuota, releaseResearchQuota } from "@/lib/server/rate-limit";
import { saveExchange, getConversation } from "@/lib/server/history";

/* ==========================================================================
   POST /api/research
   The backend entry point. It:
     1. Checks the signed-in user (login is required).
     2. Parses and validates the incoming JSON body.
     3. Reserves a rate-limit slot in Postgres.
     4. Runs the research service (Tavily -> OpenRouter).
     5. Saves the exchange to the user's history.
     6. Returns JSON, or a structured error.

   In Next.js 16 a Route Handler is a plain function that receives the Web
   `Request` and returns a Web `Response`. No body parser is needed.
   ========================================================================== */

const MIN_QUESTION_LENGTH = 3;
const MAX_QUESTION_LENGTH = 300;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Search + LLM can take 30+ seconds on free models. Hosting platforms use this
// value to set the request timeout, so requests are not cut off mid-answer.
export const maxDuration = 60;

function jsonError(status, message, code, headers = {}) {
  return NextResponse.json({ error: { message, code } }, { status, headers });
}

export async function POST(request) {
  if (!isSupabaseConfigured()) {
    return jsonError(
      503,
      "Login is not configured yet. Add your Supabase settings to .env.local.",
      "auth_not_configured"
    );
  }

  const user = await getCurrentUser();

  if (!user) {
    return jsonError(
      401,
      "Please sign in to ask a question.",
      "not_authenticated"
    );
  }

  let body;

  try {
    body = await request.json();
  } catch {
    // Thrown when the body is not valid JSON.
    return jsonError(400, "Request body must be valid JSON.", "invalid_json");
  }

  const question =
    typeof body?.question === "string" ? body.question.trim() : "";

  if (question.length < MIN_QUESTION_LENGTH) {
    return jsonError(
      400,
      `Please ask a question with at least ${MIN_QUESTION_LENGTH} characters.`,
      "question_too_short"
    );
  }

  if (question.length > MAX_QUESTION_LENGTH) {
    return jsonError(
      400,
      `Questions are limited to ${MAX_QUESTION_LENGTH} characters.`,
      "question_too_long"
    );
  }

  // Only continue an existing conversation when the id looks valid. Anything
  // else starts a fresh conversation.
  const conversationId =
    typeof body?.conversationId === "string" &&
    UUID_PATTERN.test(body.conversationId)
      ? body.conversationId
      : null;

  let quota;

  try {
    quota = await consumeResearchQuota(user.id);
  } catch (error) {
    console.error("Could not check rate limit:", error);
    return jsonError(
      503,
      "Could not check your question limit right now. Please try again.",
      "rate_limit_unavailable"
    );
  }

  if (!quota.allowed) {
    const retryAfterSeconds = Math.max(1, quota.retryAfterSeconds);
    const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));

    return jsonError(
      429,
      `You've reached your question limit. Try again in about ${minutes} ${
        minutes === 1 ? "minute" : "minutes"
      }.`,
      "rate_limited",
      { "Retry-After": String(retryAfterSeconds) }
    );
  }

  try {
    // Follow-up questions need the earlier exchanges of this conversation so
    // the search and the prompt know what the user is referring to. Loading
    // history is best-effort: if it fails, the question is answered standalone.
    let history = [];

    if (conversationId) {
      try {
        const existing = await getConversation(user.id, conversationId);
        history = existing?.messages ?? [];
      } catch (historyError) {
        console.error("Could not load conversation context:", historyError);
      }
    }

    const result = await runResearch(question, { history });

    // Saving is best-effort: if history storage fails, the user still gets
    // their answer. The error is logged for us to investigate.
    let savedConversationId = conversationId;

    try {
      savedConversationId = await saveExchange({
        userId: user.id,
        conversationId,
        question,
        answer: result.answer,
        sources: result.sources
      });
    } catch (saveError) {
      console.error("Could not save conversation:", saveError);
    }

    return NextResponse.json({
      ...result,
      conversationId: savedConversationId
    });
  } catch (error) {
    // The research call failed, so the reserved slot should not count.
    try {
      await releaseResearchQuota(user.id, quota.requestId);
    } catch (releaseError) {
      console.error("Could not release rate-limit slot:", releaseError);
    }

    // Expected, user-facing failures (missing key, quota, timeout, no results).
    if (error instanceof AppError) {
      return jsonError(error.status, error.message, error.code);
    }

    // Unexpected failures: log the details, never send them to the browser.
    console.error("Research failed:", error);
    return jsonError(
      502,
      "The research request failed. Please try again.",
      "research_failed"
    );
  }
}
