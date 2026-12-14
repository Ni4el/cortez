-- Convert artwork place into a fixed enum while preserving existing data.
create type public.enum_place as enum ('galeria36 Kraków', 'katowicka', 'krasinskiego');

alter table public.artworks
  alter column place type public.enum_place
    using (
      case
        when place = 'galeria36 Kraków' then 'galeria36 Kraków'::public.enum_place
        when place = 'krasinskiego' then 'krasinskiego'::public.enum_place
        when place = 'katowicka' then 'katowicka'::public.enum_place
        else 'katowicka'::public.enum_place
      end
    ),
  alter column place set default 'katowicka'::public.enum_place,
  alter column place set not null;

alter table public.artworks
  alter column sale_mode set default 'direct';
