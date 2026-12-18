/* ==========================================================================
   CLIENT API WRAPPER  (lib/client/ — runs in the browser)
   Small functions the browser calls. Nothing secret lives here: these fetch
   calls go to our own Next.js API routes, which run on the server.
   Anything in lib/server/ must never be imported from this side.
   ========================================================================== */

async function throwResponseError(response) {
  const data = await response.json().catch(() => null);
  const message =
    data?.error?.message || "The request failed. Please try again.";
  const error = new Error(message);
  error.status = response.status;
  error.code = data?.error?.code;
  throw error;
}

/**
 * Ask the backend to research a question. Pass the current conversation id
 * to append to it; omit it to start a new conversation.
 * Returns { question, answer, sources, conversationId }.
 */
export async function requestResearch(question, conversationId) {
  let response;

  try {
    response = await fetch("/api/research", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question,
        conversationId: conversationId || undefined
      })
    });
  } catch {
    // The request never reached the server (offline, server down, etc).
    throw new Error("Could not reach the server. Check your connection.");
  }

  if (!response.ok) {
    await throwResponseError(response);
  }

  return response.json();
}

/** The signed-in user's saved conversations, newest first. */
export async function requestConversations() {
  let response;

  try {
    response = await fetch("/api/conversations");
  } catch {
    throw new Error("Could not reach the server. Check your connection.");
  }

  if (!response.ok) {
    await throwResponseError(response);
  }

  return response.json();
}

/** One saved conversation with its question/answer pairs. */
export async function requestConversation(id) {
  let response;

  try {
    response = await fetch(`/api/conversations/${encodeURIComponent(id)}`);
  } catch {
    throw new Error("Could not reach the server. Check your connection.");
  }

  if (!response.ok) {
    await throwResponseError(response);
  }

  return response.json();
}
