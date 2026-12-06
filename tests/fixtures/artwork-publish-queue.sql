\set ON_ERROR_STOP on
begin;
create role anon;
create role authenticated;
create function public.is_admin() returns boolean language sql stable as $$ select true $$;
create function public.set_updated_at() returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
create table public.artworks (
  id uuid primary key,
  publication_status text not null,
  availability text not null default 'available',
  updated_at timestamptz not null default now()
);
insert into public.artworks (id, publication_status, availability) values
  ('00000000-0000-0000-0000-000000000001', 'draft', 'available'),
  ('00000000-0000-0000-0000-000000000002', 'draft', 'sold'),
  ('00000000-0000-0000-0000-000000000003', 'draft', 'not_for_sale'),
  ('00000000-0000-0000-0000-000000000004', 'published', 'available');
\ir ../../supabase/migrations/202612030001_artwork_publish_queue.sql
do $$
declare
  published integer;
  first_run timestamptz;
begin
  begin
    insert into public.artwork_publish_queue (artwork_id) values ('00000000-0000-0000-0000-000000000004');
    raise exception 'published artwork was queued';
  exception when raise_exception then
    if sqlerrm = 'published artwork was queued' then raise; end if;
  end;

  insert into public.artwork_publish_queue (artwork_id, position) values
    ('00000000-0000-0000-0000-000000000001', 0),
    ('00000000-0000-0000-0000-000000000002', 1),
    ('00000000-0000-0000-0000-000000000003', 2);
  select next_run_at into first_run from public.artwork_publish_settings where id;
  if first_run is null or first_run <= now() then raise exception 'first run was not scheduled in the future'; end if;
  if public.run_artwork_publish_queue() <> 0 then raise exception 'run executed before interval'; end if;

  update public.artwork_publish_settings set next_run_at = now() - interval '1 minute', max_batch = 1 where id;
  published := public.run_artwork_publish_queue();
  if published <> 1 then raise exception 'expected one publication, got %', published; end if;
  if (select count(*) from public.artwork_publish_queue) <> 2 then raise exception 'queue count after first run incorrect'; end if;
  if (select availability from public.artworks where id = '00000000-0000-0000-0000-000000000001') <> 'available' then raise exception 'availability changed'; end if;
  if (select count(*) from public.artworks where publication_status = 'published') <> 2 then raise exception 'publication status not changed'; end if;

  update public.artwork_publish_settings set next_run_at = now() - interval '1 minute', max_batch = 4 where id;
  published := public.run_artwork_publish_queue();
  if published <> 2 then raise exception 'expected remaining two publications, got %', published; end if;
  if exists (select 1 from public.artwork_publish_queue) then raise exception 'queue should be empty'; end if;
  if (select next_run_at from public.artwork_publish_settings where id) is not null then raise exception 'next run should be null'; end if;
end $$;
rollback;
