-- Admin-only aggregated analytics reports, without downloading raw events.
create or replace function public.analytics_summary(
  p_from timestamptz,
  p_to timestamptz,
  p_language text default null,
  p_currency text default null,
  p_device text default null,
  p_source text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if not public.is_admin() then
    raise exception 'forbidden';
  end if;
  if p_from is null or p_to is null or p_to <= p_from or p_to - p_from > interval '366 days' then
    raise exception 'Invalid date range';
  end if;

  with filtered as (
    select e.*
    from public.analytics_events e
    where e.received_at >= p_from
      and e.received_at < p_to
      and not e.is_test
      and (p_language is null or e.language = p_language)
      and (p_currency is null or e.currency = p_currency)
      and (p_device is null or e.device_type = p_device)
      and (p_source is null or e.referrer_host = p_source)
  ),
  filtered_sessions as (
    select s.*
    from public.analytics_sessions s
    where s.last_seen_at >= p_from
      and s.started_at < p_to
      and not s.is_test
      and (p_language is null or s.language = p_language)
      and (p_currency is null or s.currency = p_currency)
      and (p_device is null or s.device_type = p_device)
      and (p_source is null or s.referrer_host = p_source)
  ),
  daily as (
    select
      date_trunc('day', e.received_at)::date as day,
      count(distinct e.session_key) as sessions,
      count(*) filter (where e.event_name = 'page_view') as pageviews
    from filtered e
    group by 1
  ),
  top_pages as (
    select e.path, count(*) as views, count(distinct e.session_key) as sessions
    from filtered e
    where e.event_name = 'page_view'
    group by e.path
    order by views desc
    limit 10
  ),
  artwork_stats as (
    select
      e.props->>'artwork_slug' as slug,
      count(*) filter (where e.event_name = 'artwork_view') as views,
      count(distinct e.session_key) filter (where e.event_name = 'artwork_view') as view_sessions,
      count(*) filter (where e.event_name = 'buy_open') as buys,
      count(distinct e.session_key) filter (where e.event_name = 'buy_open') as buy_sessions,
      count(*) filter (where e.event_name = 'reservation_success') as reservations
    from filtered e
    where e.event_name in ('artwork_view', 'buy_open', 'reservation_success')
      and e.props ? 'artwork_slug'
    group by 1
    order by views desc
    limit 10
  ),
  top_clicks as (
    select
      coalesce(e.element_key, e.props->>'element_key', '(bez klucza)') as element_key,
      count(*) as clicks,
      count(distinct e.session_key) as sessions
    from filtered e
    where e.event_name = 'select_content'
    group by 1
    order by clicks desc
    limit 10
  ),
  languages as (
    select e.language as value, count(*) as events, count(distinct e.session_key) as sessions
    from filtered e
    where e.language is not null
    group by 1
    order by events desc
  ),
  currencies as (
    select e.currency as value, count(*) as events, count(distinct e.session_key) as sessions
    from filtered e
    where e.currency is not null
    group by 1
    order by events desc
  ),
  devices as (
    select e.device_type as value, count(*) as events, count(distinct e.session_key) as sessions
    from filtered e
    where e.device_type is not null
    group by 1
    order by events desc
  ),
  ordered as (
    select
      e.session_key,
      e.event_name,
      row_number() over (partition by e.session_key order by e.received_at, e.id) as rn
    from filtered e
    where e.event_name in ('catalog_view', 'artwork_view', 'buy_open', 'reservation_submit', 'reservation_success')
  ),
  session_reach as (
    select
      session_key,
      max(case when event_name = 'catalog_view' then rn end) as catalog_rn,
      max(case when event_name = 'artwork_view' then rn end) as artwork_rn,
      max(case when event_name = 'buy_open' then rn end) as buy_rn,
      max(case when event_name = 'reservation_submit' then rn end) as submit_rn,
      max(case when event_name = 'reservation_success' then rn end) as success_rn
    from ordered
    group by session_key
  ),
  funnel as (
    select
      count(*) filter (where catalog_rn is not null) as catalog_sessions,
      count(*) filter (where catalog_rn is not null and artwork_rn > catalog_rn) as artwork_sessions,
      count(*) filter (where catalog_rn is not null and artwork_rn > catalog_rn and buy_rn > artwork_rn) as buy_sessions,
      count(*) filter (where catalog_rn is not null and artwork_rn > catalog_rn and buy_rn > artwork_rn and submit_rn > buy_rn) as submit_sessions,
      count(*) filter (where catalog_rn is not null and artwork_rn > catalog_rn and buy_rn > artwork_rn and submit_rn > buy_rn and success_rn > submit_rn) as success_sessions
    from session_reach
  ),
  catalog_to_buy as (
    select
      count(*) as count,
      percentile_cont(0.5) within group (order by age) as median_ms,
      percentile_cont(0.9) within group (order by age) as p90_ms
    from (
      select coalesce(
        (e.props->>'session_catalog_age_ms')::numeric,
        (e.props->>'catalog_age_ms')::numeric
      ) as age
      from filtered e
      where e.event_name = 'buy_open'
        and coalesce(e.props->>'session_catalog_age_ms', e.props->>'catalog_age_ms') is not null
    ) ages
  ),
  engagement as (
    select
      coalesce(sum((e.props->>'engagement_ms')::numeric), 0) as total_ms,
      count(distinct e.session_key) as sessions
    from filtered e
    where e.event_name = 'engagement_time'
  ),
  sources as (
    select
      coalesce(e.referrer_host, '(bezpośrednie)') as value,
      count(*) as events,
      count(distinct e.session_key) as sessions
    from filtered e
    group by 1
    order by events desc
    limit 10
  ),
  top_rooms as (
    select
      e.props->>'room_slug' as slug,
      count(*) as opens,
      count(distinct e.session_key) as sessions
    from filtered e
    where e.event_name = 'room_open' and e.props ? 'room_slug'
    group by 1
    order by opens desc
    limit 10
  ),
  top_views as (
    select
      e.props->>'view_slug' as slug,
      count(*) as opens,
      count(distinct e.session_key) as sessions
    from filtered e
    where e.event_name = 'view_open' and e.props ? 'view_slug'
    group by 1
    order by opens desc
    limit 10
  ),
  scroll_stats as (
    select
      coalesce(e.path, '(brak)') as path,
      count(distinct e.session_key) filter (where (e.props->>'depth_percent')::int = 25) as at_25,
      count(distinct e.session_key) filter (where (e.props->>'depth_percent')::int = 50) as at_50,
      count(distinct e.session_key) filter (where (e.props->>'depth_percent')::int = 75) as at_75,
      count(distinct e.session_key) filter (where (e.props->>'depth_percent')::int = 90) as at_90
    from filtered e
    where e.event_name = 'scroll_depth'
    group by 1
    order by at_25 desc
    limit 10
  ),
  engagement_pages as (
    select
      coalesce(e.path, '(brak)') as path,
      sum((e.props->>'engagement_ms')::numeric) as total_ms,
      count(distinct e.session_key) as sessions
    from filtered e
    where e.event_name = 'engagement_time'
    group by 1
    order by total_ms desc
    limit 10
  )
  select jsonb_build_object(
    'sessions', (select count(*) from filtered_sessions),
    'pageviews', (select count(*) from filtered e where event_name = 'page_view'),
    'artwork_views', (select count(*) from filtered e where event_name = 'artwork_view'),
    'buy_opens', (select count(*) from filtered e where event_name = 'buy_open'),
    'reservation_submits', (select count(*) from filtered e where event_name = 'reservation_submit'),
    'reservation_successes', (select count(*) from filtered e where event_name = 'reservation_success'),
    'language_changes', (select count(*) from filtered e where event_name = 'language_change'),
    'currency_changes', (select count(*) from filtered e where event_name = 'currency_change'),
    'daily', coalesce((
      select jsonb_agg(jsonb_build_object('day', day, 'sessions', sessions, 'pageviews', pageviews) order by day)
      from daily
    ), '[]'::jsonb),
    'top_pages', coalesce((
      select jsonb_agg(jsonb_build_object('path', path, 'views', views, 'sessions', sessions) order by views desc)
      from top_pages
    ), '[]'::jsonb),
    'top_artworks', coalesce((
      select jsonb_agg(jsonb_build_object(
        'slug', slug, 'views', views, 'view_sessions', view_sessions,
        'buys', buys, 'buy_sessions', buy_sessions, 'reservations', reservations
      ) order by views desc)
      from artwork_stats
    ), '[]'::jsonb),
    'top_clicks', coalesce((
      select jsonb_agg(jsonb_build_object('key', element_key, 'clicks', clicks, 'sessions', sessions) order by clicks desc)
      from top_clicks
    ), '[]'::jsonb),
    'languages', coalesce((
      select jsonb_agg(jsonb_build_object('value', value, 'events', events, 'sessions', sessions) order by events desc)
      from languages
    ), '[]'::jsonb),
    'currencies', coalesce((
      select jsonb_agg(jsonb_build_object('value', value, 'events', events, 'sessions', sessions) order by events desc)
      from currencies
    ), '[]'::jsonb),
    'devices', coalesce((
      select jsonb_agg(jsonb_build_object('value', value, 'events', events, 'sessions', sessions) order by events desc)
      from devices
    ), '[]'::jsonb),
    'sources', coalesce((
      select jsonb_agg(jsonb_build_object('value', value, 'events', events, 'sessions', sessions) order by events desc)
      from sources
    ), '[]'::jsonb),
    'top_rooms', coalesce((
      select jsonb_agg(jsonb_build_object('slug', slug, 'opens', opens, 'sessions', sessions) order by opens desc)
      from top_rooms
    ), '[]'::jsonb),
    'top_views', coalesce((
      select jsonb_agg(jsonb_build_object('slug', slug, 'opens', opens, 'sessions', sessions) order by opens desc)
      from top_views
    ), '[]'::jsonb),
    'scroll_stats', coalesce((
      select jsonb_agg(jsonb_build_object('path', path, 'at_25', at_25, 'at_50', at_50, 'at_75', at_75, 'at_90', at_90) order by at_25 desc)
      from scroll_stats
    ), '[]'::jsonb),
    'engagement_pages', coalesce((
      select jsonb_agg(jsonb_build_object('path', path, 'total_ms', total_ms, 'sessions', sessions) order by total_ms desc)
      from engagement_pages
    ), '[]'::jsonb),
    'funnel', coalesce((
      select jsonb_build_array(
        jsonb_build_object('key', 'catalog_view', 'label', 'Katalog', 'sessions', catalog_sessions),
        jsonb_build_object('key', 'artwork_view', 'label', 'Dzieło', 'sessions', artwork_sessions),
        jsonb_build_object('key', 'buy_open', 'label', 'Otwarcie „Kup”', 'sessions', buy_sessions),
        jsonb_build_object('key', 'reservation_submit', 'label', 'Wysłanie formularza', 'sessions', submit_sessions),
        jsonb_build_object('key', 'reservation_success', 'label', 'Rezerwacja', 'sessions', success_sessions)
      )
      from funnel
    ), '[]'::jsonb),
    'catalog_to_buy', coalesce((
      select jsonb_build_object('count', count, 'median_ms', median_ms, 'p90_ms', p90_ms)
      from catalog_to_buy
    ), '{"count":0,"median_ms":null,"p90_ms":null}'::jsonb),
    'engagement', coalesce((
      select jsonb_build_object('total_ms', total_ms, 'sessions', sessions)
      from engagement
    ), '{"total_ms":0,"sessions":0}'::jsonb)
  ) into result;

  return result;
end $$;

revoke all on function public.analytics_summary(timestamptz, timestamptz, text, text, text, text) from public, anon;
grant execute on function public.analytics_summary(timestamptz, timestamptz, text, text, text, text) to authenticated;

create or replace function public.analytics_recent_events(
  p_from timestamptz,
  p_to timestamptz,
  p_language text default null,
  p_currency text default null,
  p_device text default null,
  p_source text default null,
  p_limit integer default 100
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if not public.is_admin() then
    raise exception 'forbidden';
  end if;
  if p_from is null or p_to is null or p_to <= p_from or p_to - p_from > interval '366 days' then
    raise exception 'Invalid date range';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 500 then
    raise exception 'Invalid limit';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'event_id', event_id,
    'event_name', event_name,
    'received_at', received_at,
    'path', path,
    'session_key', session_key,
    'element_key', element_key,
    'artwork_slug', props->>'artwork_slug'
  ) order by received_at desc), '[]'::jsonb)
  into result
  from (
    select e.*
    from public.analytics_events e
    where e.received_at >= p_from
      and e.received_at < p_to
      and not e.is_test
      and (p_language is null or e.language = p_language)
      and (p_currency is null or e.currency = p_currency)
      and (p_device is null or e.device_type = p_device)
      and (p_source is null or e.referrer_host = p_source)
    order by e.received_at desc
    limit p_limit
  ) e;

  return result;
end $$;

revoke all on function public.analytics_recent_events(timestamptz, timestamptz, text, text, text, text, integer) from public, anon;
grant execute on function public.analytics_recent_events(timestamptz, timestamptz, text, text, text, text, integer) to authenticated;
