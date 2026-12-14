-- Localised catalogue names. The base label stays in label, translations are
-- keyed by language code so new languages can be added without schema changes.
alter table public.catalog_tags
  add column if not exists label_translations jsonb not null default '{}'::jsonb;

-- Seed translations for the catalogues that already exist on production.
-- Existing translations are never overwritten.
with seeds(label, translations) as (
  values
    ('Pejzaż', '{"en":"Landscape","de":"Landschaft","fr":"Paysage"}'::jsonb),
    ('Portret', '{"en":"Portrait","de":"Porträt","fr":"Portrait"}'::jsonb),
    ('Surrealizm', '{"en":"Surrealism","de":"Surrealismus","fr":"Surréalisme"}'::jsonb),
    ('Żydzi', '{"en":"Jews","de":"Juden","fr":"Juifs"}'::jsonb),
    ('Kobieta', '{"en":"Woman","de":"Frau","fr":"Femme"}'::jsonb),
    ('Orientalizm', '{"en":"Orientalism","de":"Orientalismus","fr":"Orientalisme"}'::jsonb),
    ('Zwierzęta', '{"en":"Animals","de":"Tiere","fr":"Animaux"}'::jsonb),
    ('Martwa natura', '{"en":"Still life","de":"Stillleben","fr":"Nature morte"}'::jsonb),
    ('Architektura', '{"en":"Architecture","de":"Architektur","fr":"Architecture"}'::jsonb),
    ('Konie', '{"en":"Horses","de":"Pferde","fr":"Chevaux"}'::jsonb),
    ('Mężczyzna', '{"en":"Man","de":"Mann","fr":"Homme"}'::jsonb),
    ('Autorskie', '{"en":"Original works","de":"Eigene Werke","fr":"Œuvres originales"}'::jsonb)
)
update public.catalog_tags as catalog
set label_translations = catalog.label_translations || seeds.translations
from seeds
where lower(coalesce(catalog.label, '')) = lower(seeds.label)
  and catalog.label_translations = '{}'::jsonb;
