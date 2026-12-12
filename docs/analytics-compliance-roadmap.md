# Analityka — visitor_key, RODO/PKE i dalsze raporty

Dokument uzupełnia `docs/analytics.md`. Opisuje, co dokładnie trzeba przygotować i zdecydować przed wdrożeniem trwałego `visitor_key`, formalną weryfikacją RODO/PKE oraz kolejnymi raportami.

> To materiał techniczno-organizacyjny, nie porada prawna. Decyzje dotyczące podstaw prawnych, zgód, retencji i transferów danych wymagają konsultacji z prawnikiem lub osobą odpowiedzialną za RODO.

---

## 1. Trwały `visitor_key`

### 1.1. Co to jest

`visitor_key` to losowy identyfikator przeglądarki przechowywany w `localStorage`, który pozwala rozpoznać tę samą przeglądarkę w kolejnych sesjach.

Nie jest to:

- adres IP,
- fingerprint urządzenia,
- identyfikator z GA4,
- identyfikator klienta,
- adres e-mail.

Rekomendowany identyfikator:

```txt
cortez_visitor_v1 = UUID v4
```

### 1.2. Co daje

- nowi vs powracający użytkownicy,
- liczba sesji na przeglądarkę,
- retencja: powroty po 1, 7, 30 dniach,
- czas od pierwszej wizyty do rezerwacji,
- lejek rozłożony na wiele sesji,
- częstotliwość wizyt,
- porównanie zachowań powracających.

### 1.3. Czego nie daje i czego nie wolno robić

- nie identyfikuje konkretnej osoby,
- nie może być łączony z e-mailem, rezerwacją ani danych z formularzy,
- nie może być tworzony z IP, User-Agenta ani fingerprintu,
- nie może być używany do cross-site trackingu,
- nie może być wysyłany do GA4 jako `user_id`.

### 1.4. Decyzje prawne do podjęcia

Przed wdrożeniem trzeba ustalić:

1. Czy `visitor_key` jest daną osobową w rozumieniu RODO. W praktyce może być uznany za dane pseudonimizowane.
2. Czy zapis/odczyt `visitor_key` w `localStorage` wymaga zgody w świetle PKE. Rekomendacja: tak, traktować jak kategorię analityczną wymagającą zgody.
3. Jaka jest podstawa prawna: zgoda (art. 6 ust. 1 lit. a RODO + PKE), a nie uzasadniony interes.
4. Jaki jest okres przechowywania: rekomendacja 12 miesięcy od ostatniej wizyty.
5. Czy po wycofaniu zgody:
   - usuwać `visitor_key` z przeglądarki,
   - usuwać historyczne powiązania w `analytics_sessions`,
   - czy tylko przestać go używać.
   Rekomendacja: usuwać klucz z przeglądarki i usuwać/anomimizować `visitor_key` w danych analitycznych.
6. Czy potrzebny jest rejestr zgód (consent log) po stronie serwera.
7. Czy `visitor_key` ma być objęty prawem dostępu/usunięcia danych i jak technicznie obsłużyć takie żądanie.
8. Czy strona ma użytkowników poniżej 16 lat i czy potrzebna jest dodatkowa weryfikacja.

### 1.5. Wymagania techniczne

- Generować `visitor_key` dopiero po zgodzie na analitykę.
- Nie tworzyć go przy pierwszym wejściu przed decyzją użytkownika.
- Zapisywać w `localStorage` z wersją, datą utworzenia i datą ostatniego odświeżenia.
- Odświeżać ważność przy każdej wizycie (sliding expiry) albo ustalić stały termin.
- Wysyłać `visitorKey` tylko razem ze zdarzeniami analitycznymi.
- Walidować UUID po stronie Edge Function.
- Zapisywać w `analytics_sessions.visitor_key`.
- Dodać indeks po `visitor_key` (już istnieje w migracji).
- Nie zapisywać `visitor_key` w `analytics_events` — wystarczy w sesji.
- Nie łączyć go z `artwork_reservations`, e-mailem ani danymi klienta.
- Zapewnić usunięcie/anomimizację na żądanie użytkownika.
- Zapewnić czyszczenie po wycofaniu zgody.
- Nie używać go w GA4 jako `user_id`.

