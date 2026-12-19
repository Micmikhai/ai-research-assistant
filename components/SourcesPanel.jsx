"use client";

import { useEffect } from "react";

/* ==========================================================================
   SOURCES PANEL
   The right rail: the numbered sources behind the latest answer. A card can
   expand to show its snippet and a link to the page, and the tag counts how
   often the latest answer cites it. Clicking a citation chip in the answer
   opens (and highlights) the matching card.
   ========================================================================== */

function getPublisher(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "Source";
  }
}

export default function SourcesPanel({
  sources,
  hasAnswer,
  answer,
  activeSource,
  onSelectSource,
  mobileOpen = false,
  onClose
}) {
  // When a citation chip is clicked, bring its card into view.
  useEffect(() => {
    if (!activeSource) {
      return;
    }

    const card = document.getElementById(`source-${activeSource}`);
    if (card) {
      card.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [activeSource]);

  function getCitedCount(number) {
    const marker = `[${number}]`;
    if (!answer) {
      return 0;
    }
    return String(answer).split(marker).length - 1;
  }

  return (
    <aside
      className={`sources-rail${mobileOpen ? " is-open" : ""}`}
      aria-label="Sources"
    >
      <div className="sheet-grab" aria-hidden="true" />
      <div className="rail-heading">
        <h2 className="rail-title">Sources</h2>
        <span className="rail-count">{sources.length}</span>
        <button
          className="sheet-close"
          type="button"
          aria-label="Close sources"
          onClick={onClose}
        >
          ×
        </button>
      </div>
      <p className="rail-hint">
        Open one to see what Mira pulled from it. The tag shows how often the
        answer leans on it.
      </p>

      {sources.length > 0 ? (
        <div className="source-list">
          {sources.map((source, index) => {
            const number = index + 1;
            const publisher = getPublisher(source.url);
            const active = activeSource === number;
            const cited = getCitedCount(number);

            return (
              <div
                className={`source-card${active ? " is-active" : ""}`}
                id={`source-${number}`}
                key={`${source.url}-${index}`}
              >
                <button
                  className="source-toggle"
                  type="button"
                  aria-expanded={active}
                  onClick={() => onSelectSource(number)}
                >
                  <span className="source-index">{number}</span>
                  <span className="source-body">
                    <span className="source-publisher">{publisher}</span>
                    <span className="source-title">
                      {source.title || publisher}
                    </span>
                    <span
                      className={`source-cited${cited ? "" : " is-none"}`}
                    >
                      {cited ? `Cited ${cited}×` : "Read, not cited"}
                    </span>
                  </span>
                </button>

                {active ? (
                  <div className="source-detail">
                    {source.snippet ? (
                      <p className="source-snippet">{source.snippet}</p>
                    ) : null}
                    <a
                      className="source-link"
                      href={source.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Open page ↗
                    </a>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : (
        <p className="sources-empty">
          {hasAnswer
            ? "No usable sources were returned for this question."
            : "Nothing read yet. Sources show up here as Mira finds them."}
        </p>
      )}
    </aside>
  );
}
