import { createClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "./config";

/* ==========================================================================
   SUPABASE ADMIN CLIENT  (server only — never import from a client component)
   Uses the service-role key, which bypasses Row Level Security. Its only job
   is the rate limiter: the quota functions are revoked from the browser-facing
   `authenticated` role, so the RPCs can only be called from the server. All
   user-data queries still go through the user-scoped client and RLS.
   ========================================================================== */

let adminClient = null;

export function getAdminSupabaseClient() {
  const { url } = getSupabaseConfig();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!serviceKey) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY is not set. Add it to .env.local (server-only, never NEXT_PUBLIC_) to enable rate limiting."
    );
  }

  if (!adminClient) {
    adminClient = createClient(url, serviceKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false
      }
    });
  }

  return adminClient;
}
