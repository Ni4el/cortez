# Synchronizacja AHG36 — przygotowanie i ograniczenia

## Stan

Funkcja `ahg36-sync` została wdrożona w produkcji. 28 listopada 2026 naprawiono historię migracji (`202611260007` oznaczona jako zastosowana) i zastosowano `202611280001_ahg36_ignore_and_automation.sql`. Zadanie `ahg36-daily-sync` jest aktywne, a automat został włączony w panelu na godzinę 06:00 w strefie Europe/Warsaw. Sterowanie automatem pozostaje dostępne w sekcji **Synchronizacja AHG36**.

Oferta `/shop-online/?artist=...` zwraca pierwszych 30 produktów, a kolejne porcje przez `admin-ajax.php?action=ahg_shop_more&mode=shop&offset=...&count=30`. Karty zawierają `data-postid`, tytuł, URL, autora, wymiary i niekiedy cenę PLN. Ilość nie jest dostępna. `robots.txt` określa `Crawl-delay: 10`; funkcja zachowuje ten odstęp również przed pobraniem archiwum.

Archiwum autora znajduje się pod `/artist-archive-paintings/?artist_id=271&artist_name=Zbigniew_Cortez_Zaj%C4%85c`. W sprawdzonym HTML wszystkie karty były obecne w jednej odpowiedzi i miały jawny znacznik `SOLD`; nie znaleziono paginacji. Próba pobrała 90 dzieł w ofercie i 110 w archiwum, bez wspólnych ID lub URL. Karty archiwalne nie zawierają tytułów, dlatego nie dopasowuje się ich automatycznie na podstawie zgadywanej nazwy z adresu — niepowiązane karty trafiają do ręcznej weryfikacji.

Synchronizacja pobiera oba źródła przed zapisem. Gdy produkt w AHG36 zmienia status z `available` na `sold`, dzieło w naszym serwisie zmienia się na `reserved`; dzieła już oznaczone jako `sold` pozostają `sold`. Rozpoznane dzieła z archiwum są zapisywane w stanie AHG36 jako `sold`, a powiązane dzieła nieobecne w obu źródłach otrzymują w serwisie `reserved`. Sprzeczne ID lub URL są wyłączane ze zmian i kierowane do weryfikacji. Zmiana struktury strony, niepełna odpowiedź, błąd lub spadek liczby kart o ponad 20% względem poprzedniego przebiegu przerywa synchronizację bez aktualizacji. Brak jawnej liczby wszystkich pozycji w archiwum oznacza jednak, że nie da się w pełni wykryć każdego obcięcia poprawnie wyglądającej odpowiedzi; przed włączeniem automatu należy zweryfikować działanie w środowisku testowym. Status `partial` oznacza przypadki wymagające ręcznej weryfikacji, a `success` — brak takich przypadków.

Dopasowanie preferuje ID i URL; w razie braku powiązania wymaga unikalnego tytułu, wymiarów i autora. Niejednoznaczności trafiają do panelu, gdzie administrator może je powiązać ręcznie. Cen i różnic cen między AHG36 a serwisem nie sprawdza się ani nie pokazuje w raporcie; lokalna cena dzieła nie jest nadpisywana ceną AHG36. Odczyt statusów, cen i ilości zapisuje się w osobnym stanie oraz historii; brak danych o cenie lub ilości nie usuwa poprzednich wartości. Zmiany obserwowanych produktów są atomowe w pojedynczej transakcji bazy. Błędy pobierania nie zmieniają dzieł. Czas i liczba porcji są ograniczone; awaria lub niekompletna odpowiedź przerywa przebieg.

## Raport

Domyślny widok raportu w panelu pokazuje tylko:

- zmianę statusu w AHG36 z `available` na `sold`, która w serwisie ustawia dzieło na `reserved`,
- nowe dostępne produkty AHG36, które nie mają powiązania z dziełem w serwisie.

Pozostałe zmiany, braki i pozycje do sprawdzenia są dostępne po zmianie filtra. Różnice cen między AHG36 a serwisem nie są sprawdzane ani pokazywane w raporcie.

## Ignorowanie produktów bez bezpiecznego dopasowania

W panelu **Synchronizacja AHG36** pozycje z przyczyną **Brak bezpiecznego dopasowania** oraz archiwalne karty bez tytułu mają przycisk **Ignoruj**. Ignorowanie:

- zapisuje produkt w `public.ahg36_ignored_products`,
- usuwa go z kolejki dopasowań podczas kolejnych synchronizacji,
- ukrywa go również w starszych, już zapisanych raportach,
- nie usuwa istniejącego powiązania — jeśli produkt został wcześniej powiązany, nadal jest synchronizowany.

Lista **Ignorowane produkty** znajduje się pod raportem. Przycisk **Przywróć** usuwa ignorowanie i przywraca produkt do kolejki. Ręczne powiązanie ignorowanego produktu usuwa jego wpis z listy.

## Automatyczna synchronizacja

Panel zawiera:

