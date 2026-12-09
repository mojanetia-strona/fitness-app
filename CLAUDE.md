# Żelazny Dziennik (trening.ldesk.pl): mapa dla Claude

Apka treningowa i dietetyczna Łukasza (trening, waga, pomiary, dieta, catering KV, sen, cardio, badania). Jeden użytkownik.
Czytaj ten plik zamiast przeszukiwać repo. Po zmianie czegoś trwałego (migracja, ustawienie, połączenie) zaktualizuj go w tym samym commicie.

## Podstawy
- `index.html` = cała apka (PWA, dane najpierw na telefonie, kolejka zmian). Ten sam plik działa na GitHub Pages (stara kopia, po przenosinach sama przechodzi na nowy adres) i na serwerze.
- Serwer (09.12.2026): Next.js 16 + MySQL na Hostingerze (konto u408806291, jak Finanse i Notatki), adres trening.ldesk.pl, auto-deploy po pushu do `main`. Live check: `GET /api/health` → `{version}`. DNS w Cloudflare (A `trening`, z proxy).
- `scripts/statyczne.mjs` przed buildem kopiuje apkę do `public/` (folder w .gitignore); service worker wydawany pod `/sw` (Cloudflare trzyma pliki .js tydzień). Przy zmianie apki podbić `VERSION` w `sw.js`.
- Zmienne: `DATABASE_URL`, `NOTIFY_WEBHOOK` (Make 8159623, mail). Nowe urządzenie: w Ustawieniach „Wyślij kod na mój mail” (`/api/polacz`, kod na glowadzkilukasz@gmail.com). Klucze szyfrowania w `~/.trening-keys` (same się tworzą), most ldesk `lib/most.js` (wspólny z crm i note).
- Migracje: `lib/migrations.js`. **Ostatnia: `001_poczatek`. Następna wolna: `002`.** Tabele = zakładki dawnego arkusza.
- Przed pushem `git pull --rebase`. Commity po polsku, krótko. Sekrety nigdy w repo.

## API (`app/api/gs`): zgodne 1:1 z dawnym Apps Script
- `GET ?action=ping|pull|diet|snapshot&token=`, `POST {token, items:[{qid,type,data}]}` (typy jak `handle_` w Kod.gs), `POST {action: ean|estimate|labsScan}`. Token = token apki (ten sam co w Apps Script, sprawdzony przy przenosinach).
- Przenosiny: przycisk w Ustawieniach starej apki → `POST /api/przenies {url, token, snapshot}` → import całej historii z arkusza (`importuj` w `lib/arkusz.js`) i stan telefonu (`snapshot`), potem apka otwiera trening.ldesk.pl z kodem `#zd=`.

## Catering Kuchnia Vikinga (`lib/catering.js`, 09.12.2026, zamiast Make 8119069)
- Panel klienta KV (panel.kuchniavikinga.pl, API jak w przeglądarce: XSRF z `/api/open/feature-flags`, logowanie, `order/active-ids`, `order/{id}`, `menus/delivery/{id}/new`), menu od dziś do +7 dni → `catering` (odhaczone „nie zjedzone” zostają) + lustro do arkusza.
- Dane logowania wpisuje Łukasz w apce: Ustawienia → Catering (`kv_email`, `kv_haslo` szyfrowane). Codziennie od 6:17 z tła (`kv_dzien`) i „Pobierz teraz”.
- Błąd: mail na glowadzkilukasz@gmail.com (NOTIFY_WEBHOOK) + zadanie „Naprawić: catering KV” w Notatkach (lista dom), raz dziennie; udany przebieg je odhacza.

## Okres przejściowy (`lib/arkusz.js`)
- Apps Script „Sterowanie domem i Żelazny Dziennik” (repo `apps-script/`, arkusz 1K0V9Jowkb7Iphea_lOn63BTfNeWy8-y5X9LCXxiI-bA) dalej prowadzi arkusz:
  - lustro: każda zmiana z apki idzie też do arkusza (tabela `lustro`, ponowienia), bo arkusz czytają raport niedzielny, zadanie Claude „Raport trenera” i dom,
  - z arkusza co ok. 4 min (tło) wraca sen i kroki ze Skrótów i z ładowarki, waga z wagi, wejścia na siłownię, badania (`zArkusza`); usunięte w apce nie wracają (`usuniete`),
  - EAN, szacowanie AI i badania z Dysku na razie przez Apps Script (klucz Claude i Dysk są tam).
- Tło: Notatki przy swoim `/api/v1/tlo` budzą `POST /api/v1/tlo` (most).
- Inne akcje GET (Skróty: daily, gym, phone; dom) serwer przekazuje do Apps Script, więc adres serwera może zastąpić adres skryptu.

## Do zrobienia (plan: projekt Dom, claude/plan-wyjscia-z-apps-script.md)
Raport niedzielny, EAN i AI, badania z Dysku, Raport trenera przez API, potem koniec lustra i arkusza.
