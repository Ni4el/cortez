-- Actionable analytics: readable traffic sources, language+currency pairs, entry pages and clicked UI context.

create or replace function public.analytics_source_key(p_host text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_host is null or btrim(p_host) = '' then 'direct'
    when lower(btrim(p_host)) in ('cortez-malarz.pl', 'www.cortez-malarz.pl') then 'direct'
    when lower(btrim(p_host)) ~ '^([a-z0-9-]+\.)*(facebook\.com|fb\.com|fb\.me|messenger\.com)$' then 'facebook'
    when lower(btrim(p_host)) ~ '^([a-z0-9-]+\.)*(instagram\.com|instagr\.am)$' then 'instagram'
    when lower(btrim(p_host)) ~ '^([a-z0-9-]+\.)*google\.[a-z.]+$' then 'google'
    when lower(btrim(p_host)) ~ '^([a-z0-9-]+\.)*(bing\.com|duckduckgo\.com|search\.yahoo\.com|yandex\.[a-z.]+)$' then 'search'
    else lower(btrim(p_host))
  end;
$$;

revoke all on function public.analytics_source_key(text) from public, anon, authenticated;

create index if not exists analytics_sessions_referrer_idx
  on public.analytics_sessions (referrer_host);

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
    select
      e.*,
      public.analytics_source_key(coalesce(s.referrer_host, e.referrer_host)) as source_key
    from public.analytics_events e
    left join public.analytics_sessions s on s.session_key = e.session_key
    where e.received_at >= p_from
      and e.received_at < p_to
      and not e.is_test
      and (p_language is null or e.language = p_language)
      and (p_currency is null or e.currency = p_currency)
      and (p_device is null or e.device_type = p_device)
      and (
        p_source is null
        or public.analytics_source_key(coalesce(s.referrer_host, e.referrer_host)) = p_source
        or coalesce(s.referrer_host, e.referrer_host) = p_source
      )
  ),
  filtered_sessions as (
    select
      s.*,
      public.analytics_source_key(s.referrer_host) as source_key
    from public.analytics_sessions s
    where s.last_seen_at >= p_from
      and s.started_at < p_to
      and not s.is_test
      and (p_language is null or s.language = p_language)
      and (p_currency is null or s.currency = p_currency)
      and (p_device is null or s.device_type = p_device)
      and (p_source is null or public.analytics_source_key(s.referrer_host) = p_source or s.referrer_host = p_source)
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
      coalesce(e.path, '(brak)') as path,
      e.event_name,
      coalesce(e.props->>'destination_host', '') as destination_host,
      count(*) as clicks,
      count(distinct e.session_key) as sessions
    from filtered e
    where e.event_name in ('select_content', 'outbound_click')
    group by 1, 2, 3, 4
    order by clicks desc
    limit 20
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
  language_currencies as (
    select
      coalesce(e.language, '(brak)') as language,
      coalesce(e.currency, '(brak)') as currency,
      count(*) as events,
      count(distinct e.session_key) as sessions
    from filtered e
    group by 1, 2
    order by sessions desc, events desc
    limit 20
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
  source_sessions as (
    select s.source_key as value, count(*) as sessions
    from filtered_sessions s
    group by 1
  ),
  source_events as (
    select e.source_key as value, count(*) as events
    from filtered e
    group by 1
  ),
  source_hosts as (
    select
      s.source_key as value,
      array_remove(array_agg(distinct s.referrer_host order by s.referrer_host), null) as hosts
    from filtered_sessions s
    group by 1
  ),
  sources as (
    select
      ss.value,
      coalesce(se.events, 0) as events,
      ss.sessions,
      coalesce(sh.hosts, array[]::text[]) as hosts
    from source_sessions ss
    left join source_events se on se.value = ss.value
    left join source_hosts sh on sh.value = ss.value
    order by ss.sessions desc, coalesce(se.events, 0) desc
    limit 10
  ),
  entry_pages as (
    select
      coalesce(s.entry_path, '(brak)') as path,
      count(*) as sessions,
      count(*) filter (where s.source_key = 'direct') as direct_sessions
    from filtered_sessions s
    group by 1
    order by sessions desc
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
      select jsonb_agg(jsonb_build_object(
        'key', element_key,
        'path', path,
        'event_name', event_name,
        'destination_host', nullif(destination_host, ''),
        'clicks', clicks,
        'sessions', sessions
      ) order by clicks desc)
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
    'language_currencies', coalesce((
      select jsonb_agg(jsonb_build_object(
        'language', language, 'currency', currency, 'events', events, 'sessions', sessions
      ) order by sessions desc, events desc)
      from language_currencies
    ), '[]'::jsonb),
    'devices', coalesce((
      select jsonb_agg(jsonb_build_object('value', value, 'events', events, 'sessions', sessions) order by events desc)
      from devices
    ), '[]'::jsonb),
    'sources', coalesce((
      select jsonb_agg(jsonb_build_object(
        'value', value, 'events', events, 'sessions', sessions, 'hosts', to_jsonb(hosts)
      ) order by sessions desc, events desc)
      from sources
    ), '[]'::jsonb),
    'entry_pages', coalesce((
      select jsonb_agg(jsonb_build_object(
        'path', path, 'sessions', sessions, 'direct_sessions', direct_sessions
      ) order by sessions desc)
      from entry_pages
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
