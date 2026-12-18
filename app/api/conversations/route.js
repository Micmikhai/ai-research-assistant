import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getCurrentUser } from "@/lib/supabase/server";
import { listConversations } from "@/lib/server/history";

/* ==========================================================================
   GET /api/conversations
   The signed-in user's conversation list (for the sidebar).
   ========================================================================== */

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: { message: "Login is not configured.", code: "auth_not_configured" } },
      { status: 503 }
    );
  }

  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json(
      { error: { message: "Please sign in.", code: "not_authenticated" } },
      { status: 401 }
    );
  }

  try {
    const conversations = await listConversations(user.id);
    return NextResponse.json({ conversations });
  } catch (error) {
    console.error("Could not list conversations:", error);
    return NextResponse.json(
      {
        error: {
          message: "Could not load your history. Please try again.",
          code: "history_failed"
        }
      },
      { status: 500 }
    );
  }
}
