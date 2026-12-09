# Żelazny Dziennik (trening.ldesk.pl): mapa dla Claude

Apka treningowa i dietetyczna Łukasza (trening, waga, pomiary, dieta, catering KV, sen, cardio, badania). Jeden użytkownik.
Czytaj ten plik zamiast przeszukiwać repo. Po zmianie czegoś trwałego (migracja, ustawienie, połączenie) zaktualizuj go w tym samym commicie.

## Podstawy
- `index.html` = cała apka (PWA, dane najpierw na telefonie, kolejka zmian). Ten sam plik działa na GitHub Pages (stara kopia, po przenosinach sama przechodzi na nowy adres) i na serwerze.
- Serwer (09.12.2026): Next.js 16 + MySQL na Hostingerze (konto u408806291, jak Finanse i Notatki), adres trening.ldesk.pl, auto-deploy po pushu do `main`. Live check: `GET /api/health` → `{version}`. DNS w Cloudflare (A `trening`, z proxy).
- `scripts/statyczne.mjs` przed buildem kopiuje apkę do `public/` (folder w .gitignore); service worker wydawany pod `/sw` (Cloudflare trzyma pliki .js tydzień). Przy zmianie apki podbić `VERSION` w `sw.js`.
- Zmienne: `DATABASE_URL`, `NOTIFY_WEBHOOK` (Make 8159623, mail). Nowe urządzenie: w Ustawieniach „Wyślij kod na mój mail” (`/api/polacz`, kod na glowadzkilukasz@gmail.com). Klucze szyfrowania w `~/.trening-keys` (same się tworzą), most ldesk `lib/most.js` (wspólny z crm i note).
- Migracje: `lib/migrations.js`. **Ostatnia: `006_wybudzenia`. Następna wolna: `007`.** Tabele = zakładki dawnego arkusza.
- Przed pushem `git pull --rebase`. Commity po polsku, krótko. Sekrety nigdy w repo.

## API (`app/api/gs`): zgodne 1:1 z dawnym Apps Script
- `GET ?action=ping|pull|diet|snapshot&token=`, `POST {token, items:[{qid,type,data}]}` (typy jak `handle_` w Kod.gs), `POST {action: ean|estimate|labsScan|labsUpload}`. Token = token apki (ten sam co w Apps Script, sprawdzony przy przenosinach).
- Przenosiny: przycisk w Ustawieniach starej apki → `POST /api/przenies {url, token, snapshot}` → import całej historii z arkusza (`importuj` w `lib/arkusz.js`) i stan telefonu (`snapshot`), potem apka otwiera trening.ldesk.pl z kodem `#zd=`.

## Catering Kuchnia Vikinga (`lib/catering.js`, 09.12.2026, zamiast Make 8119069)
- Panel klienta KV (panel.kuchniavikinga.pl, API jak w przeglądarce: XSRF z `/api/open/feature-flags`, logowanie, `order/active-ids`, `order/{id}`, `menus/delivery/{id}/new`), menu od dziś do +7 dni → `catering` (odhaczone „nie zjedzone” zostają) + lustro do arkusza.
- Dane logowania wpisuje Łukasz w apce: Ustawienia → Catering (`kv_email`, `kv_haslo` szyfrowane). Codziennie od 6:17 z tła (`kv_dzien`) i „Pobierz teraz”.
- Błąd: mail na glowadzkilukasz@gmail.com (NOTIFY_WEBHOOK) + zadanie „Naprawić: catering KV” w Notatkach (lista dom), raz dziennie; udany przebieg je odhacza.

## Raport niedzielny (`lib/raport.js`, 09.12.2026, zamiast sendWeeklyReport w Apps Script)
- Mail w niedzielę od 21:00 z tła na glowadzkilukasz@gmail.com (NOTIFY_WEBHOOK, pole `nadawca` = „Żelazny Dziennik”), wygląd i liczby 1:1 z `reportHtml_`/`weekStats_` w Kod.gs. Tylko gdy `raport_wl` = 1, raz na tydzień (`raport_wyslany` = poniedziałek). Do 5 prób, potem zadanie „Naprawić: raport niedzielny” w Notatkach.
- Komentarz trenera: tabela `raporty` (tydzien = poniedziałek), zapisuje go zadanie Claude „Raport trenera (niedziela, aplikacja)” (trig_01Qa4NrRZJs5FjpB6Egk89X3, niedziela 19:33) przez łącznik. Stare zadanie do arkusza (trig_01TMM8csdMqdcd2KyjyQqsEe) i `sendWeeklyReport` w Apps Script (`return` na początku) wyłączone 09.12.2026, kasowanie po tygodniu za zgodą.
- Apka → Ustawienia → Raport niedzielny: stan, „Wyślij podgląd na mail”, włącz/wyłącz, „Kopiuj adres łącznika Claude” (GET `?action=raport`, POST `raportPodglad`, `raportWl`).

