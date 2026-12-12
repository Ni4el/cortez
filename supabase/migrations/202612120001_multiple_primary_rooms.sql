-- Allow more than one primary gallery room.
-- Each primary room can still have child rooms (parent_room_id) and
-- artwork wall views / hotspots. The parent validation trigger remains
-- in place, so child rooms must still point to a primary room.
drop index if exists public.rooms_one_primary_idx;
