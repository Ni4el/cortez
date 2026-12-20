# Własny system analityczny — projekt po rewizji

> Wersja: 2.0  
> Data aktualizacji: 12.12.2026  
> Status: fundament, lejek rezerwacji, panel raportowy, eksport CSV, podstawowe zaangażowanie oraz mechanizm zgód i banner cookies zaimplementowane. GA4 i trwały `visitor_key` pozostają do wdrożenia po decyzji prawnej.  
> Cel: wdrożenie pierwszoosobowej analityki dla publicznej części sklepu internetowego z obrazami, z wykorzystaniem obecnej architektury Next.js i Supabase.

Dokument rozwija pierwotny projekt. Zachowuje jego główne założenia (własna analityka, Supabase, panel administratora i możliwość późniejszej integracji z GA4), ale doprecyzowuje identyfikację sesji, zakres zbieranych zdarzeń, prywatność, jakość danych i raporty biznesowe.

---

## 1. Założenia technologiczne

System jest dopasowany do obecnej architektury:

- Next.js 16 App Router / React 19 / TypeScript,
- Supabase: Postgres, Auth, Storage, Edge Functions,
- Cloudflare Workers / Vinext,
- panel administratora oparty o Supabase Auth i tabelę `admin_users`,
- istniejący wzorzec Edge Function `mail` z walidacją, CORS i limitowaniem.

Docelowo system może działać równolegle z Google Analytics 4. Własna warstwa instrumentacji (`track()`) pozostaje niezależna od dostawców i może wysyłać zdarzenia do więcej niż jednego odbiorcy.

### Główna decyzja

Własny system ma być źródłem szczegółowych danych o zachowaniu na stronie i procesie rezerwacji. GA4 może uzupełniać go o analizę marketingową, kampanie i porównywanie źródeł ruchu.

Nie wdrażamy na starcie PostHog ani nagrywania sesji. Najpierw uruchamiamy niewielki, kontrolowany zakres zdarzeń i raportów, a dopiero na podstawie realnych potrzeb decydujemy o rozbudowie.

---

## 2. Cele i pytania biznesowe

System ma pomagać podejmować decyzje, a nie tylko gromadzić statystyki.

### 2.1. Ruch i źródła odwiedzin

1. Ile sesji i odsłon generuje strona?
2. Które podstrony są najczęściej odwiedzane?
3. Z jakich źródeł przychodzą odwiedzający (referrer, kampania, wejście bezpośrednie)?
4. Jak ruch rozkłada się pomiędzy urządzeniami i językami?
5. Jaki odsetek odwiedzających wraca na stronę — o ile użytkownik wyraził zgodę na trwały identyfikator?

### 2.2. Zainteresowanie dziełami

1. Które obrazy są najczęściej oglądane?
2. Które obrazy generują najwięcej kliknięć „Kup obraz” i zapytań?
3. Jaki odsetek osób oglądających dzieło przechodzi do formularza rezerwacji?
4. Czy użytkownicy oglądają galerię i powiększają zdjęcia?
5. Czy użytkownicy docierają do istotnych sekcji strony?

### 2.3. Proces rezerwacji

1. Ile sesji przechodzi ścieżkę: katalog → dzieło → otwarcie formularza → wysłanie formularza → potwierdzona rezerwacja?
2. Na którym etapie użytkownicy rezygnują?
3. Ile czasu mija od wejścia do katalogu do otwarcia formularza?
4. Ile czasu mija od pierwszej wizyty do rezerwacji — tylko jeśli dostępny jest zgodny z prawem trwały identyfikator?
5. Które obrazy, języki i urządzenia mają najwyższą konwersję?

### 2.4. Użyteczność strony

1. Czy odwiedzający docierają do sekcji z kolekcją, informacjami o artyście i kontaktem?
2. Które ważne elementy interfejsu są używane?
3. Czy użytkownicy opuszczają stronę przed dotarciem do kluczowej treści?
4. Ile czasu użytkownicy aktywnie angażują się w stronę?

### 2.5. Poza zakresem pierwszej wersji

- identyfikowanie konkretnych osób,
- śledzenie między różnymi witrynami,
- profilowanie reklamowe i remarketing,
- nagrywanie sesji,
- pełne mapy cieplne,
- automatyczne łączenie zachowań z danymi kontaktowymi,
- zaawansowane modele atrybucji.

---

## 3. Zasady projektowe i prywatność

### 3.1. Minimalizacja danych

Nie zbieramy:

- adresów e-mail ani numerów telefonów,
- treści formularzy i wiadomości,
- haseł, danych płatniczych ani danych z pól formularzy,
- surowych adresów IP w tabelach analitycznych,
- pełnego User-Agenta,
- tekstu dowolnego elementu strony jako domyślnej właściwości zdarzenia,
- pełnych adresów URL zawierających potencjalne dane wpisane przez użytkownika.

Do zdarzeń trafiają wyłącznie jawnie zdefiniowane, potrzebne właściwości, np. `artwork_slug`, `language`, `currency`, `device_type`.

### 3.2. Identyfikatory

Rozdzielamy identyfikator sesji od opcjonalnego identyfikatora przeglądarki:

| Identyfikator | Przechowywanie | Zastosowanie |
|---|---|---|
| `session_key` | `sessionStorage` | Rozpoznawanie jednej sesji w obrębie karty |
| `visitor_key` | `localStorage`, wyłącznie po wymaganej zgodzie | Rozpoznawanie powracającej przeglądarki w kolejnych sesjach |

`session_key` jest losowym UUID tworzonym przez `crypto.randomUUID()`. Zamknięcie karty kończy jego cykl życia. Nowa karta może otrzymać nowy identyfikator.

`visitor_key` nie jest wymagany do uruchomienia pierwszej wersji. Należy go wdrożyć dopiero po analizie prawnej i po uzyskaniu odpowiedniej zgody. Brak `visitor_key` oznacza, że nie próbujemy rozpoznawać powracających użytkowników pomiędzy sesjami.