### 1.6. Zmiany w danych

Obecna tabela `analytics_sessions` ma już pole `visitor_key`. Warto dodać:

```sql
alter table public.analytics_sessions
  add column if not exists visitor_created_at timestamptz,
  add column if not exists visitor_last_seen_at timestamptz,
  add column if not exists consent_version integer;
```

Opcjonalnie osobna tabela:

```sql
create table public.analytics_consent_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  consent_version integer not null,
  analytics boolean not null,
  marketing boolean not null,
  visitor_key uuid,
  session_key uuid
);
```

Consent log nie powinien zawierać e-maila ani IP. Służy wyłącznie do wykazania treści i czasu zgody.

### 1.7. Nowe raporty po wdrożeniu

- Nowi vs powracający.
- Sesje na przeglądarkę.
- Retencja D1/D7/D30.
- Czas od pierwszej wizyty do rezerwacji.
- Lejek wielosesyjny.
- Częstotliwość wizyt.
- Powracający użytkownicy według języka, urządzenia i źródła.

### 1.8. Testy

- brak `visitor_key` przed zgodą,
- utworzenie klucza po zgodzie,
- zachowanie klucza między sesjami,
- brak klucza po wycofaniu zgody,
- usunięcie/anomimizacja na żądanie,
- brak wpływu na działanie strony przy zablokowanym `localStorage`,
- różne karty i tryb incognito.

---

## 2. Formalna weryfikacja RODO/PKE

### 2.1. Dokumenty prawne

Do przygotowania lub aktualizacji:

- polityka prywatności,
- polityka cookies / pamięci przeglądarki,
- regulamin sprzedaży — jeśli odwołuje się do analityki,
- rejestr czynności przetwarzania (ROPA),
- rejestr zgód lub consent log,
- procedura realizacji praw osób,
- procedura naruszeń ochrony danych,
- polityka retencji,
- rejestr odbiorców i podprocesorów,
- ocena skutków dla ochrony danych (DPIA) — przynajmniej screening,
- umowy powierzenia przetwarzania (DPA) z dostawcami,
- dokumentacja transferów poza EOG.

### 2.2. Role i dostawcy

Trzeba ustalić i udokumentować:

- kto jest administratorem danych (sprzedawca/artysta),
- kto jest podmiotem przetwarzającym,
- czy Supabase, Cloudflare, Zoho, Resend i hosting mają aktualne DPA,
- jacy są podprocesorzy,
- gdzie fizycznie przechowywane są dane,
- czy dane są transferowane poza EOG,
- na jakiej podstawie (SCC, decyzja adequacy),
- czy potrzebna jest ocena ryzyka transferu.

### 2.3. Zakres danych i cele

Dla każdego celu opisać:

| Cel | Dane | Podstawa | Retencja | Odbiorcy |
|---|---|---|---|---|
| Odsłony i kliknięcia | ścieżka, zdarzenie, sesja, język, waluta, urządzenie | zgoda analityczna | 180 dni | Supabase, Cloudflare |
| Rezerwacje | e-mail, obraz, cena, waluta, data | umowa / obowiązek prawny | zgodnie z księgowością | Supabase, Zoho, operator płatności |
| Kontakt | e-mail, treść wiadomości | zgoda / uzasadniony interes | do zakończenia sprawy | Zoho |
| Newsletter | e-mail | zgoda | do wycofania | dostawca maila |
| Marketing | brak wdrożenia | — | — | — |

### 2.4. Zgody

Banner musi być:

- konkretny,
- rzetelny,
- jednoznaczny,
- dobrowolny,
- bez domyślnie zaznaczonych opcji,
- z możliwością wycofania,
- z osobnymi kategoriami,
- z informacją o administratorze i celu,
- z linkiem do polityki prywatności.

Trzeba zdecydować:

- czy zgoda jest wymagana dla własnej analityki sesyjnej,
- czy `visitor_key` wymaga odrębnej zgody,
- czy marketing jest teraz potrzebny,
- jak często odnawiać zgodę po zmianie wersji,
- czy respektować GPC/DNT,
- jak przechowywać dowód zgody,
- jak obsłużyć wycofanie zgody w istniejących danych.

