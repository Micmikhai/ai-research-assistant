import { NextResponse } from "next/server";
import { runResearch } from "@/lib/server/research";
import { AppError } from "@/lib/server/errors";

/* ==========================================================================
   POST /api/research
   The backend entry point. It only does three things:
     1. Parse and validate the incoming JSON body.
     2. Hand the question to the research service.
     3. Return JSON, or a structured error.

   In Next.js 16 a Route Handler is a plain function that receives the Web
   `Request` and returns a Web `Response`. No body parser is needed.
   ========================================================================== */

const MIN_QUESTION_LENGTH = 3;
const MAX_QUESTION_LENGTH = 300;

// Search + LLM can take 30+ seconds on free models. Hosting platforms use this
// value to set the request timeout, so requests are not cut off mid-answer.
export const maxDuration = 60;

function jsonError(status, message, code) {
  return NextResponse.json({ error: { message, code } }, { status });
}

export async function POST(request) {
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

  try {
    const result = await runResearch(question);
    return NextResponse.json(result);
  } catch (error) {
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
