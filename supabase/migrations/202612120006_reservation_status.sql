-- Admin-controlled order status.
-- active    -> Złożone (artwork reserved)
-- cancelled -> Anulowane (artwork available)
-- completed -> Sprzedane (artwork sold)
create or replace function public.update_artwork_reservation_status(
  p_reservation_id uuid,
  p_status text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  reservation public.artwork_reservations%rowtype;
  next_availability public.enum_availability;
begin
  if not public.is_admin() then
    raise exception 'forbidden';
  end if;

  if p_status not in ('active', 'cancelled', 'completed') then
    raise exception 'Invalid reservation status';
  end if;

  select * into reservation
  from public.artwork_reservations
  where id = p_reservation_id
  for update;

  if not found then
    raise exception 'Reservation not found';
  end if;

  if p_status = 'active' and exists (
    select 1
    from public.artwork_reservations r
    where r.artwork_id = reservation.artwork_id
      and r.id <> reservation.id
      and r.status = 'active'
  ) then
    raise exception 'Inna aktywna rezerwacja już istnieje dla tego dzieła.';
  end if;

  update public.artwork_reservations
  set status = p_status,
      expires_at = case
        when p_status = 'active' then greatest(expires_at, now() + interval '7 days')
        else expires_at
      end
  where id = p_reservation_id;

  next_availability := case p_status
    when 'active' then 'reserved'::public.enum_availability
    when 'cancelled' then 'available'::public.enum_availability
    when 'completed' then 'sold'::public.enum_availability
  end;

  update public.artworks
  set availability = next_availability,
      updated_at = now()
  where id = reservation.artwork_id;

  return jsonb_build_object(
    'reservation_id', p_reservation_id,
    'status', p_status,
    'artwork_id', reservation.artwork_id,
    'availability', next_availability
  );
end $$;

revoke all on function public.update_artwork_reservation_status(uuid, text) from public, anon;
grant execute on function public.update_artwork_reservation_status(uuid, text) to authenticated;
