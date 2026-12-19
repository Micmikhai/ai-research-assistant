import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import {
  AUTH_COOKIE_OPTIONS,
  getSupabaseConfig,
  isSupabaseConfigured
} from "./config";

/* ==========================================================================
   SUPABASE SERVER CLIENT  (server only)
   Reads the session from the request cookies. Every query made through this
   client is still filtered by Row Level Security, so it can only ever touch
   the signed-in user's rows.

   Note: in Next.js 16 `cookies()` is async, hence the `await`.
   ========================================================================== */

export async function getServerSupabaseClient() {
  const { url, key } = getSupabaseConfig();
  const cookieStore = await cookies();

  return createServerClient(url, key, {
    cookieOptions: AUTH_COOKIE_OPTIONS,
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Server Components cannot write cookies. The Proxy (proxy.js)
          // refreshes the session on the next request, so this is safe.
        }
      }
    }
  });
}

/**
 * Return the signed-in Supabase user, or null.
 * `getUser()` validates the token with Supabase, unlike reading the cookie.
 */
export async function getCurrentUser() {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const supabase = await getServerSupabaseClient();
  const { data, error } = await supabase.auth.getUser();

  if (error) {
    return null;
  }

  return data.user ?? null;
}
