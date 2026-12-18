import SignOutButton from "./SignOutButton";

/* ==========================================================================
   SIDEBAR
   Brand, new-question control, the signed-in user's saved conversation
   history, a tip, and the account / sign-out card.
   ========================================================================== */

export default function Sidebar({
  userEmail,
  conversations,
  activeConversationId,
  onNewQuestion,
  onSelectConversation
}) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="brand-avatar" aria-hidden="true">
          M
        </span>
        <div className="brand-copy">
          <p className="brand-name">Mira</p>
          <p className="brand-tagline">Your research partner</p>
        </div>
      </div>

      <button className="new-question" type="button" onClick={onNewQuestion}>
        <span className="new-question-icon" aria-hidden="true">
          +
        </span>
        New question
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

      <div className="tip-card">
        <p className="tip-label">Tip</p>
        <p className="tip-copy">
          Ask for comparisons. Mira will weigh sources against each other
          instead of summarizing them one by one.
        </p>
      </div>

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