### 2.5. Prawa osób

Trzeba mieć proces dla:

- dostępu do danych,
- sprostowania,
- usunięcia,
- ograniczenia przetwarzania,
- przenoszenia,
- sprzeciwu,
- cofnięcia zgody,
- skargi do UODO.

Dla analityki oznacza to m.in.:

- możliwość usunięcia sesji i zdarzeń powiązanych z `visitor_key`,
- możliwość usunięcia `visitor_key` z przeglądarki,
- brak możliwości połączenia danych analitycznych z e-mailem klienta,
- opis ograniczeń wynikających z backupów.

### 2.6. Bezpieczeństwo

Do potwierdzenia:

- RLS na tabelach analitycznych,
- brak INSERT dla `anon` i `authenticated`,
- service role tylko w Edge Function,
- limity rate limiting,
- rotacja `ANALYTICS_RATE_SALT`,
- HMAC zamiast zwykłego hasha IP,
- brak surowych IP w tabelach,
- kontrola dostępu do panelu admina,
- logowanie błędów bez danych osobowych,
- kopie zapasowe i procedura odtworzenia,
- procedura naruszenia i zgłoszenia w 72 h,
- minimalizacja danych,
- szyfrowanie transmisji.

### 2.7. Retencja

Rekomendacja startowa:

- zdarzenia analityczne: 180 dni,
- sesje: 180 dni od `last_seen_at`,
- `visitor_key`: 12 miesięcy od ostatniej wizyty,
- consent log: okres wymagany do wykazania zgodności, np. 3 lata,
- agregaty dzienne: dłużej, bez danych osobowych,
- kopie zapasowe: zgodnie z polityką dostawcy.

Trzeba uruchomić i monitorować `cleanup_analytics` oraz zadanie `analytics-retention`.

### 2.8. DPIA — screening

Trzeba ocenić, czy planowane przetwarzanie wymaga DPIA. Warto udokumentować:

- skalę przetwarzania,
- czy dane są szczególnych kategorii,
- czy jest systematyczne monitorowanie,
- czy są podejmowane zautomatyzowane decyzje,
- czy dane są łączone z innymi zbiorami,
- czy są osoby szczególnie wrażliwe,
- jakie są środki ograniczające ryzyko.

Nawet jeśli DPIA nie jest obowiązkowa, warto mieć krótką notatkę z uzasadnieniem.

### 2.9. Lista kontrolna przed produkcją

- [ ] Prawnik zatwierdził zakres analityki i treść zgód.
- [ ] Polityka prywatności opisuje analitykę i cookies.
- [ ] Polityka cookies zawiera pełną listę storage.
- [ ] Banner działa i blokuje analitykę przed zgodą.
- [ ] Wycofanie zgody działa.
- [ ] `visitor_key` nie jest tworzony bez zgody.
- [ ] RLS uniemożliwia dostęp osobom niebędącym adminem.
- [ ] Edge Function nie zapisuje surowych IP.
- [ ] Rate limiting działa.
- [ ] Retencja jest uruchomiona.
- [ ] DPA z dostawcami są zebrane.
- [ ] Transfery poza EOG są udokumentowane.
- [ ] Procedura praw osób jest opisana.
- [ ] Procedura naruszenia jest opisana.
- [ ] Backup i odtworzenie są przetestowane.
- [ ] Jest osoba odpowiedzialna za analitykę i zgody.

---

## 3. Dalsze rozszerzenia raportów

### 3.1. Priorytet 0 — przed szerszym uruchomieniem

- [ ] Porównanie zakresów: bieżący vs poprzedni okres.
- [ ] Filtry raportów: język, waluta, urządzenie, źródło.
- [ ] Agregacje SQL zamiast pobierania 10 000 zdarzeń do przeglądarki.
- [ ] Widoki dzienne i materializowane agregaty.
- [ ] Retencja i monitoring jej działania.
- [ ] Oznaczanie ruchu testowego i wewnętrznego.
- [ ] Testy RLS i brak dostępu dla nie-adminów.
- [ ] Eksport CSV agregatów — już jest, warto dodać wybór zakresu.

