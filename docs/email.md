# Automatyczna poczta przez Zoho Mail

Formularz kontaktowy, zapytania o obrazy oraz potwierdzenia rezerwacji wysyłają wiadomości przez Zoho Mail API. Skrzynka pozostaje w Zoho; strona nie przechowuje hasła do poczty.

Stan wdrożenia: migracje `202612020001_mail_delivery.sql` i `202612020002_reservation_reminders.sql` zostały zastosowane, funkcja `mail` jest wdrożona, a sekrety Zoho ustawione. Testy formularza kontaktowego oraz kopii `MAIL_CC` z 2 grudnia 2026 zakończyły się odpowiedzią `200 ok` i potwierdzonym odbiorem. Zadanie `artwork-reservation-reminder` jest aktywne i wysyła przypomnienia 3 dni przed wygaśnięciem rezerwacji. Zmiany frontendu wymagają jeszcze wdrożenia aplikacji na Cloudflare.

## Czego potrzebuję od Ciebie

Nie wysyłaj tych wartości w czacie. Wpisz je samodzielnie w **Supabase → Edge Functions → Secrets**:

- `ZOHO_CLIENT_ID` — Client ID z Zoho API Console (Self Client),
- `ZOHO_CLIENT_SECRET` — Client Secret z tego samego Self Client,
- `ZOHO_REFRESH_TOKEN` — refresh token wygenerowany dla zakresów `ZohoMail.messages.CREATE,ZohoMail.accounts.READ`,
- `ZOHO_ACCOUNT_ID` — identyfikator konta Zoho Mail dla `kontakt@cortez-malarz.pl`.

Opcjonalnie:

- `MAIL_FROM` — domyślnie `kontakt@cortez-malarz.pl`,
- `MAIL_TO` — główny adres galerii dla formularza i powiadomień o rezerwacjach (np. `kontakt@cortez-malarz.pl`),
- `MAIL_CC` — opcjonalne dodatkowe adresy kopii, oddzielone przecinkami (np. `twoj-adres@example.com`),
- `ZOHO_ACCOUNTS_BASE` — domyślnie `https://accounts.zoho.eu` (Twoja domena używa Zoho EU),
- `ZOHO_MAIL_BASE` — domyślnie `https://mail.zoho.eu`,
- `SITE_URL` — np. `https://cortez-malarz.pl`, używane w linkach do panelu i dzieł,
- `MAIL_RATE_SALT` — dowolny długi ciąg do hashowania limitów wysyłki,
- `BANK_RECIPIENT`, `BANK_ACCOUNT`, `BANK_TRANSFER_TITLE_PREFIX` — dane do przelewu. Dopóki ich nie ustawisz, potwierdzenie nie podaje nieprawdziwych danych, tylko informuje, że prześlemy je osobno.

Adres `kontakt@cortez-malarz.pl` musi być kontem lub zatwierdzonym aliasem w Zoho, z którego wolno wysyłać przez API.

## Konfiguracja Zoho (Self Client, EU)

1. Wejdź na `https://api-console.zoho.eu` (dla domeny `cortez-malarz.pl` używającej Zoho EU).
2. Utwórz **Self Client** i skopiuj Client ID oraz Client Secret.
3. W zakładce **Generate Code** wpisz zakresy:
   `ZohoMail.messages.CREATE,ZohoMail.accounts.READ`
4. Ustaw krótki czas ważności kodu (np. 10 minut), utwórz kod i od razu wymień go na tokeny:

   ```powershell
   $clientId = "..."
   $clientSecret = "..."
   $code = "..."
   $uri = "https://accounts.zoho.eu/oauth/v2/token?grant_type=authorization_code&client_id=$clientId&client_secret=$clientSecret&code=$code"
   Invoke-RestMethod -Method Post -Uri $uri
   ```

5. Z odpowiedzi zapisz `refresh_token`. `access_token` jest krótkotrwały i nie jest potrzebny jako sekret.
6. Pobierz `accountId`:

   ```powershell
   $accessToken = "..."
   Invoke-RestMethod -Uri "https://mail.zoho.eu/api/accounts" -Headers @{ Authorization = "Zoho-oauthtoken $accessToken" }
   ```

   Jeśli odpowiedź zawiera kilka kont, wybierz konto, którego adresem jest `kontakt@cortez-malarz.pl`.

## Wdrożenie

Migracja `202612020001_mail_delivery.sql` dodaje limity wysyłki i znaczniki idempotencji rezerwacji. Po jej zastosowaniu wdróż funkcję:

```powershell
supabase functions deploy mail --use-api --no-verify-jwt
```

Funkcja sprawdza dane, limity i autoryzację rezerwacji. Nie wymaga hasła do skrzynki. `verify_jwt` jest wyłączone, ponieważ formularz kontaktowy jest publiczny; funkcja sama stosuje limity i walidację.

## Jak to działa

- **Kontakt** — wysyła wiadomość na `MAIL_TO` i kopię na `MAIL_CC`, a nadawca otrzymuje automatyczne potwierdzenie z kopią treści. Limit: 5 wiadomości na godzinę i 20 dziennie dla adresu e-mail oraz 12 na godzinę i 40 dziennie dla adresu IP.
- **Zapytanie o obraz** — wysyła tytuł, wymiary i opcjonalny link do dzieła na `MAIL_TO` i `MAIL_CC`; nadawca otrzymuje potwierdzenie. Obowiązuje limit 5 zapytań na godzinę i 20 dziennie dla adresu e-mail.
- **Rezerwacja** — zapisuje rezerwację w bazie, wysyła kupującemu potwierdzenie w jego języku oraz powiadomienie do galerii na `MAIL_TO` i `MAIL_CC`. Znaczniki w `artwork_reservations` zapobiegają podwójnej wysyłce. Jeśli wysyłka się nie uda, znacznik jest cofany, a użytkownik widzi możliwość wysłania wiadomości ręcznie.
- **Przypomnienie o rezerwacji** — codziennie o 09:00 czasu `Europe/Warsaw` zadanie `artwork-reservation-reminder` wysyła kupującemu przypomnienie, gdy rezerwacja wygasa w ciągu 3 dni. Kolumna `reminder_sent_at` zapobiega powtórzeniu. Wymaga `MAIL_CRON_SECRET` oraz sekretów Vault `reservation_reminder_url` i `reservation_reminder_secret`; szablon uruchomienia znajduje się w `supabase/operations/enable-reservation-reminder-cron.sql`.
- Potwierdzenia nie są wysyłane na adresy własne galerii ani na typowe adresy `no-reply`, `mailer-daemon` i `postmaster`.
- **Dane przelewu** — pojawią się w potwierdzeniu dopiero po ustawieniu `BANK_RECIPIENT` i `BANK_ACCOUNT`. Do tego czasu wiadomość mówi, że dane prześlemy osobno.

## Test

Po ustawieniu sekretów wyślij formularz kontaktowy. Oczekiwany wynik: wiadomość na `kontakt@cortez-malarz.pl` i komunikat o wysłaniu. Następnie wykonaj testową rezerwację i sprawdź oba adresy. Nie testuj na prawdziwym dziele, jeśli nie chcesz zmieniać jego statusu.

Błędy wysyłki są logowane w **Supabase → Edge Functions → mail → Logs** bez ujawniania tokenów. Jeśli Zoho zwróci błąd uwierzytelniania, najczęściej wygasł refresh token albo `MAIL_FROM` nie jest zatwierdzonym adresem konta.
