-- One-time import from the user's verified workbook and main image filenames.
-- Workbook SHA-256: 00516E76B8380682FB7DE10BD5DC7A000FA2917C5547AB98AA22E80E1CE3F878
-- The IDs below were checked against the workbook and exact stored image filenames.
-- Nine older filenames use URL suffixes rather than AHG36 product IDs.
do $$
declare
  run_id constant uuid := 'f828dc0c-a8e4-4ca6-9627-ee32ca0ff2cd';
  approved constant text[] := string_to_array(
    '4,68,293,294,295,297,298,369,1147,4056,4077,4109,6487,11475,11821,11823,11826,11856,11858,11861,11863,11866,11868,11870,11872,11874,11876,11878,11880,11882,11886,11890,11906,11909,11911,11913,11915,11917,11919,11922,11943,11945,11948,11950,12047,12053,12105,12107,12110,12116,12119,12351,12353,12357,12360,12363,12382,12385,12389,12392,12394,12396,12398,12400,12402,12405,12408,12411,12414,12416,12419,12422,12428,12431,12434,12436,28807,28811,28815,28819,28974,46966,48461,54605,59618,61830,62120,62124,62128,62130,62134,62136,62180,62182,63154,63156,63158,81599,81605,87333,87341,87347,87353,87359,87363,87852,87930,87999,96519,96539,96589,96599,98354,98356,98362,98482,100070,100315,100333,100335,106260,107089,107095,107132,128700,128702,128704,128708,190850,223252,251974,264687,264691,264695,264700,264704,264710,264712,264722,264930,264938,265005,265067,265076,265084,265092,265101,265107,265117,265127,265135,265149,265159,265165,265171,265179,265185,265231,265286,265292,269929,270074,270076,270684,270915,270927,270932,270934,270938,270946,270948,270954,270958,279696,281983,281985,281987,281991,291104,291106,291108,291110,291114,303074,303078,303084,303086,303088,303096,303098,303100,303102,303104,308906', ',');
begin
  create temporary table ahg36_workbook_links on commit drop as
  with images as (
    select a.id as artwork_id, substring(m.storage_path from ' -- ([0-9]+)[.]webp$') as file_id
    from public.artworks a join public.media_assets m on m.id = a.image_id
  ), mapped as (
    select artwork_id, file_id,
      case file_id when '4' then '265226' when '68' then '101655'
        when '293' then '30458' when '294' then '30460' when '295' then '30462'
        when '297' then '30466' when '298' then '30468' when '369' then '30612'
        when '1147' then '42083' else file_id end as product_id
    from images where file_id = any(approved)
  ), observed as (
    select item->'product'->>'id' as product_id, item->'product'->>'url' as url
    from public.ahg36_sync_runs r
    cross join lateral jsonb_array_elements(r.report_data->'review') item
    where r.id = run_id
  )
  select m.artwork_id, m.file_id, m.product_id, o.url
  from mapped m left join observed o on o.product_id = m.product_id;

  if (select count(*) from ahg36_workbook_links) <> 194
    or (select count(distinct artwork_id) from ahg36_workbook_links) <> 194
    or (select count(distinct product_id) from ahg36_workbook_links) <> 194
    or (select count(*) from ahg36_workbook_links where url is not null) <> 193
    or exists (select 1 from ahg36_workbook_links where url is null and product_id <> '303088')
    or exists (select 1 from ahg36_workbook_links where file_id in ('293','294','295','297','298','369','1147')
      and url is distinct from 'https://www.ahg36.com/modern-art-painting/product-' || file_id || '/')
    or exists (select 1 from ahg36_workbook_links where file_id = '68'
      and url is distinct from 'https://www.ahg36.com/modern-art-painting/painting-68/')
    or exists (select 1 from ahg36_workbook_links where file_id = '4'
      and url is distinct from 'https://www.ahg36.com/modern-art-painting/portret-3-4/') then
    raise exception 'Workbook, image or report evidence changed; review before importing';
  end if;
  if exists (
    select 1 from ahg36_workbook_links m join public.artwork_external_sources s
      on s.source = 'ahg36' and (s.artwork_id = m.artwork_id or s.external_product_id = m.product_id)
    where s.artwork_id <> m.artwork_id or s.external_product_id is distinct from m.product_id
  ) then raise exception 'An existing AHG36 link conflicts with the workbook'; end if;

  insert into public.artwork_external_sources (artwork_id, source, external_product_id, external_url)
  select artwork_id, 'ahg36', product_id, url from ahg36_workbook_links
  on conflict do nothing;
end $$;
