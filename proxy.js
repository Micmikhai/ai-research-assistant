import { updateSession } from "@/lib/supabase/proxy";

/* ==========================================================================
   PROXY  (Next.js 16's name for what used to be middleware)
   Runs before every page request. API routes are excluded: each one checks
   the session itself and must return JSON, not an HTML redirect to /login.
   ========================================================================== */

export async function proxy(request) {
  return updateSession(request);
}

export const config = {
  matcher: [
    // Skip API routes, Next.js internals, and static files.
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"
  ]
};
