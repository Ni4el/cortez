-- Keep artworks.updated_at in sync when related content changes so the sitemap
-- lastmod and cached artwork pages reflect price, description, photo and taxonomies updates.
create or replace function public.touch_artwork_updated_at()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_artwork_id uuid;
begin
  if tg_op = 'DELETE' then
    target_artwork_id := old.artwork_id;
  else
    target_artwork_id := new.artwork_id;
  end if;

  if target_artwork_id is not null then
    update public.artworks
    set updated_at = now()
    where id = target_artwork_id;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end $$;

drop trigger if exists artwork_prices_touch_artwork on public.artwork_prices;
create trigger artwork_prices_touch_artwork
  after insert or update or delete on public.artwork_prices
  for each row execute function public.touch_artwork_updated_at();

drop trigger if exists artwork_translations_touch_artwork on public.artwork_translations;
create trigger artwork_translations_touch_artwork
  after insert or update or delete on public.artwork_translations
  for each row execute function public.touch_artwork_updated_at();

drop trigger if exists artwork_tags_touch_artwork on public.artwork_tags;
create trigger artwork_tags_touch_artwork
  after insert or update or delete on public.artwork_tags
  for each row execute function public.touch_artwork_updated_at();

drop trigger if exists media_assets_touch_artwork on public.media_assets;
create trigger media_assets_touch_artwork
  after insert or update or delete on public.media_assets
  for each row execute function public.touch_artwork_updated_at();
