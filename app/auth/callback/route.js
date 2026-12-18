import { NextResponse } from "next/server";
import { getServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

/* ==========================================================================
   GET /auth/callback
   Where Supabase sends the browser after an email link (confirmation or
   magic link). Exchanges the one-time code for a session cookie, then sends
   the user into the app.
   ========================================================================== */

export async function GET(request) {
  const { searchParams, origin } = new URL(request.url);

  if (!isSupabaseConfigured()) {
    return NextResponse.redirect(`${origin}/login`);
  }

  const code = searchParams.get("code");

  if (code) {
    const supabase = await getServerSupabaseClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      return NextResponse.redirect(`${origin}/`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=link_failed`);
}
