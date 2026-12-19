"use client";

import { useEffect, useState } from "react";
import SignOutButton from "./SignOutButton";

/* ==========================================================================
   SIDEBAR
   Brand, new-question control, the signed-in user's saved conversation
   history, a dismissible tip, and the account / sign-out card.
   ========================================================================== */

const TIP_STORAGE_KEY = "mira-tip";

export default function Sidebar({
  userEmail,
  conversations,
  activeConversationId,
  onNewQuestion,
  onSelectConversation,
  mobileOpen = false,
  onClose
}) {
  const [tipDismissed, setTipDismissed] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(TIP_STORAGE_KEY) === "x") {
        setTipDismissed(true);
      }
    } catch {
      // Private-mode browsers can throw; the tip simply stays visible.
    }
  }, []);

  function dismissTip() {
    setTipDismissed(true);

    try {
      window.localStorage.setItem(TIP_STORAGE_KEY, "x");
    } catch {
      // Nothing to do: dismissal still applies for this page view.
    }
  }

  return (
    <aside className={`sidebar${mobileOpen ? " is-open" : ""}`}>
      <div className="brand">
        <span className="brand-avatar" aria-hidden="true">
          M
        </span>
        <div className="brand-copy">
          <p className="brand-name">Mira</p>
          <p className="brand-tagline">Your research partner</p>
        </div>
        <button
          className="sidebar-close"
          type="button"
          aria-label="Close history"
          onClick={onClose}
        >
          ×
        </button>
      </div>

      <button className="new-question" type="button" onClick={onNewQuestion}>
        + New question
      </button>

      <nav
        className="sidebar-section sidebar-history"
        aria-label="Conversation history"
      >
        <p className="sidebar-label">History</p>
        {conversations.length === 0 ? (
          <p className="sidebar-empty">
            Your saved questions will appear here.
          </p>
        ) : (
          <ul className="project-list">
            {conversations.map((conversation) => {
              const active = conversation.id === activeConversationId;

              return (
                <li key={conversation.id}>
                  <button
                    className={`project-item project-button${
                      active ? " is-active" : ""
                    }`}
                    type="button"
                    title={conversation.title}
                    aria-current={active ? "true" : undefined}
                    onClick={() => onSelectConversation(conversation.id)}
                  >
                    {conversation.title}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </nav>

      {tipDismissed ? null : (
        <div className="tip-card">
          <button
            className="tip-dismiss"
            type="button"
            aria-label="Dismiss tip"
            onClick={dismissTip}
          >
            ×
          </button>
          <p className="tip-label">Tip</p>
          <p className="tip-copy">
            Ask for comparisons. Mira weighs sources against each other instead
            of summarizing them one by one.
          </p>
        </div>
      )}

      <div className="account-card">
        <div className="account-copy">
          <p className="account-label">Signed in as</p>
          <p className="account-email" title={userEmail || undefined}>
            {userEmail || "Your account"}
          </p>
        </div>
        <SignOutButton />
      </div>
    </aside>
  );
}
