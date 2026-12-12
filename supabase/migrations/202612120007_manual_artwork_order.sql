-- Create an order manually from the admin panel and reserve the selected artwork.
create or replace function public.create_manual_artwork_reservation(
  p_artwork_id uuid,
  p_email text,
  p_price_amount numeric default null,
  p_currency_code text default null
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
  resolved_price numeric := p_price_amount;
  resolved_currency text := nullif(upper(btrim(coalesce(p_currency_code, ''))), '');
begin
  if not public.is_admin() then
    raise exception 'forbidden';
  end if;

  if clean_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Invalid email address';
  end if;

  if resolved_price is not null and resolved_price < 0 then
    raise exception 'Invalid price';
  end if;

  perform public.expire_artwork_reservations();

  select * into artwork
  from public.artworks
  where id = p_artwork_id
  for update;

  if not found then
    raise exception 'Artwork not found';
  end if;

  if artwork.availability <> 'available' then
    raise exception 'Artwork is not available';
  end if;

  if exists (
    select 1
    from public.artwork_reservations r
    where r.artwork_id = artwork.id
      and r.status = 'active'
  ) then
    raise exception 'Artwork already has an active reservation';
  end if;

  if resolved_currency is null then
    resolved_currency := 'PLN';
  end if;

  if resolved_price is null then
    select ap.amount
      into resolved_price
      from public.artwork_prices ap
      where ap.artwork_id = artwork.id
        and ap.currency_code = resolved_currency
      limit 1;
  end if;

  if resolved_price is null then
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
    artwork.id, clean_email, now() + interval '7 days', 'pl-PL', resolved_price, resolved_currency
  )
  returning * into reservation;

  update public.artworks
  set availability = 'reserved',
      updated_at = now()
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

revoke all on function public.create_manual_artwork_reservation(uuid, text, numeric, text) from public, anon;
grant execute on function public.create_manual_artwork_reservation(uuid, text, numeric, text) to authenticated;
