-- Allow multiple gallery images per exhibition. The first image (sort_order) remains the cover.
drop index if exists public.media_assets_exhibition_role_idx;
create index if not exists media_assets_exhibition_sort_idx
  on public.media_assets (exhibition_id, sort_order)
  where exhibition_id is not null;
