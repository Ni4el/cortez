create table if not exists public.artwork_reservations (
  id uuid primary key default gen_random_uuid(),
  artwork_id uuid not null references public.artworks(id) on delete cascade,
  buyer_email text not null,
  status text not null default 'active' check (status in ('active', 'expired', 'cancelled', 'completed')),
  reserved_at timestamptz not null default now(),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create unique index if not exists artwork_reservations_one_active on public.artwork_reservations (artwork_id) where status = 'active';
create index if not exists artwork_reservations_expiry_idx on public.artwork_reservations (status, expires_at);

alter table public.artwork_reservations enable row level security;
grant select on public.artwork_reservations to authenticated;
create policy "Admins read artwork reservations" on public.artwork_reservations
  for select to authenticated using (public.is_admin());

create or replace function public.expire_artwork_reservations()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  restored_count integer;
begin
  with expired as (
    update public.artwork_reservations
    set status = 'expired'
    where status = 'active' and expires_at <= now()
    returning artwork_id
  )
  update public.artworks a
  set availability = 'available', updated_at = now()
  from expired e
  where a.id = e.artwork_id and a.availability = 'reserved';
  get diagnostics restored_count = row_count;
  return restored_count;
end $$;
revoke all on function public.expire_artwork_reservations() from public, anon, authenticated;

create or replace function public.reserve_artwork(p_slug text, p_email text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  artwork public.artworks%rowtype;
  reservation public.artwork_reservations%rowtype;
  clean_email text := lower(btrim(coalesce(p_email, '')));
begin
  if clean_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Invalid email address';
  end if;
  perform public.expire_artwork_reservations();
  select * into artwork from public.artworks where slug = p_slug for update;
  if not found then raise exception 'Artwork not found'; end if;
  if artwork.availability <> 'available' then raise exception 'Artwork is not available'; end if;
  if artwork.sale_mode <> 'direct' then raise exception 'Artwork is not available for direct purchase'; end if;
  insert into public.artwork_reservations (artwork_id, buyer_email, expires_at)
  values (artwork.id, clean_email, now() + interval '7 days')
  returning * into reservation;
  update public.artworks
  set availability = 'reserved', updated_at = now()
  where id = artwork.id;
  return jsonb_build_object(
    'reservation_id', reservation.id,
    'artwork_id', artwork.id,
    'title', artwork.title,
    'size', artwork.size,
    'buyer_email', reservation.buyer_email,
    'expires_at', reservation.expires_at
  );
end $$;
revoke all on function public.reserve_artwork(text, text) from public;
grant execute on function public.reserve_artwork(text, text) to anon, authenticated;