## Łącznik Claude (`app/api/mcp`, MCP przez HTTP, wzór: crm /api/mcp/dane)
- Adres `https://trening.ldesk.pl/api/mcp?klucz=…` (klucz `mcp_key` w settings, tworzy się sam, `lib/lacznik.js`). Narzędzia: `tydzien`, `dane_opis`, `dane_sql` (tylko odczyt, bez settings/errors/lustro/usuniete), `raport_zapisz`, `raport_podglad`, `raport_wysylka`.

## Claude na serwerze (`lib/claude.js`, 09.12.2026, zamiast estimate_/eanLookup_ w Kod.gs)
- Klucz API wpisuje Łukasz w apce: Ustawienia → Claude (`claude_key` szyfrowany, test „banan 120 g” przed zapisem, zły klucz nie nadpisuje dobrego), model `claude_model` (domyślnie claude-sonnet-5-5 jak w Apps Script). GET `?action=claude`, POST `claudeZapisz`.
- Z kluczem: `estimate` (posiłek ze słów, ten sam prompt i narzędzie) i `ean` (produkty w bazie → Open Food Facts → Claude z wyszukiwarką, zapis do `produkty`) idą przez serwer. Bez klucza dalej przez Apps Script.

## Badania krwi (`lib/badania.js`, 09.12.2026, decyzja Łukasza: wgrywanie w apce zamiast folderu na Dysku)
- Apka → Badania → „Dodaj wyniki (zdjęcie lub PDF)”: zdjęcia zmniejszane w telefonie do 2000 px, PDF do 20 MB, do 5 plików naraz → POST `labsUpload {pliki:[{nazwa, typ, dane}]}` → Claude (prompt i narzędzie 1:1 z labExtract_) → `badania`, `badania_opis`, oryginał w `badania_pliki` (łącznik go nie pokazuje). Wymaga klucza Claude.
- Od pierwszego wgrania `badania_serwer` = 1: `zArkusza` już nie nadpisuje badań z arkusza. Folder na Dysku i labsScan w Apps Script nieużywane (stara kopia apki z GitHub Pages dalej je ma).

## Okres przejściowy (`lib/arkusz.js`)
- Arkusz 1K0V9Jowkb7Iphea_lOn63BTfNeWy8-y5X9LCXxiI-bA to od 09.12.2026 archiwum: **lustro wyłączone** (`lustro_wyl` = 1, migracja 005; tabela `lustro` i `wyslijLustro` zostają, ustawienie na 0 = wraca kopia zmian). Apps Script „Sterowanie domem i Żelazny Dziennik” (repo `apps-script/`) dalej wpisuje tam to, co przychodzi z domu:
  - z arkusza co ok. 4 min (tło, `zArkusza`) wraca sen i kroki ze Skrótów i z ładowarki, waga z wagi, wejścia na siłownię; bez lustra tylko dopisuje (`scalDzienne` przez upsertDaily: ręczne wpisy z apki wygrywają; waga INSERT IGNORE), catering, jedzenie i badania z arkusza już nie wracają; usunięte w apce nie wracają (`usuniete`),
  - do przepięcia przy przenosinach domu: Skróty (daily, gym), waga i ładowarka mają pisać prosto do serwera, wtedy koniec `zArkusza`,
  - EAN, szacowanie AI i badania przez serwer, gdy jest klucz Claude (bez klucza EAN i AI jeszcze przez Apps Script).
- Tło: Notatki przy swoim `/api/v1/tlo` budzą `POST /api/v1/tlo` (most).
- Inne akcje GET (Skróty: daily, gym, phone; dom) serwer przekazuje do Apps Script, więc adres serwera może zastąpić adres skryptu.

## Serwer domu (dom.ldesk.pl, 09.12.2026)
- Repo `dom-panel`: płytka, Skróty iPhone'a i panel mówią do niego zamiast do Apps Script. Dane treningowe wpisuje tu przez most: POST `/api/v1/dom` {typ: waga (pierwsze ważenie dnia, INSERT IGNORE) | dzienne (sen, kroki, położył/wstał, src; kg = nadpisuje) | silownia (t, e, g; usun = przejazd obok) | noc (data, wybudzenia, opis: pobudki w nocy → `codziennie.wybudzenia`, w apce Waga → Sen: średnia z 7 dni i godziny przy dniach)}.
- Apps Script `Panel.gs` → `domBridge_` (`?action=dom&op=…`): most dla serwera domu (Spotify, budziki z kalendarza, polecenia z zakładki Panel, eksport, wyłączenie strażnika).

## Do zrobienia (plan: projekt Dom, claude/plan-wyjscia-z-apps-script.md)
Panel domu (repo dom-panel) na własny serwer; przy okazji Skróty, waga i ładowarka prosto do trening.ldesk.pl (koniec `zArkusza`).
