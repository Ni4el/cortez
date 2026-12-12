-- Configurable AHG36 automation interval: every 1, 3 or 5 days.
alter table public.ahg36_sync_settings
  add column if not exists interval_days integer not null default 1,
  add column if not exists last_sync_at timestamptz;

alter table public.ahg36_sync_settings
  drop constraint if exists ahg36_sync_settings_interval_days_check;

alter table public.ahg36_sync_settings
  add constraint ahg36_sync_settings_interval_days_check
  check (interval_days in (1, 3, 5));

-- Do not trigger an immediate automatic run after migration if a recent sync
-- has already completed successfully.
update public.ahg36_sync_settings s
set last_sync_at = (
  select max(finished_at)
  from public.ahg36_sync_runs
  where status in ('success', 'partial')
)
where s.id = true
  and s.last_sync_at is null
  and exists (
    select 1
    from public.ahg36_sync_runs
    where status in ('success', 'partial')
  );
