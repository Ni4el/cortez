-- AHG36 review queue controls and nightly automation setting.
-- The cron job itself is installed separately with supabase/operations/enable-ahg36-cron.sql.

create table if not exists public.ahg36_ignored_products (
  id uuid primary key default gen_random_uuid(),
  source text not null default 'ahg36' check (source = 'ahg36'),
  external_product_id text not null,
  external_url text,
  product_title text,
  reason text not null,
  created_at timestamptz not null default now(),
  unique (source, external_product_id)
);
create index if not exists ahg36_ignored_products_url_idx on public.ahg36_ignored_products (source, external_url);

alter table public.ahg36_ignored_products enable row level security;
grant select, insert, update, delete on public.ahg36_ignored_products to authenticated;
create policy "Admins read ignored AHG36 products" on public.ahg36_ignored_products
  for select to authenticated using (public.is_admin());
create policy "Admins ignore AHG36 products" on public.ahg36_ignored_products
  for insert to authenticated with check (public.is_admin());
create policy "Admins update ignored AHG36 products" on public.ahg36_ignored_products
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Admins restore AHG36 products" on public.ahg36_ignored_products
  for delete to authenticated using (public.is_admin());

create table if not exists public.ahg36_sync_settings (
  id boolean primary key default true check (id),
  automation_enabled boolean not null default false,
  run_at time not null default '06:00',
  timezone text not null default 'Europe/Warsaw',
  updated_at timestamptz not null default now(),
  check (extract(minute from run_at) = 0 and extract(second from run_at) = 0),
  check (char_length(timezone) between 1 and 64)
);
insert into public.ahg36_sync_settings (id, automation_enabled, run_at, timezone)
values (true, false, '06:00', 'Europe/Warsaw')
on conflict (id) do nothing;

alter table public.ahg36_sync_settings enable row level security;
grant select, update on public.ahg36_sync_settings to authenticated;
create policy "Admins read AHG36 settings" on public.ahg36_sync_settings
  for select to authenticated using (public.is_admin());
create policy "Admins update AHG36 settings" on public.ahg36_sync_settings
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
