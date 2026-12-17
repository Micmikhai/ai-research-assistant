/* ==========================================================================
   SOURCES PANEL
   The right rail: the numbered sources behind the latest answer, plus a
   static "My notes" placeholder. Source numbering matches the [1], [2]
   citations in the answer text.
   ========================================================================== */

function getPublisher(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "Source";
  }
}

export default function SourcesPanel({ sources, hasAnswer }) {
  return (
    <aside className="sources-rail">
      <section className="rail-section">
        <div className="rail-heading">
          <h2 className="rail-title">Sources</h2>
          {sources.length > 0 ? (
            <span className="rail-count">{sources.length}</span>
          ) : null}
        </div>

        {sources.length > 0 ? (
          <div className="source-list">
            {sources.map((source, index) => {
              const publisher = getPublisher(source.url);

              return (
                <a
                  className="source-card"
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  key={`${source.url}-${index}`}
                >
                  <span className="source-topline">
                    <span className="source-index">{index + 1}</span>
                    <span className="source-publisher">{publisher}</span>
                  </span>
                  <span className="source-title">
                    {source.title || publisher}
                  </span>
                  {source.snippet ? (
                    <span className="source-description">{source.snippet}</span>
                  ) : null}
                </a>
              );
            })}
          </div>
        ) : (
          <p className="sources-empty">
            {hasAnswer
              ? "No usable sources were returned for this question."
              : "Sources will appear here after your first question."}
          </p>
        )}
      </section>

      <section className="rail-section">
        <div className="rail-heading">
          <h2 className="rail-title">My notes</h2>
          <span className="preview-badge">Preview</span>
        </div>
        <div className="note-card">
          <p>
            A place for quotes, follow-ups, and ideas. Notes will be saved in a
            later update.
          </p>
        </div>
      </section>
    </aside>
  );
}
