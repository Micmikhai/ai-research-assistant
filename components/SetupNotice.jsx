/* ==========================================================================
   SETUP NOTICE
   Shown when the Supabase environment variables are missing. Keeps the app
   honest instead of crashing with a blank page while Phase 5 is being wired
   up on a new machine.
   ========================================================================== */

const STEPS = [
  "Create a free project at supabase.com.",
  "Run supabase/migrations/0001_phase5_auth_history.sql in the SQL Editor.",
  "Copy the Project URL and anon (publishable) key into .env.local:",
  "Restart the dev server, then create an account on /login."
];

export default function SetupNotice() {
  return (
    <main className="setup-shell">
      <section className="setup-card" aria-labelledby="setup-heading">
        <div className="auth-brand">
          <span className="brand-avatar" aria-hidden="true">
            M
          </span>
          <div className="brand-copy">
            <p className="brand-name">Mira</p>
            <p className="brand-tagline">Your research partner</p>
          </div>
        </div>

        <h1 className="auth-title" id="setup-heading">
          One step left: connect Supabase
        </h1>
        <p className="auth-copy">
          Login, saved history, and rate limiting need a Supabase project.
          Follow the quick setup guide in{" "}
          <code className="setup-inline-code">supabase/README.md</code>.
        </p>

        <ol className="setup-steps">
          {STEPS.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>

        <pre className="setup-code">
          <code>
            {"NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co\n"}
            {"NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key"}
          </code>
        </pre>
      </section>
    </main>
  );
}
