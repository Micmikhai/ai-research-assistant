"use client";

import { useState } from "react";

/* ==========================================================================
   SEARCH FORM
   A controlled input: React state is the single source of truth for what the
   user typed. The component does not know how research works; it just reports
   the submitted question upward via onSubmit.
   ========================================================================== */

export default function SearchForm({ onSubmit, isLoading }) {
  const [question, setQuestion] = useState("");

  function handleSubmit(event) {
    event.preventDefault();

    const trimmed = question.trim();

    // Ignore empty submissions and double-clicks while a request runs.
    if (!trimmed || isLoading) {
      return;
    }

    onSubmit(trimmed);
  }

  return (
    <>
      <form className="search-form" onSubmit={handleSubmit}>
        <label className="visually-hidden" htmlFor="question">
          Research question
        </label>
        <input
          id="question"
          className="search-input"
          type="text"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="Ask a research question…"
          autoComplete="off"
          maxLength={300}
          disabled={isLoading}
        />
        <button className="search-button" type="submit" disabled={isLoading}>
          {isLoading ? "Researching…" : "Research"}
        </button>
      </form>
      <p className="helper-text">
        The answer is built from web sources, with numbered citations.
      </p>
    </>
  );
}
