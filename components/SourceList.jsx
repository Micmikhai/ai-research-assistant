/* ==========================================================================
   SOURCE LIST
   Renders the numbered sources that back an answer. The numbers match the
   citations [1], [2] in the answer text, which is the whole point: a reader
   can verify every claim.
   ========================================================================== */

export default function SourceList({ sources }) {
  if (!sources || sources.length === 0) {
    return null;
  }

  return (
    <section className="panel">
      <p className="panel-label">Sources ({sources.length})</p>
      <ol className="source-list">
        {sources.map((source, index) => (
          <li className="source-item" key={source.url}>
            <span className="source-number" aria-hidden="true">
              {index + 1}
            </span>
            <div className="source-content">
              <a
                className="source-title"
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {source.title}
              </a>
              <p className="source-url">{source.url}</p>
              {source.snippet ? (
                <p className="source-snippet">{source.snippet}</p>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
