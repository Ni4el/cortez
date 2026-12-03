\set ON_ERROR_STOP on
begin;
create role anon;
create role authenticated;
create type public.enum_availability as enum ('available','reserved','sold','gifted','not_for_sale');
create table public.artworks (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title text,
  size text,
  availability public.enum_availability not null default 'available',
  sale_mode text not null default 'direct',
  updated_at timestamptz not null default now()
);
create table public.artwork_reservations (
  id uuid primary key default gen_random_uuid(),
  artwork_id uuid not null references public.artworks(id) on delete cascade,
  buyer_email text not null,
  status text not null default 'active',
  reserved_at timestamptz not null default now(),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create function public.expire_artwork_reservations() returns integer language sql as $$ select 0 $$;
\ir ../../supabase/migrations/202612020002_reservation_reminders.sql
insert into public.artworks (slug, title, size) values ('magpie', 'Magpie', '50 x 40 cm');
do $$
declare result jsonb;
begin
  result := public.reserve_artwork('magpie', 'jan@example.com', 'en-GB');
  if result->>'locale' <> 'en-GB' then raise exception 'locale not stored'; end if;
  if (select locale from public.artwork_reservations where id = (result->>'reservation_id')::uuid) <> 'en-GB' then
    raise exception 'reservation locale incorrect';
  end if;
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='artwork_reservations' and column_name='reminder_sent_at') then
    raise exception 'reminder column missing';
  end if;
  if not exists (select 1 from pg_indexes where schemaname='public' and indexname='artwork_reservations_reminder_idx') then
    raise exception 'reminder index missing';
  end if;
end $$;
rollback;
