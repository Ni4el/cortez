-- Run once when pg_cron is available. Keeps raw analytics for 180 days.
select cron.schedule(
  'analytics-retention',
  '0 3 * * *',
  $$select public.cleanup_analytics(180);$$
);
