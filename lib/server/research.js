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
   ========================================================================== */

/** Strip fields the browser does not need (full page text stays server-side). */
function toPublicSource({ id, title, url, snippet }) {
  return { id, title, url, snippet };
}

/**
 * Run a research question and return { question, answer, sources }.
 */
export async function runResearch(question) {
  // 1. Find relevant pages and their extracted text.
  const sources = await searchWeb(question);

  // 2. Decide how the model should read them.
  const messages = buildMessages(question, sources);

  // 3. Get a cited answer written from those sources only.
  const answer = await askModel(messages);

  return {
    question,
    answer,
    sources: sources.map(toPublicSource)
  };
}
