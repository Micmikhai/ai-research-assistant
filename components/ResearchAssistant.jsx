"use client";

import { useRef, useState } from "react";
import Sidebar from "./Sidebar";
import ChatThread from "./ChatThread";
import Composer from "./Composer";
import SourcesPanel from "./SourcesPanel";
import {
  requestResearch,
  requestConversations,
  requestConversation
} from "@/lib/client/api";

/* ==========================================================================
   RESEARCH ASSISTANT
   The stateful container for the conversation. It owns:
     messages         -> completed question/answer pairs
     active           -> the question currently loading, or the one that failed
     resetKey         -> remounts the composer so "New question" clears the input
     conversationId   -> the saved conversation being continued, or null
     conversations    -> sidebar history list
     activeSource     -> the source card/citation currently highlighted, or null

   Searching and answering happen on the server in app/api/research/route.js,
   which also saves each exchange to the signed-in user's history. This
   component only manages what the user sees.
   ========================================================================== */

export default function ResearchAssistant({
  userEmail,
  initialConversations = []
}) {
  const [messages, setMessages] = useState([]);
  const [active, setActive] = useState(null);
  const [resetKey, setResetKey] = useState(0);
  const [conversations, setConversations] = useState(initialConversations);
  const [conversationId, setConversationId] = useState(null);
  const [isLoadingConversation, setIsLoadingConversation] = useState(false);
  const [activeSource, setActiveSource] = useState(null);
  const requestIdRef = useRef(0);

  async function refreshConversations() {
    try {
      const data = await requestConversations();
      if (Array.isArray(data?.conversations)) {
        setConversations(data.conversations);
      }
    } catch {
      // Keep the list we already have if refreshing it fails.
    }
  }

  async function handleSearch(question) {
    const requestId = ++requestIdRef.current;
    setIsLoadingConversation(false);
    setActiveSource(null);
    setActive({ question, status: "loading", error: null });

    try {
      const data = await requestResearch(question, conversationId);

      // Ignore a response that arrived after "New question" or a history click.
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

      if (data.conversationId) {
        setConversationId(data.conversationId);
      }

      setActive(null);
      refreshConversations();
    } catch (caught) {
      if (requestId !== requestIdRef.current) {
        return;
      }

      if (caught.status === 401) {
        window.location.assign("/login");
        return;
      }

      setActive({
        question,
        status: "error",
        error: caught.message
      });
    }
  }

  async function handleSelectConversation(id) {
    const requestId = ++requestIdRef.current;
    setConversationId(id);
    setActive(null);
    setActiveSource(null);
    setMessages([]);
    setIsLoadingConversation(true);
    setResetKey((key) => key + 1);

    try {
      const data = await requestConversation(id);

      if (requestId !== requestIdRef.current) {
        return;
      }

      setMessages(Array.isArray(data.messages) ? data.messages : []);
    } catch (caught) {
      if (requestId !== requestIdRef.current) {
        return;
      }

      if (caught.status === 401) {
        window.location.assign("/login");
        return;
      }

      setActive({
        question: "",
        status: "error",
        error: caught.message
      });
    } finally {
      if (requestId === requestIdRef.current) {
        setIsLoadingConversation(false);
      }
    }
  }

  function handleNewQuestion() {
    requestIdRef.current += 1;
    setConversationId(null);
    setMessages([]);
    setActive(null);
    setActiveSource(null);
    setIsLoadingConversation(false);
    setResetKey((key) => key + 1);
  }

  function handleCitationClick(number) {
    setActiveSource(number);
  }

  function handleSelectSource(number) {
    setActiveSource((current) => (current === number ? null : number));
  }

  const latest = messages[messages.length - 1];
  const sourceCount = latest?.sources.length ?? 0;
  const firstQuestion = messages[0]?.question || active?.question || "";
  const isLoading = active?.status === "loading";
  const isBusy = isLoading || isLoadingConversation;

  let statusLabel = "Ready when you are";
  let statusTone = "";

  if (isLoading) {
    statusLabel = "Reading sources…";
    statusTone = "is-loading";
  } else if (isLoadingConversation) {
    statusLabel = "Opening conversation…";
    statusTone = "is-loading";
  } else if (active?.status === "error") {
    statusLabel = active.question
      ? "Search failed"
      : "Couldn't open conversation";
    statusTone = "is-error";
  } else if (messages.length > 0) {
    statusLabel = `${sourceCount} ${sourceCount === 1 ? "source" : "sources"} read`;
  }

  return (
    <div className="app-shell">
      <Sidebar
        userEmail={userEmail}
        conversations={conversations}
        activeConversationId={conversationId}
        onNewQuestion={handleNewQuestion}
        onSelectConversation={handleSelectConversation}
      />

      <main className="workspace">
        <header className="conversation-header">
          <h1
            className="conversation-title"
            title={firstQuestion || undefined}
          >
            {firstQuestion || "New conversation"}
          </h1>
          <p className={`conversation-status ${statusTone}`}>
            <span className="dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            {statusLabel}
          </p>
        </header>

        <ChatThread
          messages={messages}
          active={active}
          isLoadingConversation={isLoadingConversation}
          activeSource={activeSource}
          onCitationClick={handleCitationClick}
          onAsk={handleSearch}
        />

        <Composer key={resetKey} onSubmit={handleSearch} isLoading={isBusy} />
      </main>

      <SourcesPanel
        sources={latest?.sources ?? []}
        hasAnswer={messages.length > 0}
        answer={latest?.answer ?? ""}
        activeSource={activeSource}
        onSelectSource={handleSelectSource}
      />
    </div>
  );
}