### 3.2. Priorytet 1 — raporty biznesowe

- [ ] Nowi vs powracający — po wdrożeniu `visitor_key`.
- [ ] Retencja D1/D7/D30.
- [ ] Czas od pierwszej wizyty do rezerwacji.
- [ ] Lejek wielosesyjny.
- [ ] Źródła ruchu: `referrer_host`, kampanie UTM.
- [ ] Strony wejścia i wyjścia.
- [ ] Popularność sal galerii i widoków dzieł.
- [ ] Scroll depth według strony.
- [ ] Zaangażowanie według strony.
- [ ] Konwersja według języka, waluty i urządzenia.
- [ ] Skuteczność poszczególnych dzieł: view → buy → rezerwacja.

### 3.3. Priorytet 2 — automatyzacja i jakość

- [ ] Cotygodniowy raport e-mailowy dla admina.
- [ ] Alert o spadku ruchu lub konwersji.
- [ ] Alert o błędach rezerwacji.
- [ ] Automatyczne czyszczenie starych danych.
- [ ] Próbkowanie zdarzeń przy większym ruchu.
- [ ] Panel definicji metryk i zakresów dat.
- [ ] Eksport CSV wybranych sekcji.
- [ ] Dokumentacja raportów dla przyszłych zmian.

### 3.4. Czego nie warto dodawać na tym etapie

- nagrywania sesji,
- map cieplnych,
- fingerprintingu,
- cross-site trackingu,
- wiązania analityki z e-mailem klienta,
- `user_id` w GA4,
- przechowywania treści wyszukiwania, która może zawierać dane osobowe,
- nieograniczonego przechowywania surowych zdarzeń.

---

## 4. Rekomendowana kolejność

1. Decyzja prawna: czy `visitor_key` jest potrzebny i na jakiej podstawie.
2. Uzupełnienie polityki prywatności, cookies, ROPA i DPA.
3. Wdrożenie consent log i retencji.
4. Agregacje SQL i filtry raportów.
5. Wdrożenie `visitor_key` dopiero po zgodzie prawnej.
6. Raporty nowi/powracający, retencja, źródła ruchu.
7. Cotygodniowe raporty i alerty.
8. GA4 — osobny etap, po analizie zgód i Consent Mode.

---

## 5. Decyzje obowiązujące

Poniższe decyzje uzupełniają roadmapę. W razie rozbieżności mają pierwszeństwo
przed wcześniejszymi rekomendacjami.

### 5.1. Status wdrożenia `visitor_key`

**Decyzja: nie wdrażamy teraz `visitor_key`.**

Przed ewentualnym wdrożeniem muszą działać: banner zgód, ustawienia prywatności,
server-side consent log, wycofanie zgody, usuwanie danych analitycznych,
automatyczna retencja, testy RLS oraz rejestr dostawców i transferów.

Jeżeli te warunki zostaną spełnione, `visitor_key` jest traktowany jako
pseudonimizowany identyfikator online i jako potencjalna dana osobowa. Jest
tworzony wyłącznie po zgodzie na kategorię „Analityka”, używany wyłącznie do
własnej analityki pierwszostronnej i nigdy nie jest przekazywany do GA4 jako
`user_id`.

Nie tworzymy osobnego checkboxa dla `visitor_key`. Zgoda na analitykę musi jednak
jasno wskazywać, że obejmuje ona rozpoznawanie powracającej przeglądarki, pomiar
retencji i analizę wielosesyjną.

### 5.2. Zgody i wycofanie zgody

**Decyzja: analityka jest wyłączona przed zgodą.** Banner oferuje równorzędne
możliwości „Akceptuję analitykę”, „Odrzucam opcjonalne” oraz „Ustawienia”. Nie
stosujemy domyślnie zaznaczonych opcji, zgody przez przewinięcie strony ani cookie
wall.

Kategoria „Marketing” nie jest obecnie prezentowana ani przetwarzana. Może zostać
dodana wyłącznie wraz z rzeczywistym, odrębnym celem, narzędziem i procesem obsługi
zgody.

