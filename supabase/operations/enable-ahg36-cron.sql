-- Run manually once after reviewing, migrating, deploying and testing the Edge Function.
-- Store ahg36_sync_url and ahg36_sync_secret in Supabase Vault first.
-- The admin panel controls public.ahg36_sync_settings.automation_enabled; this job
-- stays installed and simply skips HTTP requests while automation is disabled.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;
do $$
begin
  if not exists (select 1 from vault.decrypted_secrets where name = 'ahg36_sync_url')
    or not exists (select 1 from vault.decrypted_secrets where name = 'ahg36_sync_secret') then
    raise exception 'Configure ahg36_sync_url and ahg36_sync_secret in Vault first';
  end if;
  if not exists (select 1 from public.ahg36_sync_settings where id = true) then
    raise exception 'Apply the AHG36 automation migration first';
  end if;
end $$;

select cron.unschedule('ahg36-daily-sync')
where exists (select 1 from cron.job where jobname = 'ahg36-daily-sync');

select cron.schedule('ahg36-daily-sync', '0 * * * *', $job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'ahg36_sync_url'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret',
      (select decrypted_secret from vault.decrypted_secrets where name = 'ahg36_sync_secret')),
    body := '{}'::jsonb, timeout_milliseconds := 150000
  )
  from public.ahg36_sync_settings s
  where s.id = true
    and s.automation_enabled
    and extract(hour from now() at time zone s.timezone) = extract(hour from s.run_at)
    and extract(minute from now() at time zone s.timezone) = 0
    and (s.last_sync_at is null or s.last_sync_at <= now() - make_interval(days => s.interval_days))
$job$);
