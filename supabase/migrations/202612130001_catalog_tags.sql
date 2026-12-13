-- Public catalogue configuration and per-tag artwork visibility.

alter table public.artwork_tags
  add column if not exists is_visible boolean not null default true;

create table if not exists public.catalog_tags (
  tag_id uuid primary key references public.tags(id) on delete cascade,
  label text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.catalog_tags enable row level security;

grant select on public.catalog_tags to anon, authenticated;
grant insert, update, delete on public.catalog_tags to authenticated;

create policy "Public can read catalog tags" on public.catalog_tags
  for select to anon, authenticated using (true);

create policy "Admins manage catalog tags" on public.catalog_tags
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "Public can read selected catalog tags" on public.tags
  for select to anon, authenticated using (
    exists (select 1 from public.catalog_tags ct where ct.tag_id = tags.id)
  );

-- Preserve the two catalogues that were hard-coded before this migration.
insert into public.catalog_tags (tag_id, label, sort_order)
select id, 'Pejzaż', 0
from public.tags
where lower(name) = lower('pejzaż')
on conflict (tag_id) do nothing;

do $$
declare
  v_tag_id uuid;
begin
  select id into v_tag_id
  from public.tags
  where lower(name) in (lower('żyd'), lower('żydzi'))
  order by case when lower(name) = lower('żyd') then 0 else 1 end
  limit 1;

  if v_tag_id is not null then
    insert into public.catalog_tags (tag_id, label, sort_order)
    values (v_tag_id, 'Żydzi', 1)
    on conflict (tag_id) do nothing;
  end if;
end $$;
