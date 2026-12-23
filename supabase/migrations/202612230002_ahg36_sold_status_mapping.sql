-- AHG36: when an artwork changes from available to sold on AHG36, set it to
-- reserved on cortez-malarz. Artworks already marked sold stay sold while
-- AHG36 still reports them as sold; missing products keep mapping to reserved.
create or replace function public.ahg36_apply_observations(p_run_id uuid, p_observations jsonb, p_report jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  item jsonb;
  source_row public.artwork_external_sources%rowtype;
  old_state public.artwork_external_source_state%rowtype;
  old_status text;
  new_status text;
  target_status text;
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
    target_status := case
      when new_status = 'available' then 'available'
      when new_status = 'sold' and old_status = 'sold' then 'sold'
      else 'reserved'
    end;
    if old_status is distinct from target_status then
      insert into public.artwork_availability_history (artwork_id, sync_run_id, change_type, old_value, new_value)
      values (source_row.artwork_id, p_run_id, 'status', to_jsonb(old_status), to_jsonb(target_status));
      update public.artworks set availability = target_status::public.enum_availability where id = source_row.artwork_id;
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
