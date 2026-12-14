-- Ensure analytics test-traffic flags exist on databases where the tables were
-- created before is_test was introduced.
alter table public.analytics_sessions
  add column if not exists is_test boolean not null default false;

alter table public.analytics_events
  add column if not exists is_test boolean not null default false;
