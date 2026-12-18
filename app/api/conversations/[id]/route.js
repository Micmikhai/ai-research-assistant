import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getCurrentUser } from "@/lib/supabase/server";
import { getConversation } from "@/lib/server/history";

/* ==========================================================================
   GET /api/conversations/[id]
   One saved conversation with its question/answer pairs. Row Level Security
   means another user's conversation id simply comes back as not found.
   ========================================================================== */

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request, { params }) {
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

  const { id } = await params;

  if (!UUID_PATTERN.test(id || "")) {
    return NextResponse.json(
      { error: { message: "Conversation not found.", code: "not_found" } },
      { status: 404 }
    );
  }

  try {
    const result = await getConversation(user.id, id);

    if (!result) {
      return NextResponse.json(
        { error: { message: "Conversation not found.", code: "not_found" } },
        { status: 404 }
      );
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error("Could not load conversation:", error);
    return NextResponse.json(
      {
        error: {
          message: "Could not load that conversation. Please try again.",
          code: "history_failed"
        }
      },
      { status: 500 }
    );
  }
}
