"use client";

import { useState } from "react";
import SearchForm from "./SearchForm";
import AnswerPanel from "./AnswerPanel";
import SourceList from "./SourceList";
import { requestResearch } from "@/lib/client/api";

/* ==========================================================================
   RESEARCH ASSISTANT
   The stateful container. It owns the request lifecycle:
     idle    -> nothing asked yet
     loading -> work in progress
     done    -> we have an answer + sources
     error   -> something failed

   All network work happens through lib/api.js. The real searching and
   answering happens on the server in app/api/research/route.js.
   ========================================================================== */

export default function ResearchAssistant() {
  const [status, setStatus] = useState("idle");
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  async function handleSearch(nextQuestion) {
    setStatus("loading");
    setQuestion(nextQuestion);
    setResult(null);
    setError(null);

    try {
      const data = await requestResearch(nextQuestion);
      setResult(data);
      setStatus("done");
    } catch (caught) {
      setError(caught.message);
      setStatus("error");
    }
  }

  return (
    <main className="page">
      <header className="site-header">
        <p className="eyebrow">AI Research Assistant</p>
        <h1 className="site-title">Ask a question. Get a sourced answer.</h1>
        <p className="site-subtitle">
          The assistant searches the web, reads the most relevant pages, and
          summarizes them with numbered citations you can check yourself.
        </p>
      </header>

      <SearchForm onSubmit={handleSearch} isLoading={status === "loading"} />

      <div className="results">
        <AnswerPanel
          status={status}
          question={question}
          result={result}
          error={error}
        />
        {status === "done" && result ? (
          <SourceList sources={result.sources} />
        ) : null}
      </div>
    </main>
  );
}
