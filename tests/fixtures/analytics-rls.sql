\set ON_ERROR_STOP on
begin;
create role anon;
create role authenticated;
create role service_role;
create function public.is_admin() returns boolean language sql stable as $$ select false $$;

\ir ../../supabase/migrations/202612120008_analytics.sql
\ir ../../supabase/migrations/202612120009_analytics_reports.sql
\ir ../../supabase/migrations/202612120010_analytics_consent.sql

do $$
begin
  if has_table_privilege('anon', 'public.analytics_events', 'select') then
    raise exception 'anon must not read analytics_events';
  end if;
  if has_table_privilege('anon', 'public.analytics_events', 'insert') then
    raise exception 'anon must not insert analytics_events';
  end if;
  if has_table_privilege('authenticated', 'public.analytics_events', 'insert') then
    raise exception 'authenticated must not insert analytics_events';
  end if;
  if has_table_privilege('authenticated', 'public.analytics_consent_log', 'insert') then
    raise exception 'authenticated must not insert consent log';
  end if;
  if has_function_privilege('anon', 'public.analytics_summary(timestamptz,timestamptz,text,text,text,text)', 'execute') then
    raise exception 'anon must not execute analytics_summary';
  end if;
  if not has_function_privilege('authenticated', 'public.analytics_summary(timestamptz,timestamptz,text,text,text,text)', 'execute') then
    raise exception 'authenticated should be able to call analytics_summary';
  end if;
end $$;

set local role authenticated;
do $$
declare
  visible integer;
begin
  select count(*) into visible from public.analytics_events;
  if visible <> 0 then
    raise exception 'non-admin saw analytics events through RLS';
  end if;
  begin
    perform public.analytics_summary(now() - interval '1 day', now());
    raise exception 'analytics_summary allowed a non-admin';
  exception
    when others then
      if sqlerrm not like '%forbidden%' then raise; end if;
  end;
end $$;
reset role;

rollback;
