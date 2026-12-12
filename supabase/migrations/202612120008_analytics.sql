-- First-party analytics: sessions, events, rate limiting and admin-only reads.
create table if not exists public.analytics_sessions (
  id uuid primary key default gen_random_uuid(),
  session_key uuid not null unique,
  visitor_key uuid null,
  started_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  entry_path text,
  referrer_host text,
  language text,
  currency text,
  device_type text check (device_type in ('mobile', 'tablet', 'desktop', 'unknown')),
  country_code text,
  is_bot boolean not null default false,
  is_test boolean not null default false,
  consent_state text not null default 'unknown'
    check (consent_state in ('unknown', 'granted', 'denied', 'not_required')),
  metadata jsonb not null default '{}'::jsonb
);

create table if not exists public.analytics_events (
  id bigint generated always as identity primary key,
  event_id uuid not null unique,
  session_key uuid not null,
  event_name text not null,
  occurred_at timestamptz,
  received_at timestamptz not null default now(),
  path text,
  route text,
  page_title text,
  referrer_host text,
  element_key text,
  element_tag text,
  target_path text,
  language text,
  currency text,
  device_type text,
  is_test boolean not null default false,
  viewport_width integer,
  viewport_height integer,
  duration_ms integer,
  props jsonb not null default '{}'::jsonb
);

create index if not exists analytics_sessions_started_idx
  on public.analytics_sessions (started_at desc);

create index if not exists analytics_sessions_visitor_idx
  on public.analytics_sessions (visitor_key)
  where visitor_key is not null;

create index if not exists analytics_events_time_idx
  on public.analytics_events (received_at desc);

create index if not exists analytics_events_name_time_idx
  on public.analytics_events (event_name, received_at desc);

create index if not exists analytics_events_session_idx
  on public.analytics_events (session_key, received_at);

create index if not exists analytics_events_path_time_idx
  on public.analytics_events (path, received_at desc);

create index if not exists analytics_events_props_gin_idx
  on public.analytics_events using gin (props);

alter table public.analytics_sessions enable row level security;
alter table public.analytics_events enable row level security;

grant select on public.analytics_sessions, public.analytics_events to authenticated;

create policy "Admins can read analytics sessions"
  on public.analytics_sessions for select
  to authenticated
  using (public.is_admin());

create policy "Admins can read analytics events"
  on public.analytics_events for select
  to authenticated
  using (public.is_admin());

-- Dedicated rate limiting for analytics ingestion.
create table if not exists public.analytics_rate_limits (
  key text primary key,
  window_start timestamptz not null default now(),
  count integer not null default 0 check (count >= 0)
);
alter table public.analytics_rate_limits enable row level security;

create or replace function public.consume_analytics_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  allowed boolean;
begin
  if p_key is null or length(p_key) = 0 or p_limit < 1 or p_window_seconds < 1 then
    return false;
  end if;
  insert into public.analytics_rate_limits (key, window_start, count)
  values (p_key, now(), 1)
  on conflict (key) do update set
    count = case
      when public.analytics_rate_limits.window_start <= now() - make_interval(secs => p_window_seconds) then 1
      else public.analytics_rate_limits.count + 1
    end,
    window_start = case
      when public.analytics_rate_limits.window_start <= now() - make_interval(secs => p_window_seconds) then now()
      else public.analytics_rate_limits.window_start
    end
  returning count <= p_limit into allowed;
  return allowed;
end $$;

revoke all on function public.consume_analytics_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_analytics_rate_limit(text, integer, integer) to service_role;

-- Retention helper. Schedule it separately when pg_cron is available.
create or replace function public.cleanup_analytics(p_days integer default 180)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_days < 30 then
    raise exception 'Retention must be at least 30 days';
  end if;
  delete from public.analytics_events
  where received_at < now() - make_interval(days => p_days);
  delete from public.analytics_sessions s
  where s.last_seen_at < now() - make_interval(days => p_days)
    and not exists (
      select 1 from public.analytics_events e where e.session_key = s.session_key
    );
end $$;

revoke all on function public.cleanup_analytics(integer) from public, anon, authenticated;
grant execute on function public.cleanup_analytics(integer) to service_role;
