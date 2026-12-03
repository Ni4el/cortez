\set ON_ERROR_STOP on
begin;
create role anon;
create role authenticated;
create role service_role;
create table public.artwork_reservations (id uuid primary key default gen_random_uuid());
\ir ../../supabase/migrations/202612020001_mail_delivery.sql
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='artwork_reservations' and column_name='buyer_confirmation_sent_at') then
    raise exception 'missing buyer_confirmation_sent_at';
  end if;
  if not public.consume_mail_rate_limit('test', 2, 60) then raise exception 'first call rejected'; end if;
  if not public.consume_mail_rate_limit('test', 2, 60) then raise exception 'second call rejected'; end if;
  if public.consume_mail_rate_limit('test', 2, 60) then raise exception 'limit not enforced'; end if;
  if not public.consume_mail_rate_limit('other', 1, 60) then raise exception 'independent key rejected'; end if;
  if has_function_privilege('authenticated', 'public.consume_mail_rate_limit(text,integer,integer)', 'execute') then
    raise exception 'authenticated can call rate limit';
  end if;
end $$;
rollback;
