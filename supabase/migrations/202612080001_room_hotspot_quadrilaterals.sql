-- Store each room hotspot as a four-corner polygon in normalized image coordinates.
create or replace function public.is_valid_room_hotspot_points(input_points jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  point_value jsonb;
  xs numeric[] := array[]::numeric[];
  ys numeric[] := array[]::numeric[];
  current_index integer;
  next_index integer;
  after_next_index integer;
  cross_value numeric;
  polygon_direction integer := 0;
begin
  if input_points is null
    or jsonb_typeof(input_points) is distinct from 'array'
    or jsonb_array_length(input_points) <> 4 then
    return false;
  end if;

  for current_index in 0..3 loop
    point_value := input_points -> current_index;
    if jsonb_typeof(point_value) is distinct from 'object'
      or jsonb_typeof(point_value -> 'x') is distinct from 'number'
      or jsonb_typeof(point_value -> 'y') is distinct from 'number' then
      return false;
    end if;

    xs := array_append(xs, (point_value ->> 'x')::numeric);
    ys := array_append(ys, (point_value ->> 'y')::numeric);

    if (point_value ->> 'x')::numeric < 0 or (point_value ->> 'x')::numeric > 100
      or (point_value ->> 'y')::numeric < 0 or (point_value ->> 'y')::numeric > 100 then
      return false;
    end if;
  end loop;

  -- Require a non-degenerate convex quadrilateral in the stored clockwise order.
  for current_index in 1..4 loop
    next_index := (current_index % 4) + 1;
    after_next_index := ((current_index + 1) % 4) + 1;
    cross_value :=
      (xs[next_index] - xs[current_index]) * (ys[after_next_index] - ys[next_index])
      - (ys[next_index] - ys[current_index]) * (xs[after_next_index] - xs[next_index]);

    if abs(cross_value) < 0.0001 then
      return false;
    end if;

    if polygon_direction = 0 then
      polygon_direction := case when cross_value > 0 then 1 else -1 end;
    elsif (cross_value > 0 and polygon_direction < 0)
      or (cross_value < 0 and polygon_direction > 0) then
      return false;
    end if;
  end loop;

  return true;
exception
  when others then
    return false;
end;
$$;

alter table public.room_hotspots add column points jsonb;

-- Existing x/y values represented the top-left corner of a rectangle.
-- Convert them to clockwise quadrilaterals before removing the old columns.
update public.room_hotspots
set points = jsonb_build_array(
  jsonb_build_object('x', x, 'y', y),
  jsonb_build_object('x', x + width, 'y', y),
  jsonb_build_object('x', x + width, 'y', y + height),
  jsonb_build_object('x', x, 'y', y + height)
)
where points is null;

alter table public.room_hotspots alter column points set not null;
alter table public.room_hotspots
  add constraint room_hotspots_points_valid check (public.is_valid_room_hotspot_points(points));

alter table public.room_hotspots drop column x;
alter table public.room_hotspots drop column y;
alter table public.room_hotspots drop column width;
alter table public.room_hotspots drop column height;
