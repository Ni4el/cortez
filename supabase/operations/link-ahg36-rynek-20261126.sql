-- The workbook lists "Rynek -- .jpg" without an ID. Its SHA-256 is
-- AA669ED3AC53BB63F5EE2D0E2F8B22B234DAB3E0BDC0FA006D1DA4E03794B3ED,
-- identical to the original image in AHG36 archive card 12425.
do $$
declare
  artwork constant uuid := '5b86500e-41f6-48d2-b3ac-28a3b0ee9e65';
  product constant text := '12425';
  product_url constant text := 'https://www.ahg36.com/modern-art-painting/rynek-by-artist-zbigniew-cortez-zajac/';
begin
  if not exists (
    select 1 from public.artworks a join public.media_assets m on m.id = a.image_id
    where a.id = artwork and a.title = 'Rynek' and m.storage_path like '%-Rynek -- .webp'
  ) or not exists (
    select 1 from public.ahg36_sync_runs r
    cross join lateral jsonb_array_elements(r.report_data->'review') item
    where r.id = 'f828dc0c-a8e4-4ca6-9627-ee32ca0ff2cd'
      and item->'product'->>'id' = product and item->'product'->>'url' = product_url
      and item->'product'->>'status' = 'sold'
  ) then raise exception 'Rynek evidence has changed; review before importing'; end if;
  if exists (
    select 1 from public.artwork_external_sources s
    where s.source = 'ahg36' and (s.artwork_id = artwork or s.external_product_id = product)
      and (s.artwork_id <> artwork or s.external_product_id is distinct from product)
  ) then raise exception 'An existing AHG36 link conflicts with Rynek'; end if;
  insert into public.artwork_external_sources (artwork_id, source, external_product_id, external_url)
  values (artwork, 'ahg36', product, product_url)
  on conflict do nothing;
end $$;
