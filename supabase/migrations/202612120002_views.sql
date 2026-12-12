-- Gallery rooms and artwork views are both stored in public.rooms.
-- kind = 'room'  -> a gallery room (primary or subordinate)
-- kind = 'view'  -> a static artwork-on-the-wall view assigned to a room
alter table public.rooms
  add column if not exists kind text not null default 'room',
  add column if not exists artwork_id uuid references public.artworks(id) on delete set null;

alter table public.rooms drop constraint if exists rooms_kind_check;
alter table public.rooms
  add constraint rooms_kind_check check (kind in ('room', 'view'));

alter table public.rooms drop constraint if exists rooms_view_requires_parent;
alter table public.rooms
  add constraint rooms_view_requires_parent check (
    kind <> 'view' or (not is_primary and parent_room_id is not null)
  );

create index if not exists rooms_kind_parent_idx on public.rooms (kind, parent_room_id, sort_order);
create index if not exists rooms_artwork_idx on public.rooms (artwork_id) where artwork_id is not null;

create or replace function public.validate_room_parent()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.parent_room_id = new.id then
    raise exception 'Pomieszczenie nie może być własnym rodzicem.';
  end if;

  if new.kind = 'view' then
    if new.is_primary then
      raise exception 'Widok nie może być pomieszczeniem głównym.';
    end if;
    if new.parent_room_id is null or not exists (
      select 1 from public.rooms r where r.id = new.parent_room_id and r.kind = 'room'
    ) then
      raise exception 'Widok musi należeć do pomieszczenia.';
    end if;
    if exists (select 1 from public.rooms r where r.parent_room_id = new.id) then
      raise exception 'Widok nie może mieć pomieszczeń podrzędnych.';
    end if;
  elsif new.parent_room_id is not null and not exists (
    select 1 from public.rooms r where r.id = new.parent_room_id and r.is_primary
  ) then
    raise exception 'Pomieszczenie podrzędne musi należeć do pomieszczenia głównego.';
  end if;

  return new;
end;
$$;

drop trigger if exists rooms_validate_parent on public.rooms;
create trigger rooms_validate_parent before insert or update of parent_room_id, is_primary, kind on public.rooms
  for each row execute function public.validate_room_parent();

-- Preserve existing catalog assignments as the view's assigned artwork.
update public.rooms r
set artwork_id = (
  select ra.artwork_id
  from public.room_artworks ra
  where ra.room_id = r.id
  order by ra.sort_order, ra.created_at
  limit 1
)
where r.kind = 'room'
  and r.is_primary = false
  and r.parent_room_id is not null
  and r.artwork_id is null
  and exists (select 1 from public.room_artworks ra where ra.room_id = r.id);

-- The old catalog assignment is replaced by the view's assigned artwork.
drop trigger if exists room_artworks_validate_room on public.room_artworks;
drop function if exists public.validate_room_artwork_room();
drop table if exists public.room_artworks;
