\set ON_ERROR_STOP on
begin;
create role anon;
create role authenticated;
create role service_role;
create function public.is_admin() returns boolean language sql stable as $$ select false $$;
create type public.enum_availability as enum ('available','reserved','sold','gifted','not_for_sale');
create table public.artworks (id uuid primary key, title text, availability public.enum_availability not null, place text);
insert into public.artworks values
 ('00000000-0000-0000-0000-000000000001','Test','available',null),
 ('00000000-0000-0000-0000-000000000002','Missing','available',null),
 ('00000000-0000-0000-0000-000000000003','New','reserved',null);
\ir ../../supabase/migrations/202611260007_ahg36_sync.sql
\ir ../../supabase/migrations/202611280001_ahg36_ignore_and_automation.sql
\ir ../../supabase/migrations/202612230002_ahg36_sold_status_mapping.sql
if (select automation_enabled from public.ahg36_sync_settings where id = true) then
  raise exception 'Automation must be disabled by default';
end if;
insert into public.ahg36_ignored_products (external_product_id, external_url, product_title, reason)
values ('999', 'https://www.ahg36.com/modern-art-painting/test-999/', 'Ignored', 'Brak bezpiecznego dopasowania');
if (select count(*) from public.ahg36_ignored_products where external_product_id = '999') <> 1 then
  raise exception 'Ignored product was not stored';
end if;
update public.ahg36_sync_settings set automation_enabled = true, run_at = '06:00' where id = true;
if not (select automation_enabled from public.ahg36_sync_settings where id = true) then
  raise exception 'Automation setting was not updated';
end if;
insert into public.artwork_external_sources (id,artwork_id,source,external_product_id,external_url) values
 ('00000000-0000-0000-0000-000000000011','00000000-0000-0000-0000-000000000001','ahg36','100','https://www.ahg36.com/modern-art-painting/test/'),
 ('00000000-0000-0000-0000-000000000012','00000000-0000-0000-0000-000000000002','ahg36','101','https://www.ahg36.com/modern-art-painting/missing/');
update public.artwork_external_sources set last_seen_at = '2020-01-01T00:00:00Z' where id = '00000000-0000-0000-0000-000000000012';
insert into public.artwork_external_source_state (external_source_id, external_price, external_currency, external_quantity, last_observed_at, raw_data)
values ('00000000-0000-0000-0000-000000000012', 42, 'PLN', 2, '2020-01-01T00:00:00Z', '"original"'::jsonb);
do $$
declare
  first_run uuid;
  second_run uuid;
  obs jsonb := '[{"source_id":"00000000-0000-0000-0000-000000000011","product_id":"100","url":"https://www.ahg36.com/modern-art-painting/test/","status":"sold","price":112,"currency":"PLN","quantity":2,"raw_data":"card"}]'::jsonb;
