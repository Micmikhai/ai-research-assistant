-- ==========================================================================
-- PHASE 6 — SERVER-ONLY RATE LIMITING
--
-- Run this once after 0001 in the Supabase dashboard: SQL Editor → New query
-- → paste → Run. It is safe to run again.
--
-- Why: in 0001 the quota functions were callable by the `authenticated` role,
-- and therefore by the signed-in browser using the public anon key. That let
-- a user call release_research_quota on their own rows (or pass huge limits
-- to consume_research_quota) and bypass the rate limits.
--
-- Now the quota functions are executed only by the server's service-role
-- client: execute is revoked from `public`, `anon`, and `authenticated`, and
-- granted only to `service_role`. The functions take the user id explicitly
-- (a service-role connection has no end-user session). Signed-in users can no
-- longer read the research_requests table either.
-- ==========================================================================

-- Remove the old client-callable signatures.
drop function if exists public.consume_research_quota(integer, integer);
drop function if exists public.release_research_quota(bigint);

-- Usage rows are now completely server-managed: no client reads or writes.
drop policy if exists "Users can view their own request history" on public.research_requests;
revoke all on table public.research_requests from authenticated;
revoke all on table public.research_requests from anon;

-- --------------------------------------------------------------------------
-- Rate limiting (service-role only)
-- --------------------------------------------------------------------------

create or replace function public.consume_research_quota(
  p_user_id uuid,
  p_hour_limit integer default 10,
  p_day_limit integer default 50
)
returns table (
  allowed boolean,
  request_id bigint,
  retry_after_seconds integer,
  used_hour integer,
  used_day integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := p_user_id;
  v_hour_limit integer := greatest(1, coalesce(p_hour_limit, 10));
  v_day_limit integer := greatest(1, coalesce(p_day_limit, 50));
  v_hour integer;
  v_day integer;
  v_oldest timestamptz;
  v_id bigint;
begin
  if v_user is null then
    raise exception 'User id is required' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));

  select count(*) into v_hour
  from public.research_requests
  where user_id = v_user
    and created_at > now() - interval '1 hour';

  select count(*) into v_day
  from public.research_requests
  where user_id = v_user
    and created_at > now() - interval '24 hours';

  if v_hour >= v_hour_limit then
    select created_at into v_oldest
    from public.research_requests
    where user_id = v_user
      and created_at > now() - interval '1 hour'
    order by created_at asc
    limit 1;

    return query
    select false,
      null::bigint,
      greatest(1, ceil(extract(epoch from (v_oldest + interval '1 hour' - now())))::integer),
      v_hour,
      v_day;
    return;
  end if;

  if v_day >= v_day_limit then
    select created_at into v_oldest
    from public.research_requests
    where user_id = v_user
      and created_at > now() - interval '24 hours'
    order by created_at asc
    limit 1;

    return query
    select false,
      null::bigint,
      greatest(1, ceil(extract(epoch from (v_oldest + interval '24 hours' - now())))::integer),
      v_hour,
      v_day;
    return;
  end if;

  insert into public.research_requests (user_id)
  values (v_user)
  returning id into v_id;

  return query select true, v_id, 0, v_hour + 1, v_day + 1;
end;
$$;

-- Release a failed reservation. Both the user id and the request id must
-- match, so the server can only free the slot it just reserved.
create or replace function public.release_research_quota(
  p_user_id uuid,
  p_request_id bigint
)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.research_requests
  where id = p_request_id
    and user_id = p_user_id
    and p_user_id is not null;
$$;

-- Lock both functions down to the server's service-role connection.
revoke all on function public.consume_research_quota(uuid, integer, integer) from public;
revoke all on function public.consume_research_quota(uuid, integer, integer) from anon;
revoke all on function public.consume_research_quota(uuid, integer, integer) from authenticated;
grant execute on function public.consume_research_quota(uuid, integer, integer) to service_role;

revoke all on function public.release_research_quota(uuid, bigint) from public;
revoke all on function public.release_research_quota(uuid, bigint) from anon;
revoke all on function public.release_research_quota(uuid, bigint) from authenticated;
grant execute on function public.release_research_quota(uuid, bigint) to service_role;

-- Housekeeping stays server-only as well (already revoked from public in 0001).
revoke all on function public.cleanup_old_research_requests() from anon;
revoke all on function public.cleanup_old_research_requests() from authenticated;
