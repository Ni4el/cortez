-- Run once after applying the artwork reservation migration.
-- Restores artworks to available after their 7-day reservation expires.
select cron.unschedule('artwork-reservation-expiry')
where exists (select 1 from cron.job where jobname = 'artwork-reservation-expiry');

select cron.schedule('artwork-reservation-expiry', '*/15 * * * *', $job$
  select public.expire_artwork_reservations();
$job$);
