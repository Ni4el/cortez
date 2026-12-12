-- Store the price snapshot and currency with each purchase-intent reservation.
alter table public.artwork_reservations
  add column if not exists price_amount numeric,
  add column if not exists currency_code text;

create index if not exists artwork_reservations_created_idx
  on public.artwork_reservations (created_at desc);

drop function if exists public.reserve_artwork(text, text, text);

create function public.reserve_artwork(
  p_slug text,
  p_email text,
  p_locale text default 'pl-PL',
  p_currency text default null
)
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
  clean_currency text := upper(btrim(coalesce(p_currency, '')));
  resolved_price numeric;
  resolved_currency text;
begin
  if clean_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Invalid email address';
  end if;
  perform public.expire_artwork_reservations();
  select * into artwork from public.artworks where slug = p_slug for update;
  if not found then raise exception 'Artwork not found'; end if;
  if artwork.availability <> 'available' then raise exception 'Artwork is not available'; end if;
  if artwork.sale_mode <> 'direct' then raise exception 'Artwork is not available for direct purchase'; end if;

  -- Snapshot the price in the currency selected by the buyer. If it is
  -- missing, prefer PLN and then any other configured price.
  select ap.amount, ap.currency_code
    into resolved_price, resolved_currency
    from public.artwork_prices ap
    where ap.artwork_id = artwork.id
      and ap.currency_code = clean_currency
    limit 1;

  if resolved_currency is null then
    select ap.amount, ap.currency_code
      into resolved_price, resolved_currency
      from public.artwork_prices ap
      where ap.artwork_id = artwork.id
      order by (ap.currency_code = 'PLN') desc, ap.currency_code
      limit 1;
  end if;

  insert into public.artwork_reservations (
    artwork_id, buyer_email, expires_at, locale, price_amount, currency_code
  )
  values (
    artwork.id, clean_email, now() + interval '7 days', clean_locale, resolved_price, resolved_currency
  )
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
    'locale', reservation.locale,
    'price_amount', reservation.price_amount,
    'currency_code', reservation.currency_code
  );
end $$;

revoke all on function public.reserve_artwork(text, text, text, text) from public, anon, authenticated;
grant execute on function public.reserve_artwork(text, text, text, text) to anon, authenticated;
