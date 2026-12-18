-- ==========================================================================
-- PHASE 5 — LOGIN, SAVED HISTORY, AND RATE LIMITING
--
-- Run this once in the Supabase dashboard: SQL Editor → New query → paste →
-- Run. It is safe to run again: tables and indexes use IF NOT EXISTS, and
-- policies/functions are dropped and recreated.
--
-- Security model:
--   * Every row carries user_id = auth.uid().
--   * Row Level Security (RLS) makes the database itself reject any query
--     that tries to read or write another user's rows.
--   * Rate limiting lives in a SECURITY DEFINER function so the browser can
--     never insert or edit its own usage rows directly.
-- ==========================================================================

-- --------------------------------------------------------------------------
-- Tables
-- --------------------------------------------------------------------------

-- One row per conversation, shown in the sidebar.
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null default 'New conversation',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- The question/answer pairs inside a conversation.
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  sources jsonb,
  created_at timestamptz not null default now()
);

-- One row per accepted research request. Used only for rate limiting.
create table if not exists public.research_requests (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists conversations_user_updated_idx
  on public.conversations (user_id, updated_at desc);

create index if not exists messages_conversation_created_idx
  on public.messages (conversation_id, created_at);

create index if not exists research_requests_user_created_idx
  on public.research_requests (user_id, created_at desc);

-- --------------------------------------------------------------------------
-- Row Level Security
-- --------------------------------------------------------------------------

alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.research_requests enable row level security;

drop policy if exists "Users manage their own conversations" on public.conversations;
create policy "Users manage their own conversations"
  on public.conversations
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- A message is allowed only if it belongs to the user AND its conversation
-- belongs to the user. The second check stops one user from writing into
-- another user's conversation by guessing a conversation id.
drop policy if exists "Users manage messages in their own conversations" on public.messages;
create policy "Users manage messages in their own conversations"
  on public.messages
  for all
  to authenticated
  using (
    auth.uid() = user_id
    and exists (
      select 1
      from public.conversations c
      where c.id = messages.conversation_id
        and c.user_id = auth.uid()
    )
  )
  with check (
    auth.uid() = user_id
    and exists (
      select 1
      from public.conversations c
      where c.id = messages.conversation_id
        and c.user_id = auth.uid()
    )
  );

-- Usage rows are written only by the functions below (which run as the
-- function owner and therefore bypass RLS). Users may read their own rows.
drop policy if exists "Users can view their own request history" on public.research_requests;
create policy "Users can view their own request history"
  on public.research_requests
  for select
  to authenticated
  using (auth.uid() = user_id);

-- --------------------------------------------------------------------------
-- Timestamps
-- --------------------------------------------------------------------------

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists conversations_touch_updated_at on public.conversations;
create trigger conversations_touch_updated_at
  before update on public.conversations
  for each row
  execute function public.touch_updated_at();

-- A new message bumps the conversation so the sidebar stays in recency order.
create or replace function public.touch_conversation_on_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.conversations
  set updated_at = now()
  where id = new.conversation_id;
  return new;
end;
$$;

drop trigger if exists messages_touch_conversation on public.messages;
create trigger messages_touch_conversation
  after insert on public.messages
  for each row
  execute function public.touch_conversation_on_message();

-- --------------------------------------------------------------------------
-- Rate limiting
--
-- Limits are arguments so they can be changed in one place (lib/server/
-- rate-limit.js) without editing the database.
--
-- The advisory lock serialises simultaneous requests from the same user, so
-- two tabs cannot both slip past the last remaining slot.
-- --------------------------------------------------------------------------

create or replace function public.consume_research_quota(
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
  v_user uuid := auth.uid();
  v_hour integer;
  v_day integer;
  v_oldest timestamptz;
  v_id bigint;
begin
  if v_user is null then
    raise exception 'Not authenticated' using errcode = '28000';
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

  if v_hour >= p_hour_limit then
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

  if v_day >= p_day_limit then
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

-- If the research call fails, the reserved slot is released so a provider
-- outage does not count against the user's limit.
create or replace function public.release_research_quota(p_request_id bigint)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.research_requests
  where id = p_request_id
    and user_id = auth.uid();
$$;

-- Only signed-in users may call these functions.
revoke all on function public.consume_research_quota(integer, integer) from public;
revoke all on function public.release_research_quota(bigint) from public;
grant execute on function public.consume_research_quota(integer, integer) to authenticated;
grant execute on function public.release_research_quota(bigint) to authenticated;

-- --------------------------------------------------------------------------
-- Table privileges
--
-- Row Level Security decides which rows a user can see, but the `authenticated`
-- role still needs table privileges before Postgres will run the query at
-- all. Nothing is granted to `anon` (signed-out visitors cannot read data).
-- --------------------------------------------------------------------------

revoke all on table public.conversations, public.messages, public.research_requests from anon;
revoke all on table public.conversations, public.messages, public.research_requests from public;

grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.conversations to authenticated;
grant select, insert, update, delete on table public.messages to authenticated;
-- History is written only by the SECURITY DEFINER function above; users just
-- read it back (RLS limits it to their own rows).
grant select on table public.research_requests to authenticated;

-- Optional housekeeping: call this occasionally (e.g. a daily cron) to keep
-- the usage table small. Rows older than a week no longer affect any limit.
create or replace function public.cleanup_old_research_requests()
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.research_requests
  where created_at < now() - interval '7 days';
$$;

revoke all on function public.cleanup_old_research_requests() from public;
