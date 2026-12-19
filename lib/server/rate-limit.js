import { getAdminSupabaseClient } from "@/lib/supabase/admin";

/* ==========================================================================
   RATE LIMITING  (lib/server/ — server only)
   Counts are kept in Postgres, not memory: on Vercel each request can hit a
   different serverless instance, so an in-memory counter would not be shared.

   The quota RPCs run through the service-role client, and execute is revoked
   from the browser-facing `authenticated` role. The user id is passed in
   explicitly because the service-role connection has no end-user session.

   The limits live here and are passed into the SQL function, so changing
   them is a one-line edit with no database migration.
   ========================================================================== */

export const HOUR_LIMIT = 10;
export const DAY_LIMIT = 50;

/**
 * Reserve one question for `userId`.
 * Returns { allowed, requestId, retryAfterSeconds, usedHour, usedDay }.
 */
export async function consumeResearchQuota(userId) {
  if (!userId) {
    throw new Error("consumeResearchQuota requires a user id.");
  }

  const supabase = getAdminSupabaseClient();
  const { data, error } = await supabase.rpc("consume_research_quota", {
    p_user_id: userId,
    p_hour_limit: HOUR_LIMIT,
    p_day_limit: DAY_LIMIT
  });

  if (error) {
    throw error;
  }

  const row = Array.isArray(data) ? data[0] : data;

  if (!row) {
    throw new Error("consume_research_quota returned no result.");
  }

  return {
    allowed: Boolean(row.allowed),
    requestId: row.request_id,
    retryAfterSeconds: row.retry_after_seconds ?? 0,
    usedHour: row.used_hour ?? 0,
    usedDay: row.used_day ?? 0
  };
}

/** Give back a reserved slot when the research call fails. */
export async function releaseResearchQuota(userId, requestId) {
  if (!userId || !requestId) {
    return;
  }

  const supabase = getAdminSupabaseClient();
  const { error } = await supabase.rpc("release_research_quota", {
    p_user_id: userId,
    p_request_id: requestId
  });

  if (error) {
    throw error;
  }
}
