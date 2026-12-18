"use client";

import { useState } from "react";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";

/* ==========================================================================
   SIGN OUT BUTTON
   Clears the Supabase session cookies in the browser, then does a full
   navigation to /login so no signed-in UI lingers in memory.
   ========================================================================== */

export default function SignOutButton() {
  const [busy, setBusy] = useState(false);

  async function handleSignOut() {
    if (busy) {
      return;
    }

    setBusy(true);

    try {
      await getBrowserSupabaseClient().auth.signOut();
    } catch {
      // Even if the network call fails, send the user to the login page.
    }

    window.location.assign("/login");
  }

  return (
    <button
      className="sign-out"
      type="button"
      onClick={handleSignOut}
      disabled={busy}
    >
      {busy ? "Signing out…" : "Sign out"}
    </button>
  );
}
