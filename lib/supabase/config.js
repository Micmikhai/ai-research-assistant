/* ==========================================================================
   SUPABASE CONFIG  (shared by browser and server)
   Reads the public project URL and anon key. These values are safe to expose
   because Row Level Security in Postgres protects the data; the service-role
   key (which bypasses RLS) is never used by this app.
   ========================================================================== */

/* Session cookie settings shared by the browser and server Supabase clients.
   `secure` is on in production (HTTPS only) and off for plain-HTTP local or
   LAN development. HttpOnly stays off because @supabase/ssr's browser client
   reads the session from document.cookie; the session is still SameSite=Lax. */
export const AUTH_COOKIE_OPTIONS = {
  path: "/",
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production"
};

export function isSupabaseConfigured() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

export function getSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error(
      "Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and " +
        "NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local, then restart the dev server."
    );
  }

  return { url, key };
}
