/* ==========================================================================
   ANSWER PANEL
   Purely presentational: it receives `status` and `data` and decides what to
   render. Keeping this logic out of the app component is what makes the four
   states (idle / loading / done / error) easy to reason about.
   ========================================================================== */

export default function AnswerPanel({ status, question, result, error }) {
  if (status === "idle") {
    return (
      <section className="panel">
        <p className="empty-state">
          Ask a question above to see how the assistant responds.
        </p>
      </section>
    );
  }

  if (status === "loading") {
    return (
      <section className="panel">
        <div className="state">
          <span className="spinner" aria-hidden="true" />
          <span>Searching sources and drafting an answer…</span>
        </div>
      </section>
    );
  }

  if (status === "error") {
    return (
      <section className="panel">
        <p className="panel-label">Error</p>
        <p className="error-message" role="alert">
          {error || "Something went wrong. Please try again."}
        </p>
      </section>
    );
  }

  if (!result) {
    return null;
  }

  // The mock answer is plain text with blank lines between paragraphs.
  // React escapes this text by default, so it is safe to render.
  const paragraphs = result.answer
    .split("\n\n")
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

  return (
    <section className="panel">
      <p className="panel-label">Answer</p>
      <p className="question-echo">{question || result.question}</p>
      <div className="answer-body">
        {/* Index keys are correct here: this list is static output with no
            reordering, and a model can legitimately repeat a paragraph. */}
        {paragraphs.map((paragraph, index) => (
          <p key={index}>{paragraph}</p>
        ))}
      </div>
    </section>
  );
}
