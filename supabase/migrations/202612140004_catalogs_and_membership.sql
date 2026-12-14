-- Catalogues can be based on an existing tag or managed manually without creating tags.
create table if not exists public.catalogs (
  id uuid primary key default gen_random_uuid(),
  tag_id uuid unique references public.tags(id) on delete set null,
  label text,
  label_translations jsonb not null default '{}'::jsonb,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.catalog_artworks (
  catalog_id uuid not null references public.catalogs(id) on delete cascade,
  artwork_id uuid not null references public.artworks(id) on delete cascade,
  is_visible boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (catalog_id, artwork_id)
);

-- Preserve existing tag-based catalogues.
insert into public.catalogs (tag_id, label, label_translations, sort_order, created_at)
select tag_id, label, coalesce(label_translations, '{}'::jsonb), sort_order, created_at
from public.catalog_tags
on conflict (tag_id) do nothing;

alter table public.catalogs enable row level security;
alter table public.catalog_artworks enable row level security;

grant select on public.catalogs, public.catalog_artworks to anon, authenticated;
grant insert, update, delete on public.catalogs, public.catalog_artworks to authenticated;

create policy "Public can read catalogs" on public.catalogs
  for select to anon, authenticated using (true);
create policy "Admins manage catalogs" on public.catalogs
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "Public can read catalog artworks" on public.catalog_artworks
  for select to anon, authenticated using (
    exists (select 1 from public.artworks a where a.id = artwork_id and a.publication_status = 'published')
  );
create policy "Admins manage catalog artworks" on public.catalog_artworks
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "Public can read tags selected as catalogs" on public.tags
  for select to anon, authenticated using (
    exists (select 1 from public.catalogs c where c.tag_id = tags.id)
  );
