/* ==========================================================================
   PROMPT BUILDER  (lib/server/ — server only)
   How we tell the model what to do. This file matters more than the model
   choice: good instructions + well-formatted sources produce good answers.

   Rules we enforce in the system prompt:
     - answer ONLY from the provided sources
     - cite every claim as [n]
     - admit when the sources do not answer the question
     - never invent sources or URLs
   ========================================================================== */

// Keep prompts small enough to stay fast and cheap. 5 sources x 3000 chars
// is roughly 4000 tokens of context.
const MAX_CHARS_PER_SOURCE = 3000;

const SYSTEM_PROMPT = `You are a careful research assistant.

You will receive a question and a numbered list of web sources.

Rules:
- Answer using ONLY information found in the provided sources.
- After each claim, cite the source number in square brackets, like [1] or [2][3].
- If the sources do not contain enough information, say so plainly and explain what is missing. Do not guess.
- Never invent facts, sources, or URLs.
- Write in plain prose. Use 1-3 short paragraphs. No headings, no bullet points, no markdown.
- Keep the whole answer under 200 words.
- Be direct and informative, not promotional.`;

function formatSource(source) {
  const content = (source.content || source.snippet || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_CHARS_PER_SOURCE);

  return `[${source.id}] ${source.title}\nURL: ${source.url}\n${content}`;
}

/** Build the messages array sent to the LLM. */
export function buildMessages(question, sources) {
  const sourcesBlock = sources.map(formatSource).join("\n\n");

  return [
    { role: "system", content: SYSTEM_PROMPT },
    {
      role: "user",
      content: `Question: ${question}\n\nSources:\n\n${sourcesBlock}`
    }
  ];
}
