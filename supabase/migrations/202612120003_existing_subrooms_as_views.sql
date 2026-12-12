-- Existing subordinate rooms were used as artwork views, not as rooms.
-- Convert them to kind = 'view' so they no longer appear as subordinate rooms.
update public.rooms r
set kind = 'view'
where r.is_primary = false
  and r.parent_room_id is not null
  and r.kind = 'room'
  and exists (
    select 1 from public.rooms parent
    where parent.id = r.parent_room_id and parent.kind = 'room'
  )
  and not exists (
    select 1 from public.rooms child
    where child.parent_room_id = r.id
  );