Identyfikatory nie oznaczają ustalenia tożsamości osoby. Nie wolno łączyć ich z danymi kontaktowymi.

### 3.3. Zgody i obowiązki prawne

Nie należy zakładać, że analityka pierwszej strony, `sessionStorage` lub losowy identyfikator automatycznie nie wymagają zgody. Obowiązki zależą m.in. od celu, sposobu zapisu/odczytu informacji na urządzeniu i konfiguracji rozwiązania.

Przed uruchomieniem produkcyjnym należy:

- zweryfikować wdrożenie z osobą kompetentną w zakresie RODO i PKE,
- ustalić, które zdarzenia mogą być zbierane bez zgody, a które dopiero po zgodzie,
- opisać analitykę w polityce prywatności,
- wdrożyć mechanizm zgód, jeśli jest wymagany,
- nie uruchamiać GA4 ani trwałego identyfikatora przed uzyskaniem odpowiedniej zgody,
- zapewnić możliwość wycofania zgody i respektować ją w kolejnych zdarzeniach.

W systemie warto utrzymywać centralny stan zgód, np. `analyticsConsent`, zamiast rozpraszać warunki po komponentach.

### 3.4. Bezpieczeństwo

- Klient nie zapisuje bezpośrednio do tabel analitycznych.
- Zapis odbywa się przez Supabase Edge Function.
- Service role jest dostępny wyłącznie po stronie Edge Function.
- Tabele mają włączone RLS.
- Panel odczytuje dane tylko po autoryzacji administratora.
- Zdarzenia przechodzą walidację schematu i limitów.
- Nie ufamy danym klienta dotyczącym czasu, ścieżki, urządzenia ani nazwy zdarzenia.
- Nie zapisujemy zdarzeń z `/admin`.

### 3.5. Jakość danych

- Każde zdarzenie ma unikalne `event_id`, aby ograniczyć duplikaty.
- Zdarzenia biznesowe mają jawne miejsca instrumentacji.
- Automatyczne śledzenie kliknięć jest ograniczone do elementów oznaczonych `data-analytics`.
- Nie zapisujemy dowolnego `textContent` ani pełnych URL-i.
- Zdarzenia są walidowane na serwerze względem allowlisty.
- Zdarzenia testowe i ruch administratorów są wykluczane z raportów produkcyjnych.

---

## 4. Architektura

```text
Przeglądarka
  ├─ Consent / Privacy state
  │    └─ decyduje, które kategorie analityki mogą działać
  │
  ├─ AnalyticsProvider (client)
  │    ├─ page_view na zmianę route
  │    ├─ kontrolowane zdarzenia UI z data-analytics
  │    ├─ scroll_depth (25/50/75/90%, raz na stronę)
  │    ├─ active engagement (widoczna karta + aktywność)
  │    ├─ kolejka, deduplikacja i batchowanie
  │    └─ sendBeacon / fetch keepalive przy pagehide
  │
  ├─ LocaleProvider
  │    └─ language_change / currency_change
  │
  ├─ ArtworksCatalog
  │    └─ catalog_view / filter_change
  │
  ├─ ArtworkActions
  │    └─ artwork_view / buy_open / reservation_submit / reservation_success
  │
  └─ Gallery
       └─ room_open / view_open / artwork_zoom
        │
        ▼
Supabase Edge Function `analytics`
  ├─ CORS + walidacja payloadu
  ├─ allowlista zdarzeń i właściwości
  ├─ filtr botów / ruchu testowego
  ├─ rate limiting
  ├─ deduplikacja po event_id
  ├─ upsert analytics_sessions
  └─ batch insert analytics_events
        │
        ▼
Supabase Postgres
  ├─ analytics_sessions
  ├─ analytics_events
  ├─ widoki / funkcje raportowe
  └─ RLS: odczyt tylko admin
        │
        ▼
Panel admina → sekcja „Analityka”
  ├─ Ruch
  ├─ Popularność dzieł
  ├─ Lejek rezerwacji
  ├─ Języki i urządzenia
  └─ Zaangażowanie
```

### 4.1. Przepływ danych

1. Komponent wywołuje `track(name, props)`.
2. Moduł analityki sprawdza, czy dana kategoria zbierania danych jest dozwolona.
3. Zdarzenie otrzymuje `event_id`, `session_key`, czas klienta i ograniczony kontekst.
4. Zdarzenia trafiają do kolejki.
5. Kolejka wysyła batch do Edge Function.
6. Edge Function waliduje zdarzenia, deduplikuje je i zapisuje po stronie serwera.
7. Panel administratora pobiera agregaty przez bezpieczne widoki/RPC.

### 4.2. Transport

Preferowana kolejność:

- `navigator.sendBeacon()` przy `pagehide`,
- `fetch(..., { keepalive: true })` jako fallback,
- zwykły `fetch` dla okresowego flushowania kolejki.

Nie należy zakładać, że każde zdarzenie wysłane podczas zamykania karty dotrze do serwera. Raporty muszą tolerować niewielką utratę zdarzeń.

---

## 5. Model danych

Model rozdziela sesje i zdarzenia. W pierwszej wersji nie przechowuje trwałego `visitor_key`, chyba że po analizie prawnej i wdrożeniu zgód zostanie podjęta osobna decyzja.

### 5.1. `analytics_sessions`

Jedna sesja odpowiada jednej karcie przeglądarki.

```sql
create table public.analytics_sessions (
  id uuid primary key default gen_random_uuid(),
  session_key uuid not null unique,
  visitor_key uuid null,
  started_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  entry_path text,
  referrer_host text,
  language text,
  currency text,
  device_type text check (device_type in ('mobile', 'tablet', 'desktop', 'unknown')),
  country_code text,
  is_bot boolean not null default false,
  consent_state text not null default 'unknown'
    check (consent_state in ('unknown', 'granted', 'denied', 'not_required')),
  metadata jsonb not null default '{}'::jsonb
);

create index analytics_sessions_started_idx
  on public.analytics_sessions (started_at desc);

create index analytics_sessions_visitor_idx
  on public.analytics_sessions (visitor_key)
  where visitor_key is not null;
```

