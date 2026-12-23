-- Fill missing English, German and French titles for recently published artworks.
-- Existing non-empty translations are never overwritten; descriptions are
-- generated in the requested language by the application when absent.
with missing(slug, language_code, title) as (
  values
    ('czas-umyka', 'en', 'Time Slips Away'),
    ('czas-umyka', 'de', 'Die Zeit entgleitet'),
    ('czas-umyka', 'fr', 'Le temps s''échappe'),
    ('w-cieniu-lasu', 'en', 'In the Shade of the Forest'),
    ('w-cieniu-lasu', 'de', 'Im Schatten des Waldes'),
    ('w-cieniu-lasu', 'fr', 'À l''ombre de la forêt'),
    ('czekoladki-na-stole', 'en', 'Chocolates on the Table'),
    ('czekoladki-na-stole', 'de', 'Pralinen auf dem Tisch'),
    ('czekoladki-na-stole', 'fr', 'Chocolats sur la table'),
    ('dukaty', 'en', 'Ducats'),
    ('dukaty', 'de', 'Dukaten'),
    ('dukaty', 'fr', 'Ducats'),
    ('kwiat-czasu', 'en', 'Flower of Time'),
    ('kwiat-czasu', 'de', 'Blume der Zeit'),
    ('kwiat-czasu', 'fr', 'Fleur du temps'),
    ('demon-zycia', 'en', 'Demon of Life'),
    ('demon-zycia', 'de', 'Dämon des Lebens'),
    ('demon-zycia', 'fr', 'Démon de la vie'),
    ('bochenek-chleba', 'en', 'A Loaf of Bread'),
    ('bochenek-chleba', 'de', 'Ein Laib Brot'),
    ('bochenek-chleba', 'fr', 'Une miche de pain'),
    ('ciekawosc', 'en', 'Curiosity'),
    ('ciekawosc', 'de', 'Neugier'),
    ('ciekawosc', 'fr', 'Curiosité'),
    ('marzenie', 'en', 'Dream'),
    ('marzenie', 'de', 'Traum'),
    ('marzenie', 'fr', 'Rêve'),
    ('prehistoria', 'en', 'Prehistory'),
    ('prehistoria', 'de', 'Prähistorie'),
    ('prehistoria', 'fr', 'Préhistoire'),
    ('oko-swiata', 'en', 'Eye of the World'),
    ('oko-swiata', 'de', 'Auge der Welt'),
    ('oko-swiata', 'fr', 'Œil du monde'),
    ('to-moje', 'en', 'This Is Mine'),
    ('to-moje', 'de', 'Das ist meins'),
    ('to-moje', 'fr', 'C''est à moi'),
    ('kabza', 'en', 'The Purse'),
    ('kabza', 'de', 'Die Geldbörse'),
    ('kabza', 'fr', 'La bourse'),
    ('panie-pomoz', 'en', 'Lord, Help'),
    ('panie-pomoz', 'de', 'Herr, hilf'),
    ('panie-pomoz', 'fr', 'Seigneur, aide-moi'),
    ('modlacy-sie', 'en', 'The Praying Man'),
    ('modlacy-sie', 'de', 'Der Betende'),
    ('modlacy-sie', 'fr', 'L''homme en prière'),
    ('cynamonki', 'en', 'Cinnamon Rolls'),
    ('cynamonki', 'de', 'Zimtschnecken'),
    ('cynamonki', 'fr', 'Roulés à la cannelle'),
    ('garniec-z-ota', 'en', 'A Pot of Gold'),
    ('garniec-z-ota', 'de', 'Ein Topf Gold'),
    ('garniec-z-ota', 'fr', 'Un pot d''or'),
    ('szekiel', 'en', 'Shekel'),
    ('szekiel', 'de', 'Schekel'),
    ('szekiel', 'fr', 'Sicle'),
    ('automobil', 'en', 'The Automobile'),
    ('automobil', 'de', 'Das Automobil'),
    ('automobil', 'fr', 'L''automobile')
)
insert into public.artwork_translations (artwork_id, language_code, title, description)
select a.id, m.language_code, m.title, null
from missing m
join public.artworks a on a.slug = m.slug
on conflict (artwork_id, language_code) do update
  set title = coalesce(nullif(btrim(artwork_translations.title), ''), excluded.title);
