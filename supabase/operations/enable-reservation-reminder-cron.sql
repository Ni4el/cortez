-- Run once after applying the reservation reminder migration and adding Vault secrets.
-- Sends a buyer reminder when an active reservation is within 3 days of expiry.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

do $$
begin
  if not exists (select 1 from vault.decrypted_secrets where name = 'reservation_reminder_url')
    or not exists (select 1 from vault.decrypted_secrets where name = 'reservation_reminder_secret') then
    raise exception 'Configure reservation_reminder_url and reservation_reminder_secret in Vault first';
  end if;
end $$;

select cron.unschedule('artwork-reservation-reminder')
where exists (select 1 from cron.job where jobname = 'artwork-reservation-reminder');

select cron.schedule('artwork-reservation-reminder', '0 * * * *', $job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'reservation_reminder_url'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'reservation_reminder_secret')
    ),
    body := '{"kind":"reservation-reminders"}'::jsonb,
    timeout_milliseconds := 120000
  ) where extract(hour from now() at time zone 'Europe/Warsaw') = 9
$job$);
