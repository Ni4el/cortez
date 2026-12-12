-- Server-side consent receipts. No IP, e-mail, fingerprint or reservation identifiers.
create table if not exists public.analytics_consent_log (
  id bigint generated always as identity primary key,
  consent_id uuid not null,
  created_at timestamptz not null default now(),
  decision text not null check (decision in ('granted', 'denied', 'withdrawn', 'deleted')),
  analytics boolean not null,
  marketing boolean not null default false,
  banner_version text not null check (char_length(banner_version) between 1 and 64),
  privacy_version text not null check (char_length(privacy_version) between 1 and 64),
  language text not null check (char_length(language) between 1 and 12)
);

create index if not exists analytics_consent_log_consent_idx
  on public.analytics_consent_log (consent_id, created_at desc);

create index if not exists analytics_consent_log_time_idx
  on public.analytics_consent_log (created_at desc);

alter table public.analytics_consent_log enable row level security;
grant select on public.analytics_consent_log to authenticated;

create policy "Admins can read analytics consent log"
  on public.analytics_consent_log for select
  to authenticated
  using (public.is_admin());

-- Extend the existing retention helper with consent log cleanup.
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
  delete from public.analytics_consent_log l
  where l.decision in ('withdrawn', 'denied', 'deleted')
    and l.created_at < now() - interval '3 years'
    and not exists (
      select 1 from public.analytics_consent_log newer
      where newer.consent_id = l.consent_id and newer.created_at > l.created_at
    );
  delete from public.analytics_consent_log l
  where l.created_at < now() - interval '3 years'
    and exists (
      select 1 from public.analytics_consent_log newer
      where newer.consent_id = l.consent_id and newer.created_at > l.created_at
    );
end $$;

revoke all on function public.cleanup_analytics(integer) from public, anon, authenticated;
grant execute on function public.cleanup_analytics(integer) to service_role;
