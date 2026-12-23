# Cloudflare Workers

Projekt działa równolegle na standardowym Next.js i na Cloudflare Workers przez vinext.

## Lokalne uruchamianie

```bash
npm install
npm run dev          # standardowe Next.js, port 3000
npm run dev:vinext   # vinext + lokalny Cloudflare Worker, port 3001
```

Build produkcyjny:

```bash
npm run build:vinext
npm run start:vinext # podgląd buildu na http://localhost:4173
```

## Konfiguracja

- `vite.config.ts` — vinext, Workers Response Store i Cloudflare Images.
- `cloudflare.config.ts` — nazwy Workerów, bindings, R2, Durable Object i zmienne środowiskowe.
- `.cloudflare/` — generowane typy i output buildu; nie commitujemy tego katalogu.

Aplikacja korzysta z publicznych zmiennych Supabase:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` albo `NEXT_PUBLIC_SUPABASE_ANON_KEY`

Opcjonalna konfiguracja SEO i analityki (szczegóły w `docs/seo-ga4.md`):

- `NEXT_PUBLIC_SITE_URL` — domyślnie `https://cortez-malarz.pl`
- `NEXT_PUBLIC_GA_MEASUREMENT_ID` — identyfikator GA4 `G-XXXXXXXXXX`; bez niego GA4 pozostaje wyłączone

Podczas lokalnego developmentu wartości są czytane z `.env` / `.env.local`. Skrypty `predev:vinext` i `prebuild:vinext` zatrzymują uruchomienie, jeśli brakuje adresu Supabase albo obu kluczy. Przy deployu konfiguracja Workera przekazuje je jako publiczne bindings.

## Pierwszy deploy

Wymagany Node.js 22.23+ albo 24.22+ (dla aktualnego `cf` CLI).

Przed deployem aktywuj R2 w panelu Cloudflare: **Storage & databases → R2 → Overview** i dokończ formularz subskrypcji. R2 ma darmowy limit, ale musi być najpierw aktywowany. Token API potrzebuje uprawnienia **Account → Workers R2 Storage → Edit**.

Następnie utwórz bucket cache:

```bash
npm exec cf -- r2 buckets create --name cortez-art-portfolio-response-store-cache-bodies --location-hint eeur
```

Możesz też utworzyć bucket o tej samej nazwie ręcznie w panelu R2. Potem wykonaj:

```bash
npm run build:vinext
npm run deploy:response-store
npm run deploy:vinext
```

Kolejność jest ważna: aplikacja korzysta z Workera Response Store, który musi już istnieć.

Po pierwszym deployu kolejne wdrożenia mogą dodatkowo podgrzewać cache:

```bash
npm run deploy:vinext:warm
```

## Własna domena

Po dodaniu domeny do Cloudflare:

1. Ustaw serwery nazw domeny na Cloudflare.
2. W Cloudflare Workers otwórz `cortez-art-portfolio`.
3. Przejdź do **Settings → Domains & Routes** i dodaj własną domenę.
4. Poczekaj na aktywację certyfikatu SSL.

Domena i hosting są osobnymi usługami — rejestrator domeny może pozostać np. Hostido.

## Cache

Workers Response Store przechowuje:

- odpowiedzi HTML i RSC,
- wyniki cache’owanych `fetch`,
- wyniki `unstable_cache` i funkcji `"use cache"`,
- dane ISR.

Publiczne strony (`/[locale]/...`) są renderowane jako statyczne/ISR (`dynamic = "force-static"`, `revalidate = 3600`) i cache’owane przez Workers Response Store per URL i język. Nie czytają cookies ani nagłówków żądania:

- język wynika z segmentu `[locale]` w adresie,
- wybrana waluta jest nakładana po stronie klienta (ceny w PLN, EUR, GBP i USD są pobierane razem z dziełami), więc zmiana waluty nie unieważnia cache’u dokumentu HTML,
- `unstable_cache` dla dzieł, katalogów i wystaw jest kluczowany tylko językiem (3600 s), a ustawienia walut 3600 s.

Panel `/admin` pozostaje dynamiczny. Cache danych i HTML unieważniają tagi (`artworks`, `catalog`, `catalogs`, `exhibitions`) po zapisie w panelu oraz czasowe `revalidate`.

Pliki statyczne z `/_next/static/` oraz katalog `/media/` są cache’owane przez Cloudflare bez wywoływania Workera. Obrazy lokalne przetwarzane przez `next/image` przechodzą przez `/_next/image` i Cloudflare Images. Wszystkie zdjęcia z Supabase (karty dzieł, katalogi, galeria, widoki sal, wystawy, powiększenia) korzystają z komponentu `StorageThumbnail` i trasy `/api/storage-image`, która pobiera zdjęcie z Supabase, skaluje je i konwertuje do AVIF/WebP przez binding Cloudflare Images (`IMAGES`) dla wariantów 320/480/960/1600 px oraz wysyła `Cache-Control: public, max-age=31536000, immutable` (Supabase Storage sam ustawia `private, no-cache`). W zwykłym `npm run dev` trasa działa w fallbacku bez skalowania. Logo jest wcześniej zmniejszone do 256 px i serwowane jako gotowy WebP.

## Limity darmowego planu

- Workers: 100 000 wywołań dziennie, 10 ms CPU na wywołanie.
- R2: 10 GB przechowywania.
- Cloudflare Images: 5 000 unikalnych transformacji miesięcznie.
- Pliki statyczne: bez limitu.

Przekroczenie limitu Workers lub Images na darmowym planie blokuje daną operację do kolejnego okresu; nie tworzy automatycznie płatnego rachunku.
