-- Reservation reminders and the buyer locale needed to write them.
alter table public.artwork_reservations
  add column if not exists reminder_sent_at timestamptz,
  add column if not exists locale text not null default 'pl-PL';

create index if not exists artwork_reservations_reminder_idx
  on public.artwork_reservations (expires_at)
  where status = 'active' and reminder_sent_at is null;

drop function if exists public.reserve_artwork(text, text);
create function public.reserve_artwork(p_slug text, p_email text, p_locale text default 'pl-PL')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  artwork public.artworks%rowtype;
  reservation public.artwork_reservations%rowtype;
  clean_email text := lower(btrim(coalesce(p_email, '')));
  clean_locale text := case lower(left(coalesce(p_locale, 'pl'), 2))
    when 'en' then 'en-GB'
    when 'de' then 'de-DE'
    when 'fr' then 'fr-FR'
    else 'pl-PL'
  end;
begin
  if clean_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Invalid email address';
  end if;
  perform public.expire_artwork_reservations();
  select * into artwork from public.artworks where slug = p_slug for update;
  if not found then raise exception 'Artwork not found'; end if;
  if artwork.availability <> 'available' then raise exception 'Artwork is not available'; end if;
  if artwork.sale_mode <> 'direct' then raise exception 'Artwork is not available for direct purchase'; end if;
  insert into public.artwork_reservations (artwork_id, buyer_email, expires_at, locale)
  values (artwork.id, clean_email, now() + interval '7 days', clean_locale)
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
    'expires_at', reservation.expires_at,
    'locale', reservation.locale
  );
end $$;
revoke all on function public.reserve_artwork(text, text, text) from public, anon, authenticated;
grant execute on function public.reserve_artwork(text, text, text) to anon, authenticated;
