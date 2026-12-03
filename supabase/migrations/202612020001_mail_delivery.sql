-- Mail delivery support: rate limiting for public contact forms and idempotency
-- flags for purchase confirmation messages.
create table if not exists public.mail_rate_limits (
  key text primary key,
  window_start timestamptz not null default now(),
  count integer not null default 0 check (count >= 0)
);
alter table public.mail_rate_limits enable row level security;

create or replace function public.consume_mail_rate_limit(p_key text, p_limit integer, p_window_seconds integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  allowed boolean;
begin
  if p_key is null or length(p_key) = 0 or p_limit < 1 or p_window_seconds < 1 then
    return false;
  end if;
  insert into public.mail_rate_limits (key, window_start, count)
  values (p_key, now(), 1)
  on conflict (key) do update set
    count = case
      when public.mail_rate_limits.window_start <= now() - make_interval(secs => p_window_seconds) then 1
      else public.mail_rate_limits.count + 1
    end,
    window_start = case
      when public.mail_rate_limits.window_start <= now() - make_interval(secs => p_window_seconds) then now()
      else public.mail_rate_limits.window_start
    end
  returning count <= p_limit into allowed;
  return allowed;
end $$;
revoke all on function public.consume_mail_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_mail_rate_limit(text, integer, integer) to service_role;

alter table public.artwork_reservations
  add column if not exists buyer_confirmation_sent_at timestamptz,
  add column if not exists gallery_notification_sent_at timestamptz;
