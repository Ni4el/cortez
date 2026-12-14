-- Editable PLN conversion rates used by the admin panel when a PLN price is entered.
-- pln_rate is the price in PLN for 1 unit of the given currency (e.g. 4.00 for USD).
alter table public.currencies
  add column if not exists pln_rate numeric(12,6) check (pln_rate is null or pln_rate > 0);

update public.currencies
set pln_rate = 1
where code = 'PLN' and pln_rate is null;
