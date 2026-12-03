-- Manually curated artwork queue for the landing page "Kolekcja" section.
create table if not exists public.landing_featured_artworks (
  artwork_id uuid primary key references public.artworks(id) on delete cascade,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists landing_featured_artworks_order_idx
  on public.landing_featured_artworks (sort_order, created_at);

alter table public.landing_featured_artworks enable row level security;
grant select on public.landing_featured_artworks to anon, authenticated;
grant insert, update, delete on public.landing_featured_artworks to authenticated;

create policy "Public can read featured published artworks"
  on public.landing_featured_artworks for select to anon, authenticated
  using (exists (
    select 1 from public.artworks a
    where a.id = artwork_id and a.publication_status = 'published'
  ));

create policy "Admins manage featured artworks"
  on public.landing_featured_artworks for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