Uwagi:

- `visitor_key` pozostaje `NULL` w pierwszej wersji.
- `referrer_host` przechowuje sam host, a nie pełny URL.
- `country_code` jest opcjonalny. Należy ocenić jego zasadność i podstawę prawną.
- `consent_state` ma odzwierciedlać rzeczywisty stan zgód, a nie zastępować system zarządzania zgodami.
- `metadata` nie może być miejscem do zapisywania dowolnych danych klienta.

### 5.2. `analytics_events`

```sql
create table public.analytics_events (
  id bigint generated always as identity primary key,
  event_id uuid not null unique,
  session_key uuid not null,
  event_name text not null,
  occurred_at timestamptz,
  received_at timestamptz not null default now(),
  path text,
  route text,
  page_title text,
  referrer_host text,
  element_key text,
  element_tag text,
  target_path text,
  language text,
  currency text,
  device_type text,
  viewport_width integer,
  viewport_height integer,
  duration_ms integer,
  props jsonb not null default '{}'::jsonb
);

create index analytics_events_time_idx
  on public.analytics_events (received_at desc);

create index analytics_events_name_time_idx
  on public.analytics_events (event_name, received_at desc);

create index analytics_events_session_idx
  on public.analytics_events (session_key, received_at);

create index analytics_events_path_time_idx
  on public.analytics_events (path, received_at desc);

create index analytics_events_props_gin_idx
  on public.analytics_events using gin (props);
```

`occurred_at` to czas deklarowany przez klienta i może być nieobecny. `received_at` jest czasem nadanym przez bazę i powinien być podstawą raportowania oraz kontroli kolejności zdarzeń.

`event_id` jest generowany po stronie klienta jako UUID. Unikalność ogranicza duplikaty wynikające z ponowienia wysyłki lub ponownego flushowania kolejki.

### 5.3. Zasady przechowywania `props`

`props` zawiera wyłącznie właściwości dopuszczone dla konkretnego zdarzenia.

Przykład:

```json
{
  "artwork_slug": "portret-kobiety",
  "catalog_age_ms": 48213,
  "from_language": "pl",
  "to_language": "en"
}
```

Nie przechowujemy w `props`:

- adresów e-mail,
- treści formularzy,
- danych wpisanych przez użytkownika,
- dowolnego tekstu przycisku,
- pełnych URL-i z query string,
- identyfikatorów rezerwacji, które można powiązać z danymi osobowymi, chyba że zostanie wykazana konieczność i wdrożone odpowiednie zabezpieczenia.

Dla `artwork_slug` należy używać stabilnego, publicznego identyfikatora dzieła. Tytuł dzieła można pobierać z bazy na potrzeby raportu; nie trzeba powielać go w każdym evencie.

### 5.4. RLS

```sql
alter table public.analytics_sessions enable row level security;
alter table public.analytics_events enable row level security;

create policy "Admins can read analytics sessions"
  on public.analytics_sessions for select
  to authenticated
  using (public.is_admin());

create policy "Admins can read analytics events"
  on public.analytics_events for select
  to authenticated
  using (public.is_admin());
```

Nie dodajemy polityk INSERT/UPDATE/DELETE dla `anon` ani `authenticated`. Zapis wykonuje wyłącznie Edge Function z service role.

Należy sprawdzić, czy funkcje RPC używane przez panel mają poprawny `search_path`, ograniczone uprawnienia i jawne sprawdzenie `public.is_admin()`.

### 5.5. Retencja

Punkt wyjścia:

- surowe zdarzenia: 90–180 dni,
- sesje: 180 dni od `last_seen_at`,
- agregaty dzienne: dłużej, zgodnie z uzasadnionym celem i polityką retencji.

Czyszczenie przez `pg_cron` powinno usuwać najpierw zdarzenia, a następnie osierocone sesje. Przed wdrożeniem należy sprawdzić dostępność `pg_cron` w używanym planie Supabase.

Przykład harmonogramu (do dostosowania do środowiska):

```sql
select cron.schedule(
  'analytics-retention',
  '0 3 * * *',
  $$
    delete from public.analytics_events
    where received_at < now() - interval '180 days';

    delete from public.analytics_sessions s
    where s.last_seen_at < now() - interval '180 days';
  $$
);
```

---

## 6. Taksonomia zdarzeń

Zdarzenia są podzielone na trzy grupy: nawigacyjne, zaangażowania i biznesowe.

### 6.1. Zdarzenia pierwszej wersji

| Event | Kiedy | Najważniejsze `props` |
|---|---|---|
| `page_view` | wejście na stronę lub zmiana route | `route`, `page_title` |
| `catalog_view` | wejście do katalogu | `sort`, liczba aktywnych filtrów |
| `artwork_view` | wyświetlenie szczegółów dzieła | `artwork_slug` |
| `buy_open` | faktyczne otwarcie formularza/modalu zakupu | `artwork_slug`, `catalog_age_ms` |
| `reservation_submit` | wysłanie formularza rezerwacji | `artwork_slug` |
| `reservation_success` | backend potwierdził utworzenie rezerwacji | `artwork_slug` |
| `reservation_error` | wystąpił błąd wysłania rezerwacji | `artwork_slug`, `error_code` |
| `buy_cancel` | zamknięcie formularza bez wysłania | `artwork_slug`, `stage` |
| `inquiry_open` | otwarcie formularza zapytania | `artwork_slug` |
| `inquiry_submit` | wysłanie zapytania | `artwork_slug` |
| `language_change` | zmiana języka | `from_language`, `to_language` |
| `currency_change` | zmiana waluty | `from_currency`, `to_currency` |
| `filter_change` | zmiana filtrów katalogu | `filter_name`, `filter_value` |
| `room_open` | wejście do sali galerii | `room_slug` |
| `view_open` | otwarcie widoku dzieła | `view_slug`, `artwork_slug` |
| `artwork_zoom` | powiększenie obrazu | `artwork_slug` |
| `scroll_depth` | osiągnięcie progu przewinięcia | `depth_percent` |
| `engagement_time` | okres aktywnego zaangażowania | `engagement_ms`, `route` |
| `outbound_click` | kliknięcie linku prowadzącego poza witrynę | `destination_host`, `element_key` |

