"use client";

import { useEffect, useRef } from "react";

/* ==========================================================================
   CHAT THREAD
   Renders the conversation: the user's question bubble, Mira's answer with
   clickable citation chips, and the loading/error states. The uncertainty
   callout and suggestion chips are placeholders for later behavior.
   ========================================================================== */

const CITATION_PATTERN = /\[(\d{1,2})\]/g;

function getParagraphs(answer) {
  return String(answer || "")
    .split("\n\n")
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

/** Split a paragraph on [n] markers, rendering chips for real sources. */
function AnswerParagraph({
  text,
  sourceCount,
  activeSource,
  onCitationClick
}) {
  if (!sourceCount) {
    return <p>{text}</p>;
  }

  const nodes = [];
  const pattern = new RegExp(CITATION_PATTERN.source, "g");
  let cursor = 0;
  let match;

  while ((match = pattern.exec(text)) !== null) {
    const number = Number(match[1]);

    if (match.index > cursor) {
      nodes.push(text.slice(cursor, match.index));
    }

    if (number >= 1 && number <= sourceCount) {
      nodes.push(
        <button
          className={`cite${activeSource === number ? " is-on" : ""}`}
          type="button"
          key={`cite-${match.index}`}
          aria-label={`Show source ${number}`}
          onClick={() => onCitationClick(number)}
        >
          {number}
        </button>
      );
    } else {
      nodes.push(match[0]);
    }

    cursor = match.index + match[0].length;
  }

  if (cursor < text.length) {
    nodes.push(text.slice(cursor));
  }

  return <p>{nodes}</p>;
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

function AssistantReply({
  answer,
  sources,
  activeSource,
  onCitationClick,
  onAsk,
  disabled
}) {
  const paragraphs = getParagraphs(answer);

  return (
    <div className="assistant-row">
      <AssistantAvatar />
      <div className="assistant-content">
        <div className="answer-body">
          {paragraphs.map((paragraph, index) => (
            // Index keys are correct here: this is static output with no
            // reordering, and a model can legitimately repeat a paragraph.
            <AnswerParagraph
              key={index}
              text={paragraph}
              sourceCount={sources.length}
              activeSource={activeSource}
              onCitationClick={onCitationClick}
            />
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
          <button
            className="suggestion-chip"
            type="button"
            disabled={disabled}
            onClick={() => onAsk("Show the skeptics' case")}
          >
            Show the skeptics&apos; case
          </button>
          <button
            className="suggestion-chip"
            type="button"
            disabled={disabled}
            onClick={() => onAsk("Summarize each source")}
          >
            Summarize each source
          </button>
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
        <p className="assistant-status">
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
        <p className="assistant-status">Mira couldn&apos;t finish this one.</p>
        <p className="error-message" role="alert">
          {message || "Something went wrong. Please try again."}
        </p>
      </div>
    </div>
  );
}

function EmptyThread({ onAsk, disabled }) {
  return (
    <div className="thread-empty">
      <h2 className="empty-title">What are you trying to find out?</h2>
      <p className="empty-copy">
        Mira reads a handful of sources, compares them, and tells you where
        they disagree.
      </p>
      <div
        className="suggestion-row"
        style={{ justifyContent: "center" }}
        role="group"
        aria-label="Example questions"
      >
        <button
          className="suggestion-chip"
          type="button"
          disabled={disabled}
          onClick={() => onAsk("How close are solid-state batteries?")}
        >
          How close are solid-state batteries?
        </button>
        <button
          className="suggestion-chip"
          type="button"
          disabled={disabled}
          onClick={() => onAsk("Is intermittent fasting backed by evidence?")}
        >
          Is intermittent fasting backed by evidence?
        </button>
      </div>
    </div>
  );
}

export default function ChatThread({
  messages,
  active,
  isLoadingConversation = false,
  activeSource,
  onCitationClick,
  onAsk
}) {
  const threadRef = useRef(null);
  const isEmpty =
    messages.length === 0 && !active && !isLoadingConversation;
  const isBusy = active?.status === "loading" || isLoadingConversation;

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
      aria-busy={isBusy}
    >
      {isEmpty ? <EmptyThread onAsk={onAsk} disabled={isBusy} /> : null}

      {isLoadingConversation ? (
        <AssistantLoading
          label="Opening saved conversation…"
          detail="Loading the questions and sources from your history."
        />
      ) : null}

      {messages.map((message) => (
        <article className="exchange" key={message.id}>
          <UserBubble>{message.question}</UserBubble>
          <AssistantReply
            answer={message.answer}
            sources={message.sources}
            activeSource={activeSource}
            onCitationClick={onCitationClick}
            onAsk={onAsk}
            disabled={isBusy}
          />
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
