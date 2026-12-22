-- Curated artwork photos shown on the public "Obrazy w ramie" page.
create table if not exists public.framed_gallery_artworks (
  artwork_id uuid primary key references public.artworks(id) on delete cascade,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists framed_gallery_artworks_order_idx
  on public.framed_gallery_artworks (sort_order, created_at);

alter table public.framed_gallery_artworks enable row level security;
grant select on public.framed_gallery_artworks to anon, authenticated;
grant insert, update, delete on public.framed_gallery_artworks to authenticated;

create policy "Public can read framed gallery artworks"
  on public.framed_gallery_artworks for select to anon, authenticated
  using (exists (
    select 1 from public.artworks a
    where a.id = artwork_id and a.publication_status = 'published'
  ));

create policy "Admins manage framed gallery artworks"
  on public.framed_gallery_artworks for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Start with all currently published artworks marked as framed.
insert into public.framed_gallery_artworks (artwork_id, sort_order)
select id, (row_number() over (order by "order", created_at desc) - 1) * 10
from public.artworks
where publication_status = 'published' and frame = true
on conflict (artwork_id) do nothing;