### 6.2. Kliknięcia elementów interfejsu

Nie rejestrujemy globalnie tekstu każdego klikniętego przycisku.

Dla elementów, których użycie ma znaczenie, stosujemy jawne atrybuty:

```tsx
<button
  data-analytics="header_contact"
  data-analytics-event="select_content"
>
  Kontakt
</button>
```

Globalny listener może obsługiwać wyłącznie elementy oznaczone `data-analytics`. Zdarzenie powinno zawierać stabilny `element_key`, a nie tekst pobrany z DOM.

Przykładowe klucze:

- `header_contact`,
- `hero_view_gallery`,
- `catalog_filter_open`,
- `artwork_buy`,
- `artwork_inquiry`,
- `footer_instagram`.

Elementy posiadające dedykowane zdarzenia biznesowe nie powinny generować dodatkowego, ogólnego kliknięcia, aby nie dublować danych.

### 6.3. Definicje zdarzeń rezerwacji

Istotne jest rozróżnienie intencji od zakończonej operacji:

- `buy_open` – formularz został faktycznie otwarty, a nie tylko kliknięto przycisk.
- `reservation_submit` – klient wysłał formularz.
- `reservation_success` – backend potwierdził utworzenie rezerwacji.
- `reservation_error` – backend zwrócił błąd.
- `buy_cancel` – użytkownik zamknął formularz bez wysłania.

Jeśli rezerwacja nie oznacza zapłaty, nie nazywamy jej `purchase`. W GA4 można ją mapować na zdarzenie typu `generate_lead` lub własne zdarzenie `reservation_success`. `purchase` stosujemy dopiero po rzeczywistej, potwierdzonej płatności.

### 6.4. Scroll depth

Rejestrujemy progi:

- 25%,
- 50%,
- 75%,
- 90%.

Każdy próg wysyłamy maksymalnie raz na daną stronę w ramach sesji. Nie rejestrujemy każdej zmiany pozycji scrolla.

Zdarzenie `scroll_depth` jest wysyłane tylko dla widocznej karty i po osiągnięciu progu. Należy wykluczyć krótkie strony, na których progi nie mają sensu, lub odpowiednio opisać interpretację.

### 6.5. Active engagement time

Nie utożsamiamy czasu od `page_view` do kolejnego `page_view` z czasem aktywnego zaangażowania.

Czas zaangażowania naliczamy tylko wtedy, gdy:

- karta jest widoczna (`document.visibilityState === 'visible'`),
- okno jest aktywne,
- użytkownik wykazuje aktywność w określonym oknie czasu.

Przykładowo: aktywność może być odświeżana zdarzeniami `pointer`, `keydown`, `scroll` lub `touch`, a licznik zatrzymuje się po 30 sekundach bezczynności. Wysyłamy zagregowany czas, np. co 15–30 sekund i przy opuszczaniu strony.

To nadal jest przybliżenie, a nie dowód, że użytkownik patrzył na ekran.

---

## 7. Instrumentacja po stronie klienta

### 7.1. `src/lib/analytics.ts`

Moduł klienta odpowiada za:

- tworzenie/odczyt `sessionKey` z `sessionStorage`,
- opcjonalny `visitorKey` dopiero po zgodzie,
- kontekst: `language`, `currency`, `path`, `route`,
- centralne sprawdzanie zgód,
- `track(name, props)`,
- generowanie `event_id`,
- kolejkę i batchowanie,
- deduplikację po `event_id`,
- wysyłkę przez `sendBeacon` lub `fetch(..., { keepalive: true })`,
- bezpieczne usuwanie query string i danych, które nie powinny trafić do analityki.

Przykładowy kontrakt:

```ts
type AnalyticsEventName =
  | 'page_view'
  | 'catalog_view'
  | 'artwork_view'
  | 'buy_open'
  | 'reservation_submit'
  | 'reservation_success'
  | 'reservation_error'
  | 'buy_cancel'
  | 'inquiry_open'
  | 'inquiry_submit'
  | 'language_change'
  | 'currency_change'
  | 'filter_change'
  | 'room_open'
  | 'view_open'
  | 'artwork_zoom'
  | 'scroll_depth'
  | 'engagement_time'
  | 'outbound_click'
  | 'select_content';

type AnalyticsEvent = {
  event_id: string;
  name: AnalyticsEventName;
  occurred_at: string;
  path: string;
  route?: string;
  language?: string;
  currency?: string;
  props: Record<string, string | number | boolean | null>;
};
```

`track()` powinien przyjmować typowane zdarzenia lub walidowane obiekty, a nie dowolne `Record<string, unknown>` bez kontroli. Schemat klienta ułatwia programowanie, ale ostateczna walidacja zawsze odbywa się po stronie serwera.

### 7.2. `AnalyticsProvider`

Provider umieszczony w `src/app/layout.tsx`:

- inicjalizuje sesję,
- pobiera aktualny stan zgód,
- ustawia kontekst języka i waluty,
- wysyła `page_view` przy zmianie `pathname`/`searchParams`,
- obsługuje jawnie oznaczone elementy `data-analytics`,
- obsługuje progi scroll depth,
- nalicza active engagement,
- flushuje kolejkę okresowo, przy osiągnięciu limitu i na `pagehide`.

