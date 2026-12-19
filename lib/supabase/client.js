"use client";

import { createBrowserClient } from "@supabase/ssr";
import {
  AUTH_COOKIE_OPTIONS,
  getSupabaseConfig
} from "./config";

/* ==========================================================================
   SUPABASE BROWSER CLIENT
   Used by the login form and the sign-out button. @supabase/ssr stores the
   session in cookies (not localStorage), so the server can read it too.

   A single instance is reused: Supabase warns when several clients try to
   manage the same session at once.
   ========================================================================== */

let browserClient = null;

export function getBrowserSupabaseClient() {
  if (!browserClient) {
    const { url, key } = getSupabaseConfig();
    browserClient = createBrowserClient(url, key, {
      cookieOptions: AUTH_COOKIE_OPTIONS
    });
  }

  return browserClient;
}
