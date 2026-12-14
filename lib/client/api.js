/* ==========================================================================
   CLIENT API WRAPPER  (lib/client/ — runs in the browser)
   Small functions the browser calls. Nothing secret lives here: these fetch
   calls go to our own Next.js API routes, which run on the server.
   Anything in lib/server/ must never be imported from this side.
   ========================================================================== */

/**
 * Ask the backend to research a question.
 * Returns { question, answer, sources } or throws an Error with a readable
 * message that the UI can show to the user.
 */
export async function requestResearch(question) {
  let response;

  try {
    response = await fetch("/api/research", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question })
    });
  } catch {
    // The request never reached the server (offline, server down, etc).
    throw new Error("Could not reach the server. Check your connection.");
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const message =
      data?.error?.message || "The research request failed. Please try again.";
    throw new Error(message);
  }

  return data;
}