begin
  if has_function_privilege('authenticated', 'public.ahg36_start_run()', 'execute') then raise exception 'Unauthorized run access'; end if;
  first_run := public.ahg36_start_run();
  begin
    perform public.ahg36_start_run();
    raise exception 'Concurrent run was accepted';
  exception when unique_violation then null;
  end;
  perform public.ahg36_apply_observations(first_run, obs, '{"found_count":1,"missing_count":1}');
  if (select availability from public.artworks where title='Test') <> 'reserved'
    or (select new_value from public.artwork_availability_history where artwork_id='00000000-0000-0000-0000-000000000001' and change_type='status') <> '"reserved"'::jsonb
    or (select availability from public.artworks where title='Missing') <> 'available'
    or (select count(*) from public.artwork_availability_history) <> 3 then
    raise exception 'Sold, missing or initial changes incorrect';
  end if;
  second_run := public.ahg36_start_run();
  perform public.ahg36_apply_observations(second_run,
    '[{"source_id":"00000000-0000-0000-0000-000000000012","status":"reserved"}]'::jsonb,
    '{"found_count":1,"missing_count":1,"review":[]}');
  if (select availability from public.artworks where title='Missing') <> 'reserved'
    or (select status from public.ahg36_sync_runs where id=second_run) <> 'success'
    or (select external_price from public.artwork_external_source_state where external_source_id='00000000-0000-0000-0000-000000000012') <> 42
    or (select external_quantity from public.artwork_external_source_state where external_source_id='00000000-0000-0000-0000-000000000012') <> 2
    or (select last_seen_at from public.artwork_external_sources where id='00000000-0000-0000-0000-000000000012') <> '2020-01-01T00:00:00Z'::timestamptz
    or (select raw_data from public.artwork_external_source_state where external_source_id='00000000-0000-0000-0000-000000000012') <> '"original"'::jsonb then
    raise exception 'Missing product did not preserve last known data';
  end if;
  second_run := public.ahg36_start_run();
  perform public.ahg36_apply_observations(second_run, obs, '{"found_count":1,"missing_count":1}');
  if (select count(*) from public.artwork_availability_history) <> 4 then raise exception 'Duplicate history'; end if;
  second_run := public.ahg36_start_run();
  obs := '[{"source_id":"00000000-0000-0000-0000-000000000011","product_id":"100","url":"https://www.ahg36.com/modern-art-painting/test/","status":"available","price":120,"currency":"PLN","quantity":null}]'::jsonb;
  perform public.ahg36_apply_observations(second_run, obs, '{"found_count":1,"missing_count":1}');
  if (select external_quantity from public.artwork_external_source_state where external_source_id='00000000-0000-0000-0000-000000000011') <> 2
    or (select place from public.artworks where title='Test') <> 'galeria36 Kraków'
    or (select count(*) from public.artwork_availability_history) <> 6 then
    raise exception 'State preservation or history incorrect';
  end if;
  second_run := public.ahg36_start_run();
  obs := '[{"source_id":"00000000-0000-0000-0000-000000000011","product_id":"100","url":"https://www.ahg36.com/modern-art-painting/test/","status":"available","price":null,"currency":null,"quantity":3}]'::jsonb;
  perform public.ahg36_apply_observations(second_run, obs, '{"found_count":1}');
  if (select external_price from public.artwork_external_source_state where external_source_id='00000000-0000-0000-0000-000000000011') <> 120
    or (select external_quantity from public.artwork_external_source_state where external_source_id='00000000-0000-0000-0000-000000000011') <> 3
    or (select count(*) from public.artwork_availability_history) <> 7 then
    raise exception 'Quantity change or price preservation incorrect';
  end if;
  second_run := public.ahg36_start_run();
  obs := '[{"source_id":null,"artwork_id":"00000000-0000-0000-0000-000000000003","product_id":"102","url":"https://www.ahg36.com/modern-art-painting/new/","status":"available","price":10,"currency":"PLN","quantity":null}]'::jsonb;
  perform public.ahg36_apply_observations(second_run, obs, '{"found_count":1}');
  if not exists (select 1 from public.artwork_external_sources where artwork_id='00000000-0000-0000-0000-000000000003' and external_product_id='102')
    or (select availability from public.artworks where title='New') <> 'available' then
    raise exception 'New link was not applied';
  end if;
  second_run := public.ahg36_start_run();
  begin
    perform public.ahg36_apply_observations(second_run,
      '[{"source_id":"00000000-0000-0000-0000-000000000011","product_id":"100","url":"https://www.ahg36.com/modern-art-painting/test/","status":"sold"},{"source_id":"00000000-0000-0000-0000-000000000099","status":"sold"}]'::jsonb, '{}');
    raise exception 'Invalid batch was accepted';
  exception when no_data_found then null;
  end;
  if (select availability from public.artworks where title='Test') <> 'available' then raise exception 'Batch was not atomic'; end if;
  begin
    perform public.ahg36_apply_observations(second_run,
      '[{"source_id":"00000000-0000-0000-0000-000000000011","artwork_id":"00000000-0000-0000-0000-000000000001","expected_product_id":"changed","expected_url":"https://www.ahg36.com/modern-art-painting/test/","status":"reserved"}]'::jsonb, '{}');
    raise exception 'Changed link was accepted';
  exception when raise_exception then
    if sqlerrm = 'Changed link was accepted' then raise; end if;
  end;
  if (select availability from public.artworks where title='Test') <> 'available' then raise exception 'Changed link modified artwork'; end if;
end $$;
rollback;
