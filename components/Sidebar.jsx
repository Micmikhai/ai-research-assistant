/* ==========================================================================
   SIDEBAR
   Brand, new-question control, and the static project list. The project list
   is intentionally visual-only until conversations are persisted (Phase 5).
   ========================================================================== */

const PROJECTS = [
  { title: "Recursive self-improvement", active: true },
  { title: "AI and the job market", active: false },
  { title: "Reading list", active: false }
];

export default function Sidebar({ onNewQuestion }) {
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

      <nav className="sidebar-section" aria-label="Projects">
        <p className="sidebar-label">Projects</p>
        <ul className="project-list">
          {PROJECTS.map((project) => (
            <li key={project.title}>
              <span
                className={`project-item${project.active ? " is-active" : ""}`}
              >
                {project.title}
              </span>
            </li>
          ))}
        </ul>
      </nav>

      <div className="tip-card">
        <p className="tip-label">Tip</p>
        <p className="tip-copy">
          Ask for comparisons. Mira will weigh sources against each other
          instead of summarizing them one by one.
        </p>
      </div>
    </aside>
  );
}