Zgoda jest wersjonowana i odnawiana wyłącznie po istotnej zmianie celu, zakresu
danych, retencji lub dostawcy. GPC można obsłużyć jako odmowę analityki. DNT nie
jest mechanizmem udzielenia zgody.

Po wycofaniu zgody aplikacja najpierw wysyła żądanie usunięcia danych analitycznych
powiązanych z `visitor_key`, a następnie usuwa klucz z `localStorage`. Ręczne
wyczyszczenie danych przeglądarki bez użycia tego mechanizmu uniemożliwia późniejsze
odszukanie danych po stronie serwera; nie próbujemy ich odnajdywać po e-mailu,
rezerwacji ani innym identyfikatorze.

### 5.3. Dane, retencja i raportowanie

**Decyzja retencyjna:**

- surowe zdarzenia analityczne i sesje: 180 dni;
- `visitor_key`: 12 miesięcy od ostatniej wizyty;
- agregaty dzienne bez identyfikatorów: długoterminowo;
- log zgód: 3 lata od wycofania lub zastąpienia zgody;
- backupy: maksymalnie 30 dni; po odtworzeniu należy ponownie zastosować kolejkę
  usunięć, zanim dane staną się dostępne operacyjnie.

Nie zapisujemy w analityce adresu IP, trwałego HMAC adresu IP, e-maila, pełnego
referrera, parametrów URL, treści wyszukiwania ani danych rezerwacyjnych.
`referrer_host` jest ograniczony do hosta. Parametry UTM są normalizowane, objęte
limitami długości i nie mogą zawierać danych osobowych.

Nie wolno tworzyć raportu „czas od pierwszej wizyty do rezerwacji” ani lejka
wielosesyjnego kończącego się finalną rezerwacją, dopóki `visitor_key` nie jest
łączony z rezerwacją. Takie raporty wymagają właśnie tego powiązania. Dopuszczalne
są natomiast agregowane raporty wyświetleń, kliknięć CTA, rezerwacji i sprzedaży
według dzieła oraz okresu.

### 5.4. Consent log i realizacja praw osób

**Decyzja: prowadzimy server-side consent log.** Każdy wpis zawiera wyłącznie:

- losowy identyfikator zgody;
- czas serwerowy;
- decyzję i zakres zgody;
- wersję banneru oraz polityki prywatności;
- język interfejsu.

Log nie zawiera IP, e-maila, fingerprintu ani identyfikatora rezerwacji. Dane
analityczne można usunąć przez ustawienia prywatności. Eksport danych jest dostępny
dla osoby, która poda identyfikator ze swoich ustawień prywatności. Nie tworzymy
dodatkowego zbioru danych tylko po to, aby rozpoznać osobę składającą żądanie.

### 5.5. Role, dokumentacja i dostawcy

Administratorem jest konkretny przedsiębiorca prowadzący serwis i określający cele
oraz sposoby przetwarzania. Musi być nazwany w polityce prywatności wraz z danymi
kontaktowymi.

Przed uruchomieniem nowej analityki należy zatwierdzić lub zaktualizować:

- politykę prywatności oraz inwentaryzację cookies i `localStorage`;
- rejestr czynności przetwarzania;
- politykę retencji;
- procedurę realizacji praw osób i obsługi naruszeń;
- rejestr odbiorców, podprocesorów i transferów;
- umowy powierzenia z dostawcami występującymi jako podmioty przetwarzające.

Supabase, Cloudflare, Zoho, Resend i hosting wymagają odrębnej weryfikacji umowy,
roli, regionu danych, podprocesorów i podstaw ewentualnego transferu poza EOG.
Brak tej weryfikacji blokuje wprowadzenie nowych narzędzi analitycznych.

### 5.6. Bezpieczeństwo

**Decyzja techniczna:**

- RLS pozostaje aktywne na tabelach analitycznych;
- role publiczne nie mają bezpośrednich uprawnień do odczytu, zapisu, zmiany ani
  usuwania danych analitycznych;
