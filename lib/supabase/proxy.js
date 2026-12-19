import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import {
  AUTH_COOKIE_OPTIONS,
  getSupabaseConfig,
  isSupabaseConfigured
} from "./config";

/* ==========================================================================
   SESSION REFRESH + OPTIMISTIC AUTH REDIRECT  (called from proxy.js)
   - Refreshes the Supabase session cookie on each request so it doesn't
     expire while the tab is open.
   - Sends signed-out visitors to /login and signed-in visitors away from it.

   This is only a convenience redirect. The real locks are the checks inside
   API routes and Row Level Security in Postgres.
   ========================================================================== */

function redirectWithCookies(url, response) {
  const redirect = NextResponse.redirect(url);
  response.cookies.getAll().forEach((cookie) => {
    redirect.cookies.set(cookie);
  });
  return redirect;
}

export async function updateSession(request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.next({ request });
  }

  const { url, key } = getSupabaseConfig();
  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, key, {
    cookieOptions: AUTH_COOKIE_OPTIONS,
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      }
    }
  });

  // Must be `getUser()` (validates with Supabase), not `getSession()`.
  const {
    data: { user }
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isAuthRoute =
    pathname.startsWith("/login") || pathname.startsWith("/auth");

  if (!user && !isAuthRoute) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    return redirectWithCookies(loginUrl, response);
  }

  if (user && pathname === "/login") {
    const homeUrl = request.nextUrl.clone();
    homeUrl.pathname = "/";
    homeUrl.search = "";
    return redirectWithCookies(homeUrl, response);
  }

  return response;
}