W React Strict Mode należy zabezpieczyć `page_view` przed przypadkowym podwójnym wysłaniem w środowisku deweloperskim. Deduplikacja po `event_id` jest dodatkową ochroną, ale nie zastępuje poprawnej logiki komponentu.

### 7.3. Język i waluta

W `src/components/locale-provider.tsx`:

```ts
function selectLanguage(code: string) {
  const selected = languages.find((item) => item.code === code);
  if (!selected || selected.code === language.code) return;

  track('language_change', {
    from_language: language.code,
    to_language: selected.code,
  });

  // istniejąca logika zmiany języka
}

function selectCurrency(code: string) {
  if (!currencies.some((item) => item.code === code) || code === currency) return;

  track('currency_change', {
    from_currency: currency,
    to_currency: code,
  });

  // istniejąca logika zmiany waluty
}
```

Zdarzenia są wysyłane tylko wtedy, gdy analityka dla danej kategorii jest dozwolona.

### 7.4. Katalog → dzieło → rezerwacja

W `src/components/artworks-catalog.tsx`:

```ts
useEffect(() => {
  markCatalogEntry();
  track('catalog_view', {
    sort,
    active_filter_count: Object.keys(filters).length,
  });
}, []);
```

W komponencie szczegółów dzieła:

```ts
useEffect(() => {
  track('artwork_view', {
    artwork_slug: slug,
  });
}, [slug]);
```

W `src/components/artwork-actions.tsx`:

```ts
function openBuy() {
  setOpen(true);

  track('buy_open', {
    artwork_slug: slug,
    catalog_age_ms: getCatalogAge(),
  });
}
```

Po wysłaniu formularza:

```ts
track('reservation_submit', {
  artwork_slug: slug,
});
```

Po potwierdzeniu odpowiedzi backendu:

```ts
track('reservation_success', {
  artwork_slug: slug,
});
```

Ważne: `reservation_success` musi być wywołane dopiero po potwierdzeniu sukcesu przez backend, nie bezpośrednio po kliknięciu przycisku. Jeżeli backend może ponowić odpowiedź, warto dodatkowo deduplikować zdarzenie na podstawie bezpiecznego, technicznego identyfikatora operacji, który nie ujawnia danych osobowych.

### 7.5. Czas od wejścia do katalogu

`catalog_age_ms` jest czasem od pierwszego wejścia do katalogu w bieżącej sesji do otwarcia formularza.

Należy jasno opisać tę metrykę: nie jest to czas oglądania konkretnego obrazu ani czas od pierwszej wizyty w sklepie.

Jeżeli użytkownik wróci do katalogu w tej samej sesji, należy zdefiniować, czy licznik:
- zachowuje czas od pierwszego wejścia, czy
- rozpoczyna się ponownie przy każdym nowym wejściu.

Rekomendacja: dla prostoty pierwszej wersji licz czas od pierwszego wejścia do katalogu w danej sesji i nazwij metrykę `session_catalog_age_ms`.

---

## 8. Edge Function `analytics`

Nowa funkcja:

```text
supabase/functions/analytics/
  index.ts
  core.ts
  cors.ts
  deno.json
```

W `supabase/config.toml`:

```toml
[functions.analytics]
verify_jwt = false
```

Funkcja jest publicznym punktem przyjmowania zdarzeń, dlatego musi traktować wszystkie dane wejściowe jako niezaufane.

### 8.1. Kontrakt

```http
POST /functions/v1/analytics
Content-Type: application/json
```

Przykładowy payload:

```json
{
  "sessionKey": "00000000-0000-4000-8000-000000000001",
  "language": "pl",
  "currency": "PLN",
  "events": [
    {
      "eventId": "00000000-0000-4000-8000-000000000002",
      "name": "page_view",
      "path": "/dziela",
      "route": "/dziela",
      "pageTitle": "Dzieła",
      "occurredAt": "2026-12-12T18:00:00.000Z",
      "props": {}
    }
  ]
}
```

Odpowiedź: `204 No Content` lub `200 { "ok": true }`.

### 8.2. Walidacja

- `sessionKey` musi być UUID.
- `events` zawiera 1–20 elementów.
- `eventId` musi być UUID.
- `name` musi znajdować się na allowliście.
- Każdy typ zdarzenia ma własny schemat `props`.
- `props` ma limit rozmiaru, np. 4 KB na zdarzenie.
- Dozwolone są wyłącznie proste typy wartości.
- `path`, `route`, `title`, `element_key` i host referrera są obcinane do bezpiecznych długości.
- Query string jest usuwany lub przechodzi ścisłą allowlistę parametrów kampanii.
- `occurredAt` spoza rozsądnego okna czasowego jest odrzucany albo ignorowany.
- `received_at` jest zawsze nadawany przez bazę.
- `Content-Length` ma limit, np. 20 KB.
- Nieznane pola payloadu są odrzucane lub ignorowane zgodnie z jedną, konsekwentną polityką.

Sama walidacja wyrażeniem regularnym dla `event_name` nie wystarcza. Wymagana jest allowlista nazw i schematów właściwości.

### 8.3. Ochrona przed botami

Można wykorzystywać:

- `cf-verified-bot`, jeśli nagłówek jest wiarygodnie dodawany przez Cloudflare,
- listę znanych botów w User-Agencie,
- `navigator.webdriver` jako sygnał pomocniczy,
- wykluczenie `/admin`,
- limity częstotliwości,
- filtrowanie ruchu testowego.

Żaden pojedynczy sygnał nie daje pewności, że ruch pochodzi od człowieka. `navigator.webdriver` i User-Agent nie powinny być traktowane jako zabezpieczenie przed nadużyciami.

### 8.4. Rate limiting

Proponowane limity startowe do przetestowania:

- 120 zdarzeń/minutę na sesję,
- 2000 zdarzeń/godzinę na sesję,
- limit per IP na poziomie infrastruktury lub funkcji, jeśli jest potrzebny.

