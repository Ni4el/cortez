-- Automated draft-to-published queue for artworks.
create table if not exists public.artwork_publish_settings (
  id boolean primary key default true check (id),
  interval_days integer not null default 14 check (interval_days between 1 and 365),
  max_batch integer not null default 1 check (max_batch between 1 and 100),
  next_run_at timestamptz,
  updated_at timestamptz not null default now()
);
insert into public.artwork_publish_settings (id) values (true) on conflict (id) do nothing;
create trigger artwork_publish_settings_set_updated_at before update on public.artwork_publish_settings
  for each row execute function public.set_updated_at();

create table if not exists public.artwork_publish_queue (
  artwork_id uuid primary key references public.artworks(id) on delete cascade,
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists artwork_publish_queue_position_idx
  on public.artwork_publish_queue (position, created_at);

alter table public.artwork_publish_settings enable row level security;
alter table public.artwork_publish_queue enable row level security;
grant select, insert, update, delete on public.artwork_publish_settings to authenticated;
grant select, insert, update, delete on public.artwork_publish_queue to authenticated;
create policy "Admins manage publish settings" on public.artwork_publish_settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Admins manage publish queue" on public.artwork_publish_queue
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create or replace function public.validate_publish_queue_draft()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.artworks
    where id = new.artwork_id and publication_status = 'draft'
  ) then
    raise exception 'Do kolejki można dodawać tylko dzieła w statusie draft.';
  end if;
  return new;
end $$;
create trigger artwork_publish_queue_validate_draft
  before insert or update of artwork_id on public.artwork_publish_queue
  for each row execute function public.validate_publish_queue_draft();

create or replace function public.start_publish_queue_schedule()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.artwork_publish_settings
  set next_run_at = now() + make_interval(days => interval_days)
  where id and next_run_at is null;
  return new;
end $$;
create trigger artwork_publish_queue_start_schedule
  after insert on public.artwork_publish_queue
  for each row execute function public.start_publish_queue_schedule();

create or replace function public.reset_publish_queue_interval()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.interval_days is distinct from old.interval_days
    and exists (select 1 from public.artwork_publish_queue) then
    new.next_run_at := now() + make_interval(days => new.interval_days);
  end if;
  return new;
end $$;
create trigger artwork_publish_settings_reset_interval
  before update of interval_days on public.artwork_publish_settings
  for each row execute function public.reset_publish_queue_interval();

create or replace function public.run_artwork_publish_queue()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  settings public.artwork_publish_settings%rowtype;
  artwork_ids uuid[];
  batch integer;
  published integer := 0;
begin
  select * into settings from public.artwork_publish_settings where id for update;
  if not found then return 0; end if;

  if settings.next_run_at is null then
    if exists (select 1 from public.artwork_publish_queue) then
      update public.artwork_publish_settings
      set next_run_at = now() + make_interval(days => interval_days)
      where id;
    end if;
    return 0;
  end if;
  if settings.next_run_at > now() then return 0; end if;

  delete from public.artwork_publish_queue q
  using public.artworks a
  where q.artwork_id = a.id and a.publication_status <> 'draft';

  batch := 1 + floor(random() * settings.max_batch)::integer;
  select array_agg(picked.artwork_id) into artwork_ids
  from (
    select q.artwork_id
    from public.artwork_publish_queue q
    join public.artworks a on a.id = q.artwork_id
    where a.publication_status = 'draft'
    order by q.position, q.created_at
    limit batch
    for update of q skip locked
  ) picked;

  if artwork_ids is null or cardinality(artwork_ids) = 0 then
    update public.artwork_publish_settings set next_run_at = null where id;
    return 0;
  end if;

  update public.artworks
  set publication_status = 'published', updated_at = now()
  where id = any(artwork_ids) and publication_status = 'draft';
  get diagnostics published = row_count;

  delete from public.artwork_publish_queue where artwork_id = any(artwork_ids);

  update public.artwork_publish_settings
  set next_run_at = case
    when exists (select 1 from public.artwork_publish_queue)
      then now() + make_interval(days => interval_days)
    else null
  end
  where id;

  return published;
end $$;
revoke all on function public.run_artwork_publish_queue() from public, anon, authenticated;
