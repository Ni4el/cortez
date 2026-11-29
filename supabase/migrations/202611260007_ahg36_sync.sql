-- Private integration data. Applying this migration does not schedule or run a sync.
create table public.artwork_external_sources (
  id uuid primary key default gen_random_uuid(),
  artwork_id uuid not null references public.artworks(id) on delete cascade,
  source text not null,
  external_product_id text,
  external_url text,
  last_seen_at timestamptz,
  last_synced_at timestamptz,
  sync_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (artwork_id, source),
  unique (source, external_product_id)
);
create index artwork_external_sources_source_idx on public.artwork_external_sources (source, sync_enabled);
create index artwork_external_sources_url_idx on public.artwork_external_sources (source, external_url);

create table public.artwork_external_source_state (
  id uuid primary key default gen_random_uuid(),
  external_source_id uuid not null unique references public.artwork_external_sources(id) on delete cascade,
  external_status text,
  external_price numeric(12,2) check (external_price >= 0),
  external_currency text,
  external_quantity integer check (external_quantity >= 0),
  last_observed_at timestamptz,
  updated_at timestamptz not null default now(),
  raw_data jsonb
);

create table public.ahg36_sync_runs (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running' check (status in ('running','success','partial','failed')),
  found_count integer not null default 0,
  updated_count integer not null default 0,
  sold_count integer not null default 0,
  missing_count integer not null default 0,
  price_changes integer not null default 0,
  quantity_changes integer not null default 0,
  error_message text,
  report_data jsonb not null default '{}'::jsonb
);
create unique index ahg36_one_running_sync on public.ahg36_sync_runs ((true)) where status = 'running';
create index ahg36_runs_started_idx on public.ahg36_sync_runs (started_at desc);

create table public.artwork_availability_history (
  id uuid primary key default gen_random_uuid(),
  artwork_id uuid not null references public.artworks(id) on delete cascade,
  sync_run_id uuid not null references public.ahg36_sync_runs(id) on delete restrict,
  change_type text not null check (change_type in ('status','price','quantity')),
  old_value jsonb,
  new_value jsonb,
  created_at timestamptz not null default now(),
  unique (sync_run_id, artwork_id, change_type)
);
create index artwork_availability_history_artwork_idx on public.artwork_availability_history (artwork_id, created_at desc);

do $$
declare t text;
begin
  foreach t in array array['artwork_external_sources','artwork_external_source_state','ahg36_sync_runs','artwork_availability_history'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_admin())', t || ' admin read', t);
  end loop;
end $$;
grant insert, update on public.artwork_external_sources to authenticated;
create policy "Admins manage external links" on public.artwork_external_sources
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Only the service role may start a run. The unique index rejects parallel runs.
create function public.ahg36_start_run() returns uuid
language plpgsql security definer set search_path = '' as $$
declare run_id uuid;
begin
  update public.ahg36_sync_runs set status = 'failed', finished_at = now(), error_message = 'Przekroczono czas synchronizacji'
  where status = 'running' and started_at < now() - interval '45 minutes';
  insert into public.ahg36_sync_runs default values returning id into run_id;
  return run_id;
end $$;
revoke all on function public.ahg36_start_run() from public, anon, authenticated;
grant execute on function public.ahg36_start_run() to service_role;

