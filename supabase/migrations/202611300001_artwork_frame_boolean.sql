-- Align the local migration history with the production schema change.
-- Existing text values are converted once; the migration is a no-op when frame is already boolean.
do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'artworks'
      and column_name = 'frame'
      and data_type <> 'boolean'
  ) then
    alter table public.artworks
      alter column frame type boolean
      using (
        case
          when frame is null or btrim(frame) = '' then null
          when lower(btrim(frame)) ~ '^(nie|brak|bez|no|none|false|0)$' then false
          else true
        end
      );
  end if;
end $$;
