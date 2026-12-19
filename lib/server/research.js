import { searchWeb } from "./tavily";
import { buildMessages } from "./prompt";
import { askModel } from "./llm";

/* ==========================================================================
   RESEARCH SERVICE  (lib/server/ — server only)
   The single place where research happens. The route handler stays thin and
   this function grows as the phases progress:

     Phase 2: mock sources + mock answer
     Phase 3: real Tavily sources + placeholder answer
     Phase 4: real Tavily sources + AI-written answer   <- we are here

   Flow: search the web -> put the sources in a prompt -> ask the model ->
   return the answer plus the sources, so the UI can show both.

   Follow-up questions arrive with the earlier exchanges of the same
   conversation. They are used twice:
     1. to build a search query that still names the conversation's subject
        ("Show the skeptics' case" alone would search for nothing useful), and
     2. to give the model the context it needs to interpret the follow-up.
   ========================================================================== */

// Tavily accepts queries up to 400 characters.
const MAX_SEARCH_QUERY_LENGTH = 400;

/** Strip fields the browser does not need (full page text stays server-side). */
function toPublicSource({ id, title, url, snippet }) {
  return { id, title, url, snippet };
}

/**
 * Pair a follow-up with the conversation's opening question so the search
 * engine knows what the user is actually asking about.
 */
export function buildSearchQuery(question, history = []) {
  const followUp = String(question || "").trim();
  const subject = String(history?.[0]?.question || "")
    .replace(/\s+/g, " ")
    .trim();

  if (!subject) {
    return followUp;
  }

  const combined = `${subject} — ${followUp}`;

  if (combined.length <= MAX_SEARCH_QUERY_LENGTH) {
    return combined;
  }

  // Keep the whole follow-up; trim the subject to fit.
  const room = MAX_SEARCH_QUERY_LENGTH - followUp.length - 3;

  if (room < 20) {
    return followUp.slice(0, MAX_SEARCH_QUERY_LENGTH);
  }

  return `${subject.slice(0, room).trimEnd()} — ${followUp}`;
}

/**
 * Run a research question and return { question, answer, sources }.
 * `history` is the earlier exchanges of the same conversation (oldest first).
 */
export async function runResearch(question, { history = [] } = {}) {
  // 1. Find relevant pages and their extracted text.
  const sources = await searchWeb(buildSearchQuery(question, history));

  // 2. Decide how the model should read them, with earlier context for
  //    follow-up questions.
  const messages = buildMessages(question, sources, history);

  // 3. Get a cited answer written from those sources only.
  const answer = await askModel(messages);

  return {
    question,
    answer,
    sources: sources.map(toPublicSource)
  };
}
