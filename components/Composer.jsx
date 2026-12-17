"use client";

import { useState } from "react";

/* ==========================================================================
   COMPOSER
   The pinned question bar. It owns only the draft text; submitting reports
   the question upward, exactly like the old search form did.
   ========================================================================== */

export default function Composer({ onSubmit, isLoading }) {
  const [question, setQuestion] = useState("");

  function handleSubmit(event) {
    event.preventDefault();

    const trimmed = question.trim();

    if (!trimmed || isLoading) {
      return;
    }

    setQuestion("");
    onSubmit(trimmed);
  }

  const canSend = question.trim().length > 0 && !isLoading;

  return (
    <div className="composer-dock">
      <form className="composer" onSubmit={handleSubmit}>
        <label className="visually-hidden" htmlFor="question">
          Research question
        </label>
        <input
          id="question"
          className="composer-input"
          type="text"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="Ask a research question…"
          autoComplete="off"
          maxLength={300}
          disabled={isLoading}
        />
        <button
          className="composer-send"
          type="submit"
          disabled={!canSend}
          aria-label={isLoading ? "Researching" : "Send question"}
        >
          {isLoading ? (
            <span className="composer-spinner" aria-hidden="true" />
          ) : (
            <svg
              className="composer-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 19V5" />
              <path d="M6 11l6-6 6 6" />
            </svg>
          )}
        </button>
      </form>
    </div>
  );
}