Limity należy dobrać po obserwacji rzeczywistego ruchu. Zbyt restrykcyjne wartości mogą odrzucać prawidłowe zdarzenia przy intensywnym korzystaniu z galerii.

Jeżeli do limitowania wykorzystywany jest adres IP:

- nie zapisujemy surowego IP w tabelach analitycznych,
- do limitowania używamy HMAC z sekretem serwerowym, a nie zwykłego, łatwego do odgadnięcia hasha,
- sekret powinien być rotowany,
- wynik HMAC powinien mieć krótki czas życia i służyć wyłącznie limitowaniu,
- należy uwzględnić, że hash IP nadal może być daną pseudonimizowaną.

Nie należy używać istniejącej funkcji `consume_mail_rate_limit` bez sprawdzenia jej kontraktu, kluczy i zachowania pod obciążeniem. Lepiej wydzielić mechanizm limitowania analityki, jeżeli semantyka jest inna.

### 8.5. Zapis

1. Sprawdź CORS i metodę HTTP.
2. Zweryfikuj payload.
3. Odrzuć ruch administracyjny/testowy i oczywiste boty.
4. Zastosuj rate limiting.
5. Upsert sesji.
6. Zapisz zdarzenia z deduplikacją po `event_id`.
7. Zwróć `204`.

Błędy:
- `400` – nieprawidłowy payload,
- `429` – przekroczony limit,
- `500` – błąd wewnętrzny bez ujawniania szczegółów.

---

## 9. Raporty i panel administratora

Panel powinien odpowiadać na pytania biznesowe. Nie należy zaczynać od rozbudowanego eksploratora surowych zdarzeń.

### 9.1. Dashboard — podsumowanie

Karty KPI:

- sesje,
- odsłony,
- średnia liczba odsłon na sesję,
- aktywne zaangażowanie,
- wyświetlenia dzieł,
- otwarcia formularza zakupu,
- wysłane rezerwacje,
- potwierdzone rezerwacje.

Każdy KPI powinien mieć:
- zakres dat,
- porównanie z poprzednim analogicznym okresem,
- definicję metryki dostępną po najechaniu lub kliknięciu.

Nie należy prezentować `reservation_success` jako sprzedaży, jeśli nie doszło do płatności.

### 9.2. Raport ruchu

- sesje i odsłony w czasie,
- top strony,
- źródła/referrer host,
- urządzenia,
- języki,
- udział wejść bezpośrednich,
- nowe i powracające przeglądarki — tylko gdy legalnie wdrożony jest trwały identyfikator.

### 9.3. Raport popularności dzieł

| Metryka | Opis |
|---|---|
| `artwork_view` | liczba wyświetleń szczegółów dzieła |
| Unikalne sesje | liczba sesji, w których oglądano dzieło |
| `buy_open` | liczba otwarć formularza |
| `inquiry_open` | liczba otwarć formularza zapytania |
| `reservation_success` | liczba potwierdzonych rezerwacji |
| View → Buy | odsetek sesji z wyświetleniem dzieła, które otworzyły formularz |
| Buy → Reservation | odsetek sesji z otwarciem formularza, które zakończyły się rezerwacją |

Przykładowy układ:

| Dzieło | Wyświetlenia | Sesje | Otwarcia „Kup” | Rezerwacje |
|---|---:|---:|---:|---:|
| Portret kobiety | 450 | 320 | 32 | 3 |
| Pejzaż jesienny | 280 | 210 | 45 | 7 |
| Abstrakcja | 190 | 150 | 12 | 1 |

Dane w tabeli są przykładowe. Raport produkcyjny powinien liczyć unikalne sesje, a nie tylko sumę zdarzeń, aby wielokrotne kliknięcia tej samej osoby nie zawyżały konwersji.

### 9.4. Lejek rezerwacji

Podstawowy lejek:

```text
catalog_view
     |
     v
artwork_view
     |
     v
buy_open
     |
     v
reservation_submit
     |
     v
reservation_success
```

Raport powinien pokazywać:

- liczbę unikalnych sesji na każdym etapie,
- konwersję pomiędzy kolejnymi etapami,
- odsetek porzuceń,
- podział według dzieła, języka i urządzenia,
- zakres dat.

Zdarzenia w lejku muszą wystąpić w odpowiedniej kolejności i w tej samej sesji. Nie należy liczyć konwersji wyłącznie na podstawie niezależnych sum eventów.

### 9.5. Raport języków i walut

| Język | Sesje | Sesje z wyświetleniem dzieła | Otwarcia formularza | Rezerwacje |
|---|---:|---:|---:|---:|
| Polski | — | — | — | — |
| Angielski | — | — | — | — |
| Niemiecki | — | — | — | — |
| Francuski | — | — | — | — |

Raport ma pokazywać język używany podczas sesji, a nie tylko liczbę zmian języka. Analogicznie dla waluty.

### 9.6. Raport zaangażowania

- progi scroll depth dla wybranych stron,
- aktywny czas zaangażowania,
- interakcje z galerią,
- powiększenia dzieł,
- kliknięcia najważniejszych elementów UI.

Nie należy traktować długiego czasu na stronie jako automatycznego dowodu zainteresowania. Wyniki należy analizować łącznie z interakcjami i konwersją.

### 9.7. Eksplorator zdarzeń

W pierwszej wersji może być prostą tabelą ostatnich 200 zdarzeń z filtrami:

- data,
- nazwa zdarzenia,
- ścieżka,
- sesja,
- dzieło.

Eksplorator nie powinien ujawniać danych osobowych ani surowych payloadów bez ograniczeń. Dostęp wyłącznie dla administratorów.

### 9.8. Eksport CSV

Eksport CSV można dodać po uruchomieniu podstawowych raportów. Powinien eksportować przede wszystkim agregaty, a nie surowe dane sesyjne. Eksport surowych zdarzeń wymaga osobnego uzasadnienia, kontroli dostępu i limitów.

