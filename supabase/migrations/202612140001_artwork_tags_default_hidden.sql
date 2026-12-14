-- Newly tagged artworks are hidden in public catalogues until an admin marks
-- them as visible in the catalogue panel.
alter table public.artwork_tags
  alter column is_visible set default false;
