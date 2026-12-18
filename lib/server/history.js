import { getServerSupabaseClient } from "@/lib/supabase/server";

/* ==========================================================================
   HISTORY  (lib/server/ — server only)
   Saving and loading a user's conversations. Every query runs through the
   user's own Supabase client, so Row Level Security limits it to their rows.
   The explicit `.eq("user_id", userId)` filters are a second layer of safety.
   ========================================================================== */

const HISTORY_LIMIT = 50;
const MAX_TITLE_LENGTH = 80;

function makeTitle(question) {
  const singleLine = String(question || "").replace(/\s+/g, " ").trim();

  if (!singleLine) {
    return "New conversation";
  }

  if (singleLine.length <= MAX_TITLE_LENGTH) {
    return singleLine;
  }

  return `${singleLine.slice(0, MAX_TITLE_LENGTH - 1).trimEnd()}…`;
}

/** Sidebar list, newest conversation first. */
export async function listConversations(userId) {
  const supabase = await getServerSupabaseClient();
  const { data, error } = await supabase
    .from("conversations")
    .select("id, title, updated_at")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(HISTORY_LIMIT);

  if (error) {
    throw error;
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    updatedAt: row.updated_at
  }));
}

function pairMessages(rows) {
  const exchanges = [];
  let pendingQuestion = null;

  for (const row of rows ?? []) {
    if (row.role === "user") {
      pendingQuestion = row;
      continue;
    }

    if (row.role === "assistant" && pendingQuestion) {
      exchanges.push({
        id: row.id,
        question: pendingQuestion.content,
        answer: row.content,
        sources: Array.isArray(row.sources) ? row.sources : []
      });
      pendingQuestion = null;
    }
  }

  return exchanges;
}

/** One conversation with its question/answer pairs, or null if not found. */
export async function getConversation(userId, conversationId) {
  const supabase = await getServerSupabaseClient();

  const { data: conversation, error: conversationError } = await supabase
    .from("conversations")
    .select("id, title")
    .eq("id", conversationId)
    .eq("user_id", userId)
    .maybeSingle();

  if (conversationError) {
    throw conversationError;
  }

  if (!conversation) {
    return null;
  }

  const { data: rows, error: messagesError } = await supabase
    .from("messages")
    .select("id, role, content, sources, created_at")
    .eq("conversation_id", conversationId)
    .eq("user_id", userId)
    .order("created_at", { ascending: true });

  if (messagesError) {
    throw messagesError;
  }

  return {
    conversation,
    messages: pairMessages(rows)
  };
}

/**
 * Save one question + answer. Reuses `conversationId` if it belongs to the
 * user; otherwise starts a new conversation and returns its id.
 */
export async function saveExchange({
  userId,
  conversationId,
  question,
  answer,
  sources
}) {
  const supabase = await getServerSupabaseClient();
  let id = null;

  if (conversationId) {
    const { data: existing, error: lookupError } = await supabase
      .from("conversations")
      .select("id")
      .eq("id", conversationId)
      .eq("user_id", userId)
      .maybeSingle();

    if (lookupError) {
      throw lookupError;
    }

    id = existing?.id ?? null;
  }

  if (!id) {
    const { data: created, error: createError } = await supabase
      .from("conversations")
      .insert({ user_id: userId, title: makeTitle(question) })
      .select("id")
      .single();

    if (createError) {
      throw createError;
    }

    id = created.id;
  }

  const { error: insertError } = await supabase.from("messages").insert([
    {
      conversation_id: id,
      user_id: userId,
      role: "user",
      content: question,
      sources: null
    },
    {
      conversation_id: id,
      user_id: userId,
      role: "assistant",
      content: answer,
      sources: Array.isArray(sources) ? sources : []
    }
  ]);

  if (insertError) {
    throw insertError;
  }

  return id;
}