-- The whole batch commits or rolls back together; the caller only supplies missing
-- observations after both source pages were collected and checked.
create function public.ahg36_apply_observations(p_run_id uuid, p_observations jsonb, p_report jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  item jsonb;
  source_row public.artwork_external_sources%rowtype;
  old_state public.artwork_external_source_state%rowtype;
  old_status text;
  new_status text;
  new_price numeric;
  new_quantity integer;
  new_currency text;
  status_count integer := 0;
  price_count integer := 0;
  quantity_count integer := 0;
begin
  if jsonb_typeof(p_observations) <> 'array' then raise exception 'Invalid observations'; end if;
  perform 1 from public.ahg36_sync_runs where id = p_run_id and status = 'running' for update;
  if not found then raise exception 'Run is not active'; end if;
  for item in select value from jsonb_array_elements(p_observations) loop
    if item->>'source_id' is null then
      if item->>'status' = 'reserved' then raise exception 'Missing product requires an existing link'; end if;
      insert into public.artwork_external_sources (artwork_id, source, external_product_id, external_url)
      values ((item->>'artwork_id')::uuid, 'ahg36', item->>'product_id', item->>'url')
      on conflict do nothing;
      select * into strict source_row from public.artwork_external_sources
        where artwork_id = (item->>'artwork_id')::uuid and source = 'ahg36'
          and external_product_id = item->>'product_id' and sync_enabled for update;
    else
      select * into strict source_row from public.artwork_external_sources
        where id = (item->>'source_id')::uuid and source = 'ahg36' and sync_enabled for update;
      if (item ? 'artwork_id' and source_row.artwork_id is distinct from (item->>'artwork_id')::uuid)
        or (item ? 'expected_product_id' and source_row.external_product_id is distinct from item->>'expected_product_id')
        or (item ? 'expected_url' and source_row.external_url is distinct from item->>'expected_url') then
        raise exception 'External link changed during synchronization';
      end if;
      if item->>'product_id' is not null and source_row.external_product_id is not null
        and source_row.external_product_id <> item->>'product_id' then raise exception 'Product ID mismatch'; end if;
    end if;
    new_status := item->>'status';
    if new_status is null or new_status not in ('available', 'sold', 'reserved') then raise exception 'Invalid external status'; end if;
    new_price := (item->>'price')::numeric;
    new_quantity := (item->>'quantity')::integer;
    new_currency := item->>'currency';
    if new_status = 'reserved' and (new_price is not null or new_quantity is not null) then raise exception 'Missing product cannot provide price or quantity'; end if;
    if (new_price is not null and (new_price < 0 or new_currency is null))
      or (new_quantity is not null and new_quantity < 0) then raise exception 'Invalid external value'; end if;
    select availability::text into strict old_status from public.artworks where id = source_row.artwork_id for update;
    select * into old_state from public.artwork_external_source_state where external_source_id = source_row.id for update;
    if old_status is distinct from new_status then
      insert into public.artwork_availability_history (artwork_id, sync_run_id, change_type, old_value, new_value)
      values (source_row.artwork_id, p_run_id, 'status', to_jsonb(old_status), to_jsonb(new_status));
      update public.artworks set availability = new_status::public.enum_availability where id = source_row.artwork_id;
      status_count := status_count + 1;
    end if;
    if new_status = 'available' then
      update public.artworks set place = 'galeria36 Kraków'
      where id = source_row.artwork_id and place is distinct from 'galeria36 Kraków';
    end if;
    if new_price is not null and (old_state.external_price is distinct from new_price or old_state.external_currency is distinct from new_currency) then
      insert into public.artwork_availability_history (artwork_id, sync_run_id, change_type, old_value, new_value)
      values (source_row.artwork_id, p_run_id, 'price',
        jsonb_build_object('amount', old_state.external_price, 'currency', old_state.external_currency),
        jsonb_build_object('amount', new_price, 'currency', new_currency));
      price_count := price_count + 1;
    end if;
    if new_quantity is not null and old_state.external_quantity is distinct from new_quantity then
      insert into public.artwork_availability_history (artwork_id, sync_run_id, change_type, old_value, new_value)
      values (source_row.artwork_id, p_run_id, 'quantity', to_jsonb(old_state.external_quantity), to_jsonb(new_quantity));
      quantity_count := quantity_count + 1;
    end if;
    insert into public.artwork_external_source_state (external_source_id, external_status, external_price, external_currency, external_quantity, last_observed_at, raw_data)
    values (source_row.id, case when new_status = 'reserved' then 'missing' else new_status end,
      new_price, new_currency, new_quantity, case when new_status = 'reserved' then null else now() end, item->'raw_data')
    on conflict (external_source_id) do update set external_status = excluded.external_status,
      external_price = coalesce(excluded.external_price, public.artwork_external_source_state.external_price),
      external_currency = case when excluded.external_price is null then public.artwork_external_source_state.external_currency else excluded.external_currency end,
      external_quantity = coalesce(excluded.external_quantity, public.artwork_external_source_state.external_quantity),
      last_observed_at = coalesce(excluded.last_observed_at, public.artwork_external_source_state.last_observed_at),
      updated_at = now(), raw_data = coalesce(excluded.raw_data, public.artwork_external_source_state.raw_data);
    update public.artwork_external_sources set external_product_id = coalesce(external_product_id, item->>'product_id'),
      external_url = coalesce(item->>'url', external_url),
      last_seen_at = case when new_status = 'reserved' then last_seen_at else now() end, last_synced_at = now(), updated_at = now()
      where id = source_row.id;
  end loop;
  update public.ahg36_sync_runs set status = case when jsonb_array_length(coalesce(p_report->'review', '[]'::jsonb)) > 0 then 'partial' else 'success' end, finished_at = now(),
    found_count = coalesce((p_report->>'found_count')::integer, 0), updated_count = status_count,
    sold_count = (select count(*) from jsonb_array_elements(p_observations) x where x->>'status' = 'sold'),
    missing_count = coalesce((p_report->>'missing_count')::integer, 0),
    price_changes = price_count, quantity_changes = quantity_count,
    report_data = p_report || jsonb_build_object(
      'status_changes', status_count, 'price_changes', price_count, 'quantity_changes', quantity_count,
      'changes', coalesce((
        select jsonb_agg(jsonb_build_object(
          'artwork_id', h.artwork_id, 'title', a.title, 'type', h.change_type,
          'old_value', h.old_value, 'new_value', h.new_value,
          'admin_path', '/admin?artwork=' || h.artwork_id::text, 'external_url', s.external_url
        ) order by h.created_at, h.id)
        from public.artwork_availability_history h
        join public.artworks a on a.id = h.artwork_id
        left join public.artwork_external_sources s on s.artwork_id = h.artwork_id and s.source = 'ahg36'
        where h.sync_run_id = p_run_id
      ), '[]'::jsonb))
  where id = p_run_id;
end $$;
revoke all on function public.ahg36_apply_observations(uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.ahg36_apply_observations(uuid, jsonb, jsonb) to service_role;
