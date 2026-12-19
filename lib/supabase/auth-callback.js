import { NextResponse } from "next/server";
import { getServerSupabaseClient } from "./server";
import { isSupabaseConfigured } from "./config";

/* ==========================================================================
   EMAIL LINK CALLBACKS
   Supabase sends confirmation and password-reset links through our server
   routes as a one-time `code` (PKCE). This exchanges the code for a session
   cookie on the redirect response, then sends the user to a fixed path.
   The path is chosen by the calling route, never by the URL, so this cannot
   be turned into an open redirect.
   ========================================================================== */

export async function completeEmailLink(request, successPath) {
  const { searchParams, origin } = new URL(request.url);

  if (!isSupabaseConfigured()) {
    return NextResponse.redirect(`${origin}/login`);
  }

  const code = searchParams.get("code");

  if (code) {
    const supabase = await getServerSupabaseClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      return NextResponse.redirect(`${origin}${successPath}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=link_failed`);
}
