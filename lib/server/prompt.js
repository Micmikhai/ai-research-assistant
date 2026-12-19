/* ==========================================================================
   PROMPT BUILDER  (lib/server/ — server only)
   How we tell the model what to do. This file matters more than the model
   choice: good instructions + well-formatted sources produce good answers.

   Rules we enforce in the system prompt:
     - answer ONLY from the provided sources
     - cite every claim as [n]
     - admit when the sources do not answer the question
     - never invent sources or URLs
     - interpret follow-up questions in the context of earlier exchanges

   The LLM is stateless, so follow-ups ("Show the skeptics' case",
   "Summarize each source") need the earlier questions and answers included
   in the prompt. Otherwise the model has no idea what "each source" or
   "the skeptics" refers to.
   ========================================================================== */

// Keep prompts small enough to stay fast and cheap. 5 sources x 3000 chars
// is roughly 4000 tokens of context.
const MAX_CHARS_PER_SOURCE = 3000;
const MAX_HISTORY_EXCHANGES = 2;
const MAX_HISTORY_ANSWER_CHARS = 700;

const SYSTEM_PROMPT = `You are a careful research assistant.

You will receive a question and a numbered list of web sources.

Rules:
- Answer using ONLY information found in the provided sources.
- After each claim, cite the source number in square brackets, like [1] or [2][3].
- If the sources do not contain enough information, say so plainly and explain what is missing. Do not guess.
- Never invent facts, sources, or URLs.
- If the question is a follow-up that refers to earlier parts of the conversation (for example "show the skeptics' case" or "summarize each source"), interpret it in that context, but still base every claim on the numbered sources provided and cite them.
- Write in plain prose. Use 1-3 short paragraphs. No headings, no bullet points, no markdown.
- Keep the whole answer under 200 words.
- Be direct and informative, not promotional.`;

function cleanText(text) {
  return String(text || "").replace(/\s+/g, " ").trim();
}

function formatSource(source) {
  const content = (source.content || source.snippet || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_CHARS_PER_SOURCE);

  return `[${source.id}] ${source.title}\nURL: ${source.url}\n${content}`;
}

function formatHistory(history) {
  const recent = (Array.isArray(history) ? history : [])
    .filter((exchange) => exchange?.question && exchange?.answer)
    .slice(-MAX_HISTORY_EXCHANGES);

  if (recent.length === 0) {
    return "";
  }

  const exchanges = recent
    .map((exchange) => {
      const answer = cleanText(exchange.answer);
      const clipped =
        answer.length > MAX_HISTORY_ANSWER_CHARS
          ? `${answer.slice(0, MAX_HISTORY_ANSWER_CHARS)}…`
          : answer;

      return `Earlier question: ${cleanText(exchange.question)}\nEarlier answer: ${clipped}`;
    })
    .join("\n\n");

  return (
    "Earlier in this conversation (context only; cite only the numbered sources below):\n" +
    `${exchanges}\n\n`
  );
}

/** Build the messages array sent to the LLM. */
export function buildMessages(question, sources, history = []) {
  const sourcesBlock = sources.map(formatSource).join("\n\n");
  const historyBlock = formatHistory(history);

  return [
    { role: "system", content: SYSTEM_PROMPT },
    {
      role: "user",
      content: `Question: ${question}\n\n${historyBlock}Sources:\n\n${sourcesBlock}`
    }
  ];
}