- zapis odbywa się wyłącznie przez Edge Function;
- service role jest dostępne wyłącznie jako sekret Edge Function;
- Edge Function waliduje UUID, typ zdarzenia, długości pól i dozwolone ścieżki;
- rate limiting realizujemy na warstwie edge, bez utrwalania IP w bazie analitycznej;
- logi błędów nie zawierają treści formularzy ani identyfikatorów użytkownika;
- kontrola dostępu administratorów wymaga MFA;
- co kwartał wykonujemy test RLS, retencji i usuwania danych.

### 5.7. DPIA i osoby małoletnie

**Decyzja: wykonujemy screening DPIA teraz, ale pełna DPIA nie jest wymagana przy
obecnym zakresie.** Ocena podlega ponowieniu przed wdrożeniem profilowania,
cross-site trackingu, narzędzi reklamowych, łączenia zbiorów lub rozległego
monitorowania zachowań.

Serwis nie jest kierowany bezpośrednio do dzieci i nie wdraża weryfikacji wieku.
Nie wolno jednak celowo profilować osób poniżej 16 lat. Gdyby serwis został
skierowany bezpośrednio do tej grupy, zgoda na analitykę musi zostać wyrażona lub
zaakceptowana przez opiekuna.

### 5.8. Zakres prac

**Do wdrożenia teraz:** banner i ustawienia zgód, consent log, wycofanie zgody,
retencja, testy RLS, usuwanie danych, raporty agregowane, filtry raportów,
porównania okresów, agregacje SQL, widoki dzienne, oznaczanie ruchu testowego oraz
eksport CSV z zakresem dat.

**Odroczone:** `visitor_key`, raporty nowi/powracający, retencja D1/D7/D30,
sesje na przeglądarkę, raport e-mailowy, alerty i GA4.

**Wyłączone z planu:** nagrywanie sesji, mapy cieplne, fingerprinting, cross-site
tracking, `user_id` w GA4, łączenie analityki z e-mailem lub rezerwacją oraz
nieograniczone przechowywanie surowych zdarzeń.

---

## 6. Status implementacji — 12.12.2026

### 6.1. Zaimplementowane w kodzie

- banner zgód z kategoriami: niezbędne i analityka,
- brak kategorii marketingowej w interfejsie,
- analityka zablokowana przed zgodą,
- wycofanie zgody,
- eksport danych analitycznych przez ustawienia prywatności,
- usuwanie danych analitycznych przez ustawienia prywatności,
- server-side consent log,
- retencja zdarzeń, sesji i logu zgód,
- agregacje SQL zamiast pobierania 10 000 zdarzeń,
- filtry: język, waluta, urządzenie, źródło,
- porównanie bieżącego i poprzedniego okresu,
- raport dzienny,
- popularność dzieł, sal i widoków,
- scroll depth i zaangażowanie według strony,
- źródła ruchu według `referrer_host`,
- oznaczanie ruchu testowego przez `is_test` i `NEXT_PUBLIC_ANALYTICS_TEST_MODE`,
- eksport CSV z wybranym zakresem dat,
- fixture testów RLS: `tests/fixtures/analytics-rls.sql`.

### 6.2. Wymaga uruchomienia operacyjnego

- migracje `202612120008`–`202612120010`,
- Edge Functions `analytics` i `analytics-consent`,
- zadanie retencji `analytics-retention`,
- fixture RLS w środowisku testowym,
- wdrożenie aplikacji z nowym klientem analityki.

### 6.3. Świadomie odroczone

- `visitor_key`,
- raporty nowi/powracający,
- retencja D1/D7/D30,
- sesje na przeglądarkę,
- czas od pierwszej wizyty do rezerwacji,
- lejek wielosesyjny,
- raport e-mailowy,
- alerty,
- GA4,
- kampanie UTM i strony wejścia/wyjścia — do decyzji produktowej.

### 6.4. Wymaga decyzji prawnej lub organizacyjnej

- zatwierdzenie treści zgód,
- polityka prywatności i cookies,
- ROPA,
- DPA i transfery poza EOG,
- procedura praw osób,
- procedura naruszeń,
- backup i odtworzenie,
- wyznaczenie osoby odpowiedzialnej za analitykę i zgody.

