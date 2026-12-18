"use client";

import { useEffect, useRef } from "react";

/* ==========================================================================
   CHAT THREAD
   Renders the conversation: the user's question bubble, Mira's answer, and
   the loading/error states. The callout and suggestion chips are visual
   placeholders until those behaviors are wired up.
   ========================================================================== */

function getParagraphs(answer) {
  return String(answer || "")
    .split("\n\n")
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

function UserBubble({ children }) {
  return (
    <div className="user-row">
      <p className="user-bubble">{children}</p>
    </div>
  );
}

function AssistantAvatar() {
  return (
    <span className="assistant-avatar" aria-hidden="true">
      M
    </span>
  );
}

function AssistantReply({ answer, sources }) {
  const paragraphs = getParagraphs(answer);
  const count = sources.length;

  return (
    <div className="assistant-row">
      <AssistantAvatar />
      <div className="assistant-content">
        <p className="assistant-meta">
          {count > 0
            ? `Mira read ${count} ${count === 1 ? "source" : "sources"} and compared them`
            : "Mira couldn't find enough sources for this one"}
        </p>

        <div className="answer-body">
          {paragraphs.map((paragraph, index) => (
            // Index keys are correct here: this is static output with no
            // reordering, and a model can legitimately repeat a paragraph.
            <p key={index}>{paragraph}</p>
          ))}
        </div>

        <div className="uncertainty-card">
          <div className="uncertainty-heading">
            <span>Where I&apos;m less sure</span>
            <span className="preview-badge">Preview</span>
          </div>
          <p>
            This is where Mira will flag conflicting evidence, thin sourcing,
            and open questions.
          </p>
        </div>

        <div
          className="suggestion-row"
          role="group"
          aria-label="Suggested follow-ups"
        >
          <span className="suggestion-chip">Show the skeptics&apos; case</span>
          <span className="suggestion-chip">Summarize each source</span>
        </div>
      </div>
    </div>
  );
}

function AssistantLoading({ label, detail }) {
  return (
    <div className="assistant-row">
      <AssistantAvatar />
      <div className="assistant-content">
        <p className="assistant-meta">
          {label || "Mira is reading the sources…"}
        </p>
        <div className="state">
          <span className="spinner" aria-hidden="true" />
          <span>
            {detail || "Searching the web and comparing what she finds."}
          </span>
        </div>
      </div>
    </div>
  );
}

function AssistantError({ message }) {
  return (
    <div className="assistant-row">
      <AssistantAvatar />
      <div className="assistant-content">
        <p className="assistant-meta">Mira couldn&apos;t finish this one.</p>
        <p className="error-message" role="alert">
          {message || "Something went wrong. Please try again."}
        </p>
      </div>
    </div>
  );
}

function EmptyThread() {
  return (
    <div className="thread-empty">
      <span className="empty-mark" aria-hidden="true">
        M
      </span>
      <p className="empty-eyebrow">Research, with receipts</p>
      <h2 className="empty-title">What should we look into?</h2>
      <p className="empty-copy">
        Ask a question and Mira will search the web, compare the strongest
        sources, and write an answer with citations you can check.
      </p>
    </div>
  );
}

export default function ChatThread({
  messages,
  active,
  isLoadingConversation = false
}) {
  const threadRef = useRef(null);
  const isEmpty =
    messages.length === 0 && !active && !isLoadingConversation;

  // Keep the newest question, loading indicator, or answer in view.
  useEffect(() => {
    if (messages.length === 0 && !active && !isLoadingConversation) {
      return;
    }

    const node = threadRef.current;
    if (!node) {
      return;
    }

    if (node.scrollHeight > node.clientHeight + 1) {
      node.scrollTo({ top: node.scrollHeight, behavior: "smooth" });
    } else if (
      window.matchMedia("(max-width: 820px)").matches &&
      node.lastElementChild
    ) {
      node.lastElementChild.scrollIntoView({
        behavior: "smooth",
        block: "end"
      });
    }
  }, [
    messages.length,
    active?.status,
    active?.question,
    isLoadingConversation
  ]);

  return (
    <section
      ref={threadRef}
      className="thread"
      aria-live="polite"
      aria-busy={active?.status === "loading" || isLoadingConversation}
    >
      {isEmpty ? <EmptyThread /> : null}

      {isLoadingConversation ? (
        <AssistantLoading
          label="Opening saved conversation…"
          detail="Loading the questions and sources from your history."
        />
      ) : null}

      {messages.map((message) => (
        <article className="exchange" key={message.id}>
          <UserBubble>{message.question}</UserBubble>
          <AssistantReply answer={message.answer} sources={message.sources} />
        </article>
      ))}

      {active ? (
        <article className="exchange">
          {active.question ? <UserBubble>{active.question}</UserBubble> : null}
          {active.status === "loading" ? (
            <AssistantLoading />
          ) : (
            <AssistantError message={active.error} />
          )}
        </article>
      ) : null}
    </section>
  );
}
