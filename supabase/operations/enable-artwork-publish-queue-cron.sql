-- Run once after applying the artwork publish queue migration.
select cron.unschedule('artwork-publish-queue')
where exists (select 1 from cron.job where jobname = 'artwork-publish-queue');

select cron.schedule('artwork-publish-queue', '0 * * * *', $job$
  select public.run_artwork_publish_queue();
$job$);
