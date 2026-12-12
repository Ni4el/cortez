\set ON_ERROR_STOP on
begin;
create role anon;
create role authenticated;
create role service_role;
create function public.is_admin() returns boolean language sql stable as $$ select true $$;

\ir ../../supabase/migrations/202612120008_analytics.sql
\ir ../../supabase/migrations/202612120009_analytics_reports.sql
\ir ../../supabase/migrations/202612120010_analytics_consent.sql

insert into public.analytics_sessions (session_key, started_at, last_seen_at, entry_path, referrer_host, language, currency, device_type, consent_state)
values
  ('00000000-0000-4000-8000-000000000001', now() - interval '1 hour', now(), '/dziela', 'google.com', 'pl', 'PLN', 'desktop', 'granted'),
  ('00000000-0000-4000-8000-000000000002', now() - interval '1 hour', now(), '/dziela', null, 'en', 'GBP', 'mobile', 'granted'),
  ('00000000-0000-4000-8000-000000000003', now() - interval '1 hour', now(), '/dziela', 'google.com', 'pl', 'PLN', 'desktop', 'granted');

update public.analytics_sessions set is_test = true where session_key = '00000000-0000-4000-8000-000000000003';

insert into public.analytics_events (event_id, session_key, event_name, received_at, path, language, currency, device_type, referrer_host, props)
values
  ('00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000001', 'page_view', now() - interval '59 minutes', '/dziela', 'pl', 'PLN', 'desktop', 'google.com', '{}'::jsonb),
  ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000001', 'catalog_view', now() - interval '58 minutes', '/dziela', 'pl', 'PLN', 'desktop', 'google.com', '{"sort":"order-desc","active_filter_count":0}'::jsonb),
  ('00000000-0000-4000-8000-000000000103', '00000000-0000-4000-8000-000000000001', 'artwork_view', now() - interval '50 minutes', '/dziela/obraz-a', 'pl', 'PLN', 'desktop', 'google.com', '{"artwork_slug":"obraz-a"}'::jsonb),
  ('00000000-0000-4000-8000-000000000104', '00000000-0000-4000-8000-000000000001', 'buy_open', now() - interval '40 minutes', '/dziela/obraz-a', 'pl', 'PLN', 'desktop', 'google.com', '{"artwork_slug":"obraz-a","session_catalog_age_ms":1000}'::jsonb),
  ('00000000-0000-4000-8000-000000000105', '00000000-0000-4000-8000-000000000001', 'reservation_submit', now() - interval '35 minutes', '/dziela/obraz-a', 'pl', 'PLN', 'desktop', 'google.com', '{"artwork_slug":"obraz-a"}'::jsonb),
  ('00000000-0000-4000-8000-000000000106', '00000000-0000-4000-8000-000000000001', 'reservation_success', now() - interval '34 minutes', '/dziela/obraz-a', 'pl', 'PLN', 'desktop', 'google.com', '{"artwork_slug":"obraz-a"}'::jsonb),
  ('00000000-0000-4000-8000-000000000107', '00000000-0000-4000-8000-000000000001', 'engagement_time', now() - interval '33 minutes', '/dziela/obraz-a', 'pl', 'PLN', 'desktop', 'google.com', '{"engagement_ms":10000}'::jsonb),
  ('00000000-0000-4000-8000-000000000108', '00000000-0000-4000-8000-000000000001', 'scroll_depth', now() - interval '32 minutes', '/dziela', 'pl', 'PLN', 'desktop', 'google.com', '{"depth_percent":25}'::jsonb),
  ('00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000002', 'page_view', now() - interval '59 minutes', '/dziela', 'en', 'GBP', 'mobile', null, '{}'::jsonb),
  ('00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-000000000002', 'catalog_view', now() - interval '58 minutes', '/dziela', 'en', 'GBP', 'mobile', null, '{"sort":"order-desc","active_filter_count":0}'::jsonb),
  ('00000000-0000-4000-8000-000000000203', '00000000-0000-4000-8000-000000000002', 'artwork_view', now() - interval '50 minutes', '/dziela/obraz-a', 'en', 'GBP', 'mobile', null, '{"artwork_slug":"obraz-a"}'::jsonb),
  ('00000000-0000-4000-8000-000000000204', '00000000-0000-4000-8000-000000000002', 'buy_open', now() - interval '40 minutes', '/dziela/obraz-a', 'en', 'GBP', 'mobile', null, '{"artwork_slug":"obraz-a","session_catalog_age_ms":3000}'::jsonb),
  ('00000000-0000-4000-8000-000000000205', '00000000-0000-4000-8000-000000000002', 'engagement_time', now() - interval '39 minutes', '/dziela/obraz-a', 'en', 'GBP', 'mobile', null, '{"engagement_ms":5000}'::jsonb),
  ('00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000003', 'page_view', now() - interval '59 minutes', '/dziela', 'pl', 'PLN', 'desktop', 'google.com', '{}'::jsonb);

update public.analytics_events set is_test = true where session_key = '00000000-0000-4000-8000-000000000003';

do $$
declare
  summary jsonb;
  recent jsonb;
  filtered jsonb;
begin
  summary := public.analytics_summary(now() - interval '1 day', now() + interval '1 day');
  if (summary->>'sessions')::int <> 2 then raise exception 'summary sessions: %', summary->>'sessions'; end if;
  if (summary->>'pageviews')::int <> 2 then raise exception 'summary pageviews'; end if;
  if (summary->>'artwork_views')::int <> 2 then raise exception 'summary artwork_views'; end if;
  if (summary->>'buy_opens')::int <> 2 then raise exception 'summary buy_opens'; end if;
  if (summary->>'reservation_submits')::int <> 1 then raise exception 'summary reservation_submits'; end if;
  if (summary->>'reservation_successes')::int <> 1 then raise exception 'summary reservation_successes'; end if;
  if jsonb_array_length(summary->'funnel') <> 5 then raise exception 'summary funnel length'; end if;
  if (summary->'funnel'->0->>'sessions')::int <> 2 then raise exception 'funnel catalog'; end if;
  if (summary->'funnel'->3->>'sessions')::int <> 1 then raise exception 'funnel submit'; end if;
  if (summary->'catalog_to_buy'->>'count')::int <> 2 then raise exception 'catalog_to_buy count'; end if;
  if (summary->'catalog_to_buy'->>'median_ms')::numeric <> 2000 then raise exception 'catalog_to_buy median'; end if;
  if (summary->'engagement'->>'total_ms')::numeric <> 15000 then raise exception 'engagement total'; end if;
  if jsonb_array_length(summary->'scroll_stats') <> 1 then raise exception 'scroll stats length'; end if;
  if (summary->'scroll_stats'->0->>'at_25')::int <> 1 then raise exception 'scroll stats 25'; end if;
  if jsonb_array_length(summary->'top_artworks') <> 1 then raise exception 'top artworks length'; end if;
  if (summary->'top_artworks'->0->>'slug') <> 'obraz-a' then raise exception 'top artwork slug'; end if;
  if (summary->'top_artworks'->0->>'reservations')::int <> 1 then raise exception 'top artwork reservations'; end if;

  filtered := public.analytics_summary(now() - interval '1 day', now() + interval '1 day', 'en');
  if (filtered->>'sessions')::int <> 1 then raise exception 'language filter sessions'; end if;
  if (filtered->>'buy_opens')::int <> 1 then raise exception 'language filter buy'; end if;

  recent := public.analytics_recent_events(now() - interval '1 day', now() + interval '1 day', null, null, null, null, 100);
  if jsonb_array_length(recent) < 10 then raise exception 'recent events length'; end if;
end $$;

rollback;
