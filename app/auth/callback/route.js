import { completeEmailLink } from "@/lib/supabase/auth-callback";

/* ==========================================================================
   GET /auth/callback
   Where Supabase sends the browser after a sign-up confirmation email.
   Exchanges the one-time code for a session cookie, then opens the app.
   ========================================================================== */

export async function GET(request) {
  return completeEmailLink(request, "/");
}
