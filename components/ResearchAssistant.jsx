"use client";

import { useRef, useState } from "react";
import Sidebar from "./Sidebar";
import ChatThread from "./ChatThread";
import Composer from "./Composer";
import SourcesPanel from "./SourcesPanel";
import { requestResearch } from "@/lib/client/api";

/* ==========================================================================
   RESEARCH ASSISTANT
   The stateful container for the conversation. It owns:
     messages  -> completed question/answer pairs
     active    -> the question currently loading, or the one that failed
     resetKey  -> remounts the composer so "New question" clears the input

   Searching and answering still happen on the server in
   app/api/research/route.js. This component only manages what the user sees.
   ========================================================================== */

export default function ResearchAssistant() {
  const [messages, setMessages] = useState([]);
  const [active, setActive] = useState(null);
  const [resetKey, setResetKey] = useState(0);
  const requestIdRef = useRef(0);

  async function handleSearch(question) {
    const requestId = ++requestIdRef.current;
    setActive({ question, status: "loading", error: null });

    try {
      const data = await requestResearch(question);

      // Ignore a response that arrived after "New question" was clicked.
      if (requestId !== requestIdRef.current) {
        return;
      }

      setMessages((current) => [
        ...current,
        {
          id: `${Date.now()}-${current.length}`,
          question,
          answer: data.answer,
          sources: Array.isArray(data.sources) ? data.sources : []
        }
      ]);
      setActive(null);
    } catch (caught) {
      if (requestId !== requestIdRef.current) {
        return;
      }

      setActive({
        question,
        status: "error",
        error: caught.message
      });
    }
  }

  function handleNewQuestion() {
    requestIdRef.current += 1;
    setMessages([]);
    setActive(null);
    setResetKey((key) => key + 1);
  }

  const latest = messages[messages.length - 1];
  const sourceCount = latest?.sources.length ?? 0;
  const firstQuestion = messages[0]?.question || active?.question || "";
  const isLoading = active?.status === "loading";

  let statusLabel = "Ready when you are";
  let statusTone = "";

  if (isLoading) {
    statusLabel = "Reading sources…";
    statusTone = "is-loading";
  } else if (active?.status === "error") {
    statusLabel = "Search failed";
    statusTone = "is-error";
  } else if (messages.length > 0) {
    statusLabel = `${sourceCount} ${sourceCount === 1 ? "source" : "sources"} read`;
  }

  return (
    <div className="app-shell">
      <Sidebar onNewQuestion={handleNewQuestion} />

      <main className="workspace">
        <header className="conversation-header">
          <div className="conversation-heading">
            <p className="conversation-kicker">Research session</p>
            <h1 className="conversation-title" title={firstQuestion || undefined}>
              {firstQuestion || "New conversation"}
            </h1>
          </div>
          <p className={`conversation-status ${statusTone}`}>
            <span className="status-dot" aria-hidden="true" />
            {statusLabel}
          </p>
        </header>

        <ChatThread messages={messages} active={active} />

        <Composer key={resetKey} onSubmit={handleSearch} isLoading={isLoading} />
      </main>

      <SourcesPanel
        sources={latest?.sources ?? []}
        hasAnswer={messages.length > 0}
      />
    </div>
  );
}
