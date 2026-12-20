# SEO, Search Console, Bing i GA4

## 1. Adresy językowe

Strona ma osobne adresy dla każdego języka:

- polski (domyślny, bez prefiksu): `/`, `/katalogi`, `/o-artyscie`, `/dziela/...`
- angielski: `/en/...`
- niemiecki: `/de/...`
- francuski: `/fr/...`

Adresy `/pl/...` przekierowują trwale na wersję bez prefiksu. Wszystkie strony mają canonical i `hreflang` (`pl`, `en`, `de`, `fr`, `x-default`). Sitemapa zawiera wszystkie wersje językowe oraz wpisy `xhtml:link` z `hreflang`.

## 2. Zmienne środowiskowe

Dodaj do `.env.local` (lokalnie) oraz do środowiska produkcyjnego/buildowego przed `npm run build:vinext`:

```env
NEXT_PUBLIC_SITE_URL=https://cortez-malarz.pl
NEXT_PUBLIC_GA_MEASUREMENT_ID=G-XXXXXXXXXX
```

`NEXT_PUBLIC_*` jest wstrzykiwane podczas builda — po zmianie wartości trzeba ponownie zbudować i wdrożyć aplikację.

## 3. Google Search Console

1. Wejdź na https://search.google.com/search-console i wybierz **Dodaj usługę**.
2. Najlepiej wybierz **Prefiks URL** i wpisz `https://cortez-malarz.pl` (albo **Domena** i dodaj rekord DNS TXT u rejestratora).
3. Zweryfikuj własność: dla prefiksu URL najprościej dodać rekord TXT DNS u operatora domeny; można też użyć pliku HTML lub tagu w `<head>`.
4. Po weryfikacji otwórz **Indeksowanie → Mapy witryn**, wpisz `sitemap.xml` i kliknij **Prześlij**.
5. Otwórz raport mapy witryn i sprawdź status „Powodzenie” oraz liczbę wykrytych adresów URL.
6. W **Weryfikacja adresu URL** sprawdź:
   - `https://cortez-malarz.pl/`
   - `https://cortez-malarz.pl/en`
   - `https://cortez-malarz.pl/de`
   - `https://cortez-malarz.pl/fr`
   - przykładowe dzieło, np. `https://cortez-malarz.pl/dziela/prehistoria`
7. Jeśli strona była już zaindeksowana, a chcesz odświeżyć dane, użyj **Poproś o ponowne zindeksowanie** (limit dzienny).
8. „Nie wykryto żadnych elementów” w sekcji dotyczącej wyników rozszerzonych zwykle oznacza brak wykrytych danych strukturalnych w starym wdrożeniu. Po wdrożeniu tej wersji sprawdź stronę w https://search.google.com/test/rich-results — powinno wykryć `Person`, `WebSite` oraz `VisualArtwork` na stronie dzieła.

## 4. Bing Webmaster Tools

1. Wejdź na https://www.bing.com/webmasters.
2. Najszybsza opcja: **Import z Google Search Console** — zaloguj się tym samym kontem Google i zaimportuj usługę.
3. Alternatywnie dodaj `https://cortez-malarz.pl` ręcznie i zweryfikuj przez plik/DNS/tag.
4. Otwórz **Sitemaps → Submit sitemap** i dodaj `https://cortez-malarz.pl/sitemap.xml`.
5. Sprawdź **Site Explorer**, czy adresy `/en`, `/de`, `/fr` są odkrywane.

## 5. Google Analytics 4

1. Wejdź na https://analytics.google.com i utwórz konto/property **Cortez – malarstwo**.
2. Utwórz **Strumień danych → Web**:
   - URL: `https://cortez-malarz.pl`
   - nazwa strumienia: `cortez-malarz.pl`
3. Skopiuj **Identyfikator pomiaru** w formacie `G-XXXXXXXXXX`.
4. Wstaw go jako `NEXT_PUBLIC_GA_MEASUREMENT_ID` w `.env.local` oraz w środowisku produkcyjnym, a następnie przebuduj i wdróż stronę.
5. Integracja jest już w kodzie:
   - skrypt GA4 ładuje się dopiero po zaakceptowaniu analityki w banerze cookies,
   - Consent Mode v2 ma domyślnie `denied`, po zgodzie przechodzi na `granted`,
   - po wycofaniu zgody GA4 jest wyłączane i czyszczone są cookies `_ga*`,
   - zdarzenia `page_view`, `artwork_view`, `buy_open`, `reservation_submit`, `reservation_success`, `inquiry_submit`, `language_change`, `currency_change` i inne trafiają do GA4.
6. W GA4:
   - **Administracja → Zbieranie danych → Zdarzenia**: oznacz `reservation_success` oraz `inquiry_submit` jako zdarzenia kluczowe (konwersje),
   - **Administracja → Zbieranie danych → Ustawienia danych**: ustaw retencję np. 14 miesięcy,
   - **Administracja → Powiązania produktów → Search Console**: połącz z usługą GSC,
   - przetestuj w **Raporty → Realtime** po zaakceptowaniu cookies.

Bez ustawionego `NEXT_PUBLIC_GA_MEASUREMENT_ID` integracja GA4 pozostaje nieaktywna i nie obciąża strony.