---

## 10. Raporty SQL — zasady

Na początek wystarczą widoki SQL i funkcje RPC. Nie trzeba od razu materializować agregatów.

### 10.1. Dzienny ruch

```sql
create view public.analytics_pageviews_daily as
select
  date_trunc('day', received_at)::date as day,
  count(*) filter (where event_name = 'page_view') as pageviews,
  count(distinct session_key) as sessions
from public.analytics_events
group by 1;
```

W praktyce raport sesji powinien opierać się na `analytics_sessions`, a odsłony na `analytics_events`. Widok powyżej jest uproszczonym przykładem i wymaga dopasowania, jeśli w danym dniu sesja nie wygenerowała `page_view`.

### 10.2. Popularne strony

```sql
create view public.analytics_top_pages as
select
  path,
  count(*) as views,
  count(distinct session_key) as sessions
from public.analytics_events
where event_name = 'page_view'
group by path
order by views desc;
```

### 10.3. Popularność dzieł

Przykładowy kierunek raportu:

```sql
select
  props->>'artwork_slug' as artwork_slug,
  count(*) filter (where event_name = 'artwork_view') as views,
  count(distinct session_key) filter (where event_name = 'artwork_view') as viewing_sessions,
  count(*) filter (where event_name = 'buy_open') as buy_opens,
  count(distinct session_key) filter (where event_name = 'buy_open') as buy_sessions,
  count(*) filter (where event_name = 'reservation_success') as reservations
from public.analytics_events
where event_name in ('artwork_view', 'buy_open', 'reservation_success')
group by 1;
```

To przykład agregacji zdarzeń, a nie pełny raport lejka. Dokładna konwersja powinna być liczona na poziomie sesji i z uwzględnieniem kolejności zdarzeń.

### 10.4. Funkcje RPC

Funkcje raportowe powinny:

- sprawdzać `public.is_admin()`,
- mieć bezpieczny `search_path`,
- przyjmować ograniczony zakres dat,
- ograniczać liczbę zwracanych rekordów,
- nie zwracać danych osobowych,
- stosować te same definicje metryk co panel.

---

## 11. Integracja z GA4

Integracja GA4 jest zaimplementowana w `src/lib/ga4.ts` i włączana przez `NEXT_PUBLIC_GA_MEASUREMENT_ID`. Skrypt uruchamia się dopiero po zgodzie na analitykę, z Consent Mode v2 (`analytics_storage: granted`, reklamowe kanały pozostają `denied`). Po wycofaniu zgody GA4 jest wyłączane i czyszczone są cookies `_ga*`. Instrukcja konfiguracji panelu GA4 znajduje się w `docs/seo-ga4.md`.

Wszystkie zdarzenia przechodzą przez `track()` i są przekazywane do GA4 po udzieleniu zgody.

Przykładowe mapowanie:

| Własny event | GA4 |
|---|---|
| `page_view` | `page_view` |
| `artwork_view` | `view_item` |
| `buy_open` | zdarzenie niestandardowe, np. `buy_open` |
| `reservation_submit` | zdarzenie niestandardowe |
| `reservation_success` | `generate_lead` lub zdarzenie niestandardowe |
| `inquiry_submit` | `generate_lead` |
| `language_change` | zdarzenie niestandardowe |
| `currency_change` | zdarzenie niestandardowe |
| `select_content` | `select_content` |
| `purchase` | `purchase` wyłącznie po potwierdzonej płatności |

Nie mapujemy `reservation_success` na `purchase`, jeśli rezerwacja nie oznacza transakcji płatniczej.

GA4 powinno być uruchamiane zgodnie ze stanem zgody i poprawnie skonfigurowanym mechanizmem Consent Mode, jeżeli jest stosowany.

---

## 12. Testowanie i kontrola jakości

Przed produkcyjnym uruchomieniem należy wykonać testy:

### 12.1. Testy funkcjonalne

- `page_view` przy pierwszym wejściu,
- `page_view` przy zmianie route w App Router,
- brak podwójnego `page_view` w React Strict Mode,
- prawidłowe zdarzenia języka i waluty,
- prawidłowa kolejność zdarzeń rezerwacji,
- brak `reservation_success` przy błędzie backendu,
- prawidłowe progi scroll depth,
- zatrzymanie engagement przy ukrytej karcie i bezczynności,
- działanie kolejki przy przejściu między stronami.

### 12.2. Testy bezpieczeństwa

- odrzucenie nieznanych nazw zdarzeń,
- odrzucenie nieprawidłowego UUID,
- odrzucenie nadmiernie dużego payloadu,
- odrzucenie niedozwolonych właściwości,
- działanie rate limitingu,
- brak możliwości bezpośredniego INSERT przez `anon` i `authenticated`,
- brak dostępu do raportów przez użytkownika niebędącego administratorem,
- brak danych osobowych w payloadach i logach.

### 12.3. Testy jakości raportów

- porównanie liczby `page_view` z rzeczywistymi wejściami testowymi,
- sprawdzenie, czy wielokrotne kliknięcia nie zawyżają konwersji,
- sprawdzenie lejka na poziomie sesji i kolejności zdarzeń,
- sprawdzenie strefy czasowej i granic zakresów dat,
- sprawdzenie wykluczenia ruchu `/admin` i środowiska testowego.

---

## 13. Kolejność wdrożenia

### Etap 0 — decyzje i prywatność

1. Ustalenie kategorii zgód i wymagań prawnych.
2. Ustalenie, czy pierwsza wersja działa wyłącznie na identyfikatorze sesji.
3. Zatwierdzenie allowlisty zdarzeń i właściwości.
4. Ustalenie retencji danych.
5. Ustalenie definicji konwersji: rezerwacja czy płatność.

### Etap 1 — fundament

