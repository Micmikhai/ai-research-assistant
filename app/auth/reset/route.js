import { completeEmailLink } from "@/lib/supabase/auth-callback";

/* ==========================================================================
   GET /auth/reset
   Where Supabase sends the browser after a password-reset email. Exchanges
   the one-time code for a session cookie, then opens the reset form. The
   session only lets the user choose a new password until they submit it.
   ========================================================================== */

export async function GET(request) {
  return completeEmailLink(request, "/reset-password");
}