- przełącznik **Automatyczna synchronizacja**,
- godzinę uruchomienia, domyślnie **06:00**,
- częstotliwość: **co 1 dzień**, **co 3 dni** albo **co 5 dni**,
- informację o strefie czasowej **Europe/Warsaw**.

Ustawienie jest zapisywane w `public.ahg36_sync_settings` (`interval_days`, `last_sync_at`). Domyślnie automat jest **wyłączony**, a interwał wynosi **1 dzień**. Wyłączenie w panelu nie usuwa zadania Cron — zadanie pozostaje zainstalowane, ale nie wysyła żądania. Funkcja Edge dodatkowo sprawdza interwał i odrzuca wywołanie Cron, jeśli od ostatniej udanej synchronizacji nie minęła wymagana liczba dni. Synchronizacja ręczna działa niezależnie od tego ustawienia, a po sukcesie również aktualizuje `last_sync_at`.

## Konfiguracja po przeglądzie

1. Historia migracji została naprawiona 28 listopada 2026, a obie migracje AHG36 są oznaczone jako zastosowane. Przy kolejnych zmianach schematu porównuj zdalną bazę z lokalnymi migracjami przed uruchomieniem `supabase db push`.
2. Ustaw długi losowy `AHG36_CRON_SECRET` w Supabase Edge Function Secrets. `SUPABASE_URL` i `SUPABASE_SERVICE_ROLE_KEY` są dostarczane przez środowisko Supabase; nigdy nie umieszczaj ich w kodzie panelu ani w repozytorium.
3. Opcjonalnie skonfiguruj powiadomienia przez Resend:
   - Utwórz konto w [Resend](https://resend.com/), zweryfikuj domenę nadawcy i utwórz klucz API.
   - W Supabase Dashboard → **Edge Functions → Secrets** dodaj `RESEND_API_KEY` (klucz Resend), `AHG36_REPORT_EMAIL` (adres odbiorcy) i `AHG36_REPORT_FROM` (np. `raporty@twoja-zweryfikowana-domena.pl`). Nie wklejaj klucza do repozytorium.
   - Bez wszystkich trzech ustawień e-mail nie jest wysyłany. Wiadomości o zmianach i błędach są wysyłane po skonfigurowaniu; podsumowanie bez zmian tylko gdy `AHG36_REPORT_SUMMARY=true`. Szczegóły zmian pozostają w panelu.
4. Aby ponownie wdrożyć funkcję bez Dockera, uruchom wyłącznie poniższe polecenie:

   ```powershell
   supabase functions deploy ahg36-sync --use-api --no-verify-jwt
   ```

   W trybie agenta CLI może wymagać dodatkowo `--yes` po potwierdzeniu wdrożenia. `supabase/config.toml` wyłącza bramkową weryfikację JWT, ponieważ Cron używa osobnego sekretu; sama funkcja sprawdza sekret Cron albo sesję użytkownika i wpis w `admin_users`.
5. Ręcznie uruchom z sekcji **Synchronizacja AHG36** w panelu administratora. Można również wysłać POST na `/functions/v1/ahg36-sync` z tokenem sesji administratora w `Authorization: Bearer ...`. Nie uruchamiaj z kluczem service role w przeglądarce.
6. Przejrzyj raport, dopasowania i historię. Ręczne powiązanie produktu zaczyna działać przy kolejnym uruchomieniu. Wyłączone powiązanie nie jest synchronizowane.

## Harmonogram Cron

Podczas wdrożenia 28 listopada 2026 zainstalowano `pg_cron` i `pg_net` oraz zapisano w **Supabase Vault** dwa sekrety:

- `ahg36_sync_url` — pełny URL funkcji, np. `https://<project-ref>.supabase.co/functions/v1/ahg36-sync`,
- `ahg36_sync_secret` — ta sama wartość co `AHG36_CRON_SECRET` funkcji.

Dopiero wtedy przejrzyj i uruchom `supabase/operations/enable-ahg36-cron.sql`. Plik:

- instaluje rozszerzenia `pg_cron` i `pg_net`,
- tworzy lub odtwarza zadanie `ahg36-daily-sync`,
- sprawdza zadaniem co godzinę lokalny czas `Europe/Warsaw`,
- wysyła żądanie tylko o ustawionej w panelu pełnej godzinie,
- pomija wywołanie, gdy `automation_enabled` jest wyłączone,
- pomija wywołanie, gdy od ostatniej synchronizacji nie minął interwał `interval_days`.

Po instalacji zadania włącz przełącznik automatu w panelu. Nie trzeba ponownie uruchamiać SQL po każdej zmianie ustawienia. Całkowite usunięcie harmonogramu, jeśli będzie potrzebne:

```sql
select cron.unschedule('ahg36-daily-sync');
```

W razie błędu, który przerwie funkcję przed zapisaniem wyniku, rekord `running` blokuje następne uruchomienia; po 45 minutach następne wywołanie oznacza go jako `failed`. Monitoruj również brak raportu dziennego, ponieważ przerwanie procesu przed obsługą błędu nie gwarantuje wysłania powiadomienia.