1. Migracja `analytics_sessions` i `analytics_events`.
2. Indeksy i RLS.
3. Edge Function `analytics` z walidacją i rate limitingiem.
4. `src/lib/analytics.ts`.
5. `AnalyticsProvider`.
6. `page_view`, `catalog_view`, `artwork_view`.
7. Wykluczenie `/admin` i środowiska testowego.

### Etap 2 — proces rezerwacji

1. `buy_open`.
2. `reservation_submit`.
3. `reservation_success`.
4. `reservation_error`.
5. `buy_cancel`.
6. `inquiry_open` i `inquiry_submit`.
7. Raport popularności dzieł i podstawowy lejek.

### Etap 3 — raporty biznesowe

1. Dashboard KPI.
2. Raport ruchu i top stron.
3. Raport popularności dzieł.
4. Lejek rezerwacji liczony na poziomie sesji.
5. Raport języków, walut i urządzeń.
6. Eksplorator ostatnich zdarzeń.

### Etap 4 — zaangażowanie

1. Jawne `data-analytics` dla ważnych elementów.
2. `scroll_depth`.
3. `engagement_time`.
4. Interakcje z galerią i powiększanie obrazów.
5. Weryfikacja jakości i przydatności tych danych.

### Etap 5 — integracje i rozbudowa

1. Integracja GA4 zgodna ze stanem zgody.
2. Opcjonalny trwały `visitor_key` po odrębnej analizie prawnej i wdrożeniu zgód.
3. Eksport CSV.
4. Ewentualna ocena potrzeby narzędzia zewnętrznego, np. PostHog.

---

## 14. Pliki do dodania / zmiany

### Nowe

```text
supabase/migrations/202612120008_analytics.sql
supabase/migrations/202612120009_analytics_reports.sql
supabase/migrations/202612120010_analytics_consent.sql
supabase/functions/analytics/index.ts
supabase/functions/analytics/core.ts
supabase/functions/analytics/cors.ts
supabase/functions/analytics/deno.json
supabase/functions/analytics-consent/index.ts
supabase/functions/analytics-consent/core.ts
supabase/functions/analytics-consent/cors.ts
supabase/functions/analytics-consent/deno.json
src/lib/analytics.ts
src/lib/consent-client.ts
src/components/analytics-provider.tsx
src/components/admin-analytics.tsx
src/components/artwork-view-tracker.tsx
src/components/gallery-view-tracker.tsx
src/components/consent-provider.tsx
src/components/cookie-settings-button.tsx
src/i18n/consent.json
tests/fixtures/analytics-rls.sql
```

### Zmiany

```text
src/app/layout.tsx                  // AnalyticsProvider
src/components/locale-provider.tsx  // language_change / currency_change
src/components/artworks-catalog.tsx // catalog_view / filter_change
src/components/artwork-actions.tsx  // buy_* / reservation_* / inquiry_*
src/app/admin/page.tsx              // sekcja Analityka
supabase/config.toml                // [functions.analytics]
```

Dodatkowe komponenty mogą otrzymać stabilne atrybuty `data-analytics`, jeśli ich kliknięcia są istotne biznesowo.

### 14.1. Wdrożenie

```bash
supabase db push --remote
supabase functions deploy analytics --use-api --no-verify-jwt
supabase functions deploy analytics-consent --use-api --no-verify-jwt
```

W Supabase Edge Function Secrets ustaw losowy `ANALYTICS_RATE_SALT`. Opcjonalnie, gdy dostępny jest `pg_cron`, uruchom:

```text
supabase/operations/enable-analytics-retention-cron.sql
```

Na końcu wdróż aplikację Next.js. W środowisku lokalnym analityka jest domyślnie wyłączona; do testów ustaw:

```env
NEXT_PUBLIC_ANALYTICS_ENABLED=true
```


---

## 15. Decyzje do potwierdzenia

Rekomendowane wartości startowe:

| Decyzja | Rekomendacja |
|---|---|
| Identyfikator sesji | `sessionStorage`, osobny dla karty |
| Trwały `visitor_key` | Nie wdrażać w pierwszej wersji |
| Raporty | Panel admina; CSV później |
| `country_code` | Opcjonalnie, po ocenie potrzeby i prywatności |
| `device_type` | Tak, w postaci kategorii |
| Kliknięcia | Tylko jawnie oznaczone elementy |
| `buy_open` | Liczyć po faktycznym otwarciu formularza |
| Konwersja | `reservation_success`, nie `purchase`, jeśli brak płatności |
| Ruch `/admin` | Wykluczyć |
| Scroll depth | Dodać po podstawowych raportach |
| Active engagement | Dodać po podstawowych raportach |
| GA4 | Etap późniejszy, zgodnie ze zgodą |
| Retencja | 90–180 dni dla surowych zdarzeń, po potwierdzeniu wymogów |

---

## 16. Kryteria ukończenia pierwszej wersji

Pierwszą wersję uznajemy za gotową, gdy:

1. System poprawnie rejestruje sesje i odsłony.
2. Rejestruje wyświetlenia dzieł i otwarcia formularzy.
3. Rejestruje wysłanie oraz potwierdzenie rezerwacji oddzielnie.
4. Nie zapisuje danych osobowych ani treści formularzy.
5. Nie przyjmuje dowolnych nazw zdarzeń i właściwości.
6. Deduplikuje zdarzenia po `event_id`.
7. Tabele są zabezpieczone RLS, a raporty dostępne wyłącznie administratorom.
8. Panel pokazuje ruch, popularność dzieł i lejek rezerwacji.
9. Konwersje są liczone na poziomie sesji i według kolejności zdarzeń.
10. Mechanizm zgód i polityka prywatności są zweryfikowane przed uruchomieniem produkcyjnym.

**Najważniejsza zasada:** każda zbierana metryka powinna odpowiadać na konkretne pytanie biznesowe. Nie zbieramy zdarzeń tylko dlatego, że technicznie możemy je zarejestrować.
