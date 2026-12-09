# Fahrtkostenabrechnung SV Gommersheim Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Handy-Web-App, in der jeder Spieler der 1. Mannschaft Spiele (von fussball.de) und Trainings (Di/Do) eines Monats anhakt und eine Excel-Fahrtkostenabrechnung im Layout der Vereinsvorlage herunterlädt.

**Architecture:** Eine GitHub Action führt täglich ein Python-Skript aus, das den Spielplan von fussball.de liest und als `data/spiele-<saison>.json` committet. Eine statische Web-App (Vanilla-JS-ES-Module, ohne Build) auf GitHub Pages lädt diese Dateien, berechnet km über Nominatim + OSRM, speichert alles Persönliche in `localStorage` und erzeugt die `.xlsx` mit ExcelJS im Browser.

**Tech Stack:** Python 3.12 + requests + beautifulsoup4 + pytest (Scraper); HTML/CSS/JS-ES-Module, ExcelJS (vendored Browser-Build), Node 22 `node --test` (JS-Tests); GitHub Actions, GitHub Pages.

**Spec:** `docs/superpowers/specs/2026-12-09-fahrtkostenabrechnung-design.md`

## Global Constraints

- Team-URL: `https://www.fussball.de/mannschaft/sv-gommersheim-sv-1945-gommersheim-suedwest/-/saison/2627/team-id/011MIBO2CG000000VTVG0001VTR8C1K7`. Team-ID und Heim-Sportplatz stehen nur in `config.json`, Saison wird aus dem Datum abgeleitet.
- Keine personenbezogenen Daten im Repo: kein Spielername, keine Adresse, das Beispiel-PDF wird nicht eingecheckt. Testdaten verwenden „Max Muster“.
- Trainingstage: Dienstag und Donnerstag (`config.json`: `"trainingstage": [2, 4]`, JS-`getDay()`-Zählung).
- km: einfache Strecke, `max(1, round(meter / 1000))`.
- Nichts ist vorab angehakt. Abgesagte Spiele sind sichtbar, aber nicht anhakbar.
- „Betrag“ bleibt in der Excel leer.
- Keine CDNs zur Laufzeit. ExcelJS liegt unter `vendor/`.
- Nominatim: höchstens 1 Anfrage/s, jedes Ergebnis wird gecacht. OSRM: `https://router.project-osrm.org/route/v1/driving/`.
- Oberflächentexte auf Deutsch, ohne Gendern.
- Die heutige Heim-Sportplatz-Adresse ist nicht verifiziert. In `config.json` steht `"adresse": "Gommersheim"` (Ortsmitte), bis der Nutzer die echte Adresse liefert. Keine Straße erfinden.

## Review Focus

1. **Monat mit mehr als 21 Fahrten.** Es werden zusätzliche Zeilen eingefügt, und „Kilometer gesamt“ summiert alle Zeilen. Test in Task 4.
2. **Ort nicht gefunden bzw. OSRM nicht erreichbar.** Das km-Feld bleibt leer und wird rot markiert. Der Export ist gesperrt, solange eine angehakte Fahrt keine km hat, und eine Meldung nennt die Zeile. Test in Task 3 (`berechneKm` gibt `null` zurück) und Task 5 (`exportBereit`).
3. **fussball.de liefert Fehler oder 0 Spiele.** Die alte Datei bleibt unverändert, und das Skript endet mit Exit-Code ≠ 0. Test in Task 1.
4. **Monat ohne Saison-Datei** (z. B. Juni 2026, bevor eine `spiele-2526.json` existiert). Die App zeigt nur Trainings plus den Hinweis „Kein Spielplan für diesen Monat vorhanden“. Test in Task 5.
5. **Umlaute und Leerzeichen im Namen bzw. Ort** („Jürgen Möller“, „Schöntal“). Die Excel behält die Umlaute, der Dateiname wird bereinigt (`Fahrtkosten_2026-08_Juergen_Moeller.xlsx`). Test in Task 4.

---

## File Structure

```
config.json                         Team-ID, Trainingstage, Heim-Sportplatz
data/index.json                     {"saisons": ["2627", ...]}
data/spiele-<saison>.json           Spielplan je Saison (von Action geschrieben)
scraper/season.py                   Saison aus Datum
scraper/parse.py                    HTML → Spiel-Dicts (reine Funktionen)
scraper/fetch.py                    HTTP + Schreiben der JSON-Dateien (CLI)
scraper/requirements.txt
tests/scraper/fixtures/*.html       echte, gespeicherte fussball.de-Seiten
tests/scraper/test_*.py
.github/workflows/spielplan.yml     täglicher Abruf + Commit
.github/workflows/tests.yml         pytest + node --test bei Push
index.html, manifest.webmanifest, icon.svg, css/app.css
js/dates.js                         Trainingsdaten, Saison, Datums-Labels
js/km.js                            Geocoding, Routing, Rundung, Cache
js/excel.js                         Workbook im Vorlagen-Layout
js/eintraege.js                     Monatsliste aus Spielen+Trainings+manuell, Export-Prüfung
js/storage.js                       localStorage-Wrapper
js/app.js                           UI-Verdrahtung
vendor/exceljs.min.js               aus node_modules kopiert
package.json                        devDependency exceljs, Script "test"
tests/js/*.test.mjs
README.md                           Anleitung für Spieler + Admin
```

## Datenschema (von Task 1 erzeugt, von Task 5 gelesen)

```json
{
  "saison": "2627",
  "stand": "2026-12-09T03:00:00Z",
  "team_id": "011MIBO2CG000000VTVG0001VTR8C1K7",
  "spiele": [
    {
      "id": "string (fussball.de Spiel-ID)",
      "datum": "2026-08-02",
      "uhrzeit": "15:00",
      "wettbewerb": "Meisterschaft",
      "heim": false,
      "gegner": "SV Schöntal",
      "spielstaette": { "name": "Sportplatz …", "adresse": "Straße Nr, PLZ Ort", "ort": "Schöntal" },
      "status": "ok"
    }
  ]
}
```

`status` ∈ `"ok" | "abgesagt" | "verlegt"`. Bei Heimspielen darf `spielstaette` `null` sein. Die App nutzt dann `config.heim_sportplatz`.

---

### Task 0: Zugang zu fussball.de und echte Beispielseiten

**Files:**
- Create: `tests/scraper/fixtures/team.html`, `tests/scraper/fixtures/matchplan.html` (Ajax-Fragment, falls die Seite nachlädt), `tests/scraper/fixtures/spiel_auswaerts.html`, `tests/scraper/fixtures/spiel_abgesagt.html` (falls in der Saison vorhanden)
- Create: `tests/scraper/fixtures/NOTES.md`: welche URL welche Datei ist und wie der Spielplan nachgeladen wird

- [ ] **Step 1:** Prüfen, ob `curl -sI https://www.fussball.de/` funktioniert. Falls der Proxy mit 403 blockiert, per `get_environment` und `update_environment` den Host `www.fussball.de` (genau diesen) beantragen und auf die Bestätigung des Nutzers warten.
- [ ] **Step 2:** Die Team-Seite laden, in den Netzwerk-/HTML-Quellen die URL des Spielplan-Fragments (`ajax.team.matchplan…`) finden und die Fixtures speichern. Zusätzlich eine Spielseite eines Auswärtsspiels speichern (für die Spielstätten-Adresse).
- [ ] **Step 3:** In `NOTES.md` die URL-Muster festhalten (mit `{team_id}` und `{saison}` als Platzhalter).
- [ ] **Step 4:** Commit `test: fussball.de-Fixtures`.

Ist fussball.de nicht freigegeben: stoppen und dem Nutzer melden. Tasks 3 bis 6 können vorgezogen werden.

### Task 1: Scraper (Python)

**Files:**
- Create: `config.json`, `scraper/season.py`, `scraper/parse.py`, `scraper/fetch.py`, `scraper/requirements.txt` (`requests`, `beautifulsoup4`, `pytest`)
- Test: `tests/scraper/test_season.py`, `tests/scraper/test_parse.py`, `tests/scraper/test_fetch.py`

**Interfaces:**
- Produces: `season_for(d: date) -> str` (`"2627"` für 2026-08-15, `"2526"` für 2026-06-30), `seasons_to_fetch(today: date) -> list[str]` (Juli und August: `[aktuelle, vorherige]`, sonst `[aktuelle]`), `parse_matchplan(html: str) -> list[dict]` (Schema-Felder außer `spielstaette.adresse` und `spielstaette.ort`, dazu `spiel_url`), `parse_venue(html: str) -> dict` (`{name, adresse, ort}`), CLI `python -m scraper.fetch` → schreibt `data/spiele-<s>.json` und `data/index.json`, Exit 0/1.
- `config.json`:
  ```json
  {"team_id": "011MIBO2CG000000VTVG0001VTR8C1K7",
   "team_slug": "sv-gommersheim-sv-1945-gommersheim-suedwest",
   "trainingstage": [2, 4],
   "heim_sportplatz": {"name": "Sportplatz Gommersheim", "adresse": "Gommersheim", "ort": "Gommersheim"}}
  ```

- [ ] **Step 1: Failing tests schreiben**
  - `test_season_for`: Grenzen 2026-06-30 → `"2526"`, 2026-07-01 → `"2627"`, 2027-01-10 → `"2627"`.
  - `test_seasons_to_fetch`: 2026-08-31 → `["2627","2526"]`, 2026-09-01 → `["2627"]`.
  - `test_parse_matchplan_fixture`: Aus `matchplan.html` kommt eine Liste mit mehr als 0 Einträgen. Jedes `datum` passt auf `^\d{4}-\d{2}-\d{2}$`, `heim` ist bool, `gegner` ist nicht leer und nicht „SV Gommersheim“. Ein konkretes, im Fixture abgelesenes Spiel wird mit allen Feldern exakt geprüft.
  - `test_parse_venue_fixture`: `ort` ist der im Fixture stehende Ortsname, `adresse` enthält eine PLZ (`\d{5}`).
  - `test_fetch_keeps_old_file_on_empty` (mit gemocktem `requests.get`, der eine Seite ohne Spiele liefert): Die vorhandene `spiele-2627.json` bleibt byte-gleich, und `main()` gibt `1` zurück.
  - `test_fetch_keeps_old_file_on_http_error`: Bei Status 500 gilt dasselbe.
  - `test_fetch_writes_sorted_and_index` (Mock liefert Fixtures): Die Datei ist nach `datum`, `uhrzeit` sortiert, `index.json` enthält `"2627"`, und vorhandene alte Saisons bleiben in `index.json`.
  - `test_fetch_no_rewrite_if_unchanged`: Ändern sich nur die Spiele nicht, wird die Datei nicht neu geschrieben, auch `stand` bleibt gleich. So entsteht kein Commit-Rauschen.
- [ ] **Step 2:** `python -m pytest tests/scraper -q` → FAIL (Module fehlen).
- [ ] **Step 3:** Implementieren. Den Venue-Abruf pro Auswärtsspiel nur einmal je `spiel_url` machen, mit `time.sleep(1)` zwischen den Anfragen und einem eigenen generischen `User-Agent` („SVG-Fahrtkosten-Bot“). Status aus den Markierungen im Fixture ableiten (abgesagt/verlegt). Ist keine Markierung erkennbar: `"ok"`.
- [ ] **Step 4:** `python -m pytest tests/scraper -q` → PASS.
- [ ] **Step 5:** Live-Lauf `python -m scraper.fetch`. Die erzeugte `data/spiele-2627.json` stichprobenartig gegen fussball.de prüfen und committen.
- [ ] **Step 6:** Commit `feat: Spielplan-Scraper`.

### Task 2: GitHub-Workflows

**Files:**
- Create: `.github/workflows/spielplan.yml`, `.github/workflows/tests.yml`

- [ ] **Step 1:** `spielplan.yml`: `schedule: cron "17 3 * * *"` + `workflow_dispatch`, `permissions: contents: write`, Python 3.12, `pip install -r scraper/requirements.txt`, `python -m scraper.fetch`. Ist `git status --porcelain data/` nicht leer, committet der Workflow als `github-actions[bot]` mit der Nachricht `chore: Spielplan aktualisiert` und pusht. Schlägt das Skript fehl, schlägt der Job fehl, und GitHub schickt eine Mail.
- [ ] **Step 2:** `tests.yml`: bei Push und PR `pytest tests/scraper` und `npm ci && npm test`.
- [ ] **Step 3:** YAML lokal mit `python -c "import yaml,sys;[yaml.safe_load(open(f)) for f in sys.argv[1:]]" .github/workflows/*.yml` prüfen → keine Ausgabe.
- [ ] **Step 4:** Commit `ci: täglicher Spielplan-Abruf und Tests`.

### Task 3: Datums- und km-Logik (JS)

**Files:**
- Create: `package.json` (`"type": "module"`, `"scripts": {"test": "node --test tests/js/"}`, devDependency `exceljs`), `js/dates.js`, `js/km.js`, `js/storage.js`
- Test: `tests/js/dates.test.mjs`, `tests/js/km.test.mjs`

**Interfaces:**
- Produces (`js/dates.js`):
  - `trainingsTage(jahr: number, monat: number /*1-12*/, wochentage: number[]) -> string[]` (ISO-Datum)
  - `saisonFuer(isoDatum: string) -> string` (gleiche Regel wie Python)
  - `saisonsFuerMonat(jahr, monat) -> string[]` (eine Saison, Juni → `"2526"`, Juli → `"2627"`)
  - `datumLabel(isoDatum) -> string` → `"2/ Aug./"`
  - `monatLabel(jahr, monat) -> string` → `"August 26"`
  - Monatskürzel: `Jan., Feb., März, Apr., Mai, Juni, Juli, Aug., Sep., Okt., Nov., Dez.`
- Produces (`js/km.js`):
  - `rundeKm(meter: number) -> number` = `max(1, round(meter/1000))`
  - `async geocode(query: string, {fetchFn, cache}) -> {lat, lon} | null` (Nominatim `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=de&q=…`, gedrosselt auf 1 Anfrage/s, Cache-Key `geo:<query>`)
  - `async routeMeter(von, nach, {fetchFn}) -> number | null` (OSRM, `routes[0].distance`)
  - `async berechneKm(vonQuery: string, nachQuery: string, deps) -> number | null`: nutzt zuerst die Korrektur `override:<nachQuery>`, dann den Cache `km:<von>|<nach>`. Bei jedem Fehler `null`, keine Exception.
  - `setzeKorrektur(nachQuery, km, cache)`
- Produces (`js/storage.js`): `createStore(backend = localStorage) -> {get(key), set(key, value)}` mit JSON-Serialisierung. Dieses Objekt ist das `cache` oben.

- [ ] **Step 1: Failing tests**
  - `trainingsTage(2026, 8, [2,4])` → `["2026-08-04","2026-08-06","2026-08-11","2026-08-13","2026-08-18","2026-08-20","2026-08-25","2026-08-27"]` (deckt sich mit der Vorlage).
  - `datumLabel("2026-08-02") === "2/ Aug./"`, `monatLabel(2026, 8) === "August 26"`, `datumLabel("2026-03-05") === "5/ März/"`.
  - `saisonsFuerMonat(2026, 6)` → `["2526"]`, `(2026, 7)` → `["2627"]`.
  - `rundeKm(400) === 1`, `rundeKm(14600) === 15`, `rundeKm(0) === 1`.
  - `berechneKm` mit Fake-`fetchFn`: (a) Erfolg → gerundete km und Cache befüllt. (b) Beim zweiten Aufruf wird `fetchFn` nicht aufgerufen. (c) Nominatim liefert `[]` → `null`. (d) `fetchFn` wirft → `null`. (e) Vorhandene Korrektur → Korrekturwert ohne Fetch.
- [ ] **Step 2:** `npm install && npm test` → FAIL.
- [ ] **Step 3:** Implementieren. Datum-Arithmetik in UTC, damit es keine Sommerzeit-Fehler gibt.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: Datums- und km-Logik`.

### Task 4: Excel-Export

**Files:**
- Create: `js/excel.js`, `vendor/exceljs.min.js` (Kopie aus `node_modules/exceljs/dist/exceljs.min.js`, Version in README notieren)
- Test: `tests/js/excel.test.mjs`

**Interfaces:**
- Consumes: `datumLabel`, `monatLabel` (Task 3)
- Produces: `baueWorkbook(ExcelJS, {name, jahr, monat, zeilen}) -> Workbook` mit `zeilen: {datum: iso, von: string, nach: string, grund: "Spiel"|"Training"|"Sonstiges", km: number}[]` (sortiert übergeben), `dateiname(name, jahr, monat) -> string`, `async exportiere(ExcelJS, daten) -> Blob` (Browser).
- Layout (Blatt „Abrechnung“, Spalten A Datum, B:E Fahrt, F:G Grund, H KM):
  - A1:E1 „Fahrtkostenabrechnung“ (fett, 18 pt), F1:H1 „Monat:“ (fett, unterstrichen, zentriert), A2:E2 „Name: <name>“, F2:H2 `monatLabel` (fett, zentriert), Rahmen um A1:E2 und F1:H2.
  - Zeile 4: Kopf `Datum | Fahrt /von /nach | Grund | KM` (fett, Rahmen).
  - Ab Zeile 5: `max(21, zeilen.length)` Datenzeilen mit Rahmen. Fahrt = `${von}-${nach}`, zentriert.
  - Zwei Zeilen nach der letzten Datenzeile: F:G „Kilometer gesamt“ (fett), H = Formel `SUM(H5:H<letzte>)` mit `result` vorbelegt.
  - Vier Zeilen darunter F:G „Betrag“ (fett), H leer mit unterem Rahmen. Drei Zeilen darunter B „Betrag dankend erhalten“, in der Folgezeile D:H oberer Rahmen und F „Datum / Unterschrift“.
  - Seite A4 hoch, `fitToWidth: 1`.

- [ ] **Step 1: Failing tests** (ExcelJS in Node, Workbook in einen Buffer schreiben und wieder einlesen)
  - 13 Zeilen aus der Vorlage (Max Muster, Aug 2026): `A5 === "2/ Aug./"`, `B5 === "Gommersheim-Schöntal"`, `F5 === "Spiel"`, `H5 === 15`, Summenzelle `H27` hat die Formel `SUM(H5:H25)` und das Ergebnis `75`, `F2 === "August 26"`, `A2 === "Name: Max Muster"`.
  - 25 Zeilen → Datenzeilen 5 bis 29, Summenformel `SUM(H5:H29)`.
  - Die Betrag-Zelle neben „Betrag“ ist leer.
  - `dateiname("Jürgen Möller", 2026, 8) === "Fahrtkosten_2026-08_Juergen_Moeller.xlsx"`. Die Excel behält „Jürgen Möller“.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementieren. `baueWorkbook` bekommt ExcelJS als Parameter (Node-Import im Test, `window.ExcelJS` im Browser).
- [ ] **Step 4:** `npm test` → PASS. Zusätzlich eine Beispieldatei nach `/tmp/…` schreiben, mit `libreoffice --headless --convert-to pdf` rendern (falls vorhanden), als PNG ansehen und mit dem Layout der Vorlage vergleichen.
- [ ] **Step 5:** Commit `feat: Excel-Export im Vorlagen-Layout`.

### Task 5: Monatsliste und Export-Prüfung

**Files:**
- Create: `js/eintraege.js`
- Test: `tests/js/eintraege.test.mjs`

**Interfaces:**
- Consumes: `trainingsTage`, `saisonsFuerMonat` (Task 3), Schema aus Task 1
- Produces:
  - `monatsEintraege({jahr, monat, spiele: Spiel[], config, manuell: Manuell[]}) -> Eintrag[]`, wobei `Eintrag = {key, datum, uhrzeit?, grund, titel, ziel: {ort, query}, abgesagt: bool, quelle: "spiel"|"training"|"manuell"}`. Sortiert nach Datum und Uhrzeit. `key` ist stabil (`spiel:<id>`, `training:<datum>`, `manuell:<uuid>`). Heimspiel und Training: `ziel` = `config.heim_sportplatz`. Auswärts: `ziel` = `spielstaette` (Query = `adresse`, sonst `ort`). Ist `status` `"abgesagt"`, wird `abgesagt` true.
  - `exportBereit(eintraege, haken: Set<string>, kmMap: Record<key, number|null>) -> {ok: true} | {ok: false, fehlt: Eintrag[]}`
  - `async ladeSpiele(jahr, monat, fetchFn) -> {spiele: Spiel[], stand: string|null, fehlt: bool}`: lädt `data/index.json` und die Saison-Dateien aus `saisonsFuerMonat`. Fehlt eine Datei oder ist sie nicht im Index: `{spiele: [], stand: null, fehlt: true}`.

- [ ] **Step 1: Failing tests**
  - August 2026 mit 2 Fixture-Spielen (eines heim, eines auswärts) → 8 Trainings + 2 Spiele, sortiert. Das Heimspiel-Ziel ist `"Gommersheim"`, das Auswärts-Ziel ist der Ort aus `spielstaette`.
  - Ein abgesagtes Spiel hat `abgesagt: true`.
  - Ein manueller Eintrag erscheint am richtigen Datum.
  - `exportBereit`: Ein angehakter Eintrag mit `km: null` → `ok: false`, und `fehlt` enthält ihn. Ein nicht angehakter Eintrag mit `null` → `ok: true`.
  - `ladeSpiele(2026, 6, fakeFetch)` mit einem Index, der nur `["2627"]` enthält → `fehlt: true`.
- [ ] **Step 2:** `npm test` → FAIL. **Step 3:** implementieren. **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: Monatsliste und Export-Prüfung`.

### Task 6: Oberfläche (Web-App)

**Files:**
- Create: `index.html`, `css/app.css`, `js/app.js`, `manifest.webmanifest`, `icon.svg`

**Interfaces:**
- Consumes: alles aus Tasks 3 bis 5. `config.json` wird per `fetch` geladen.
- localStorage-Keys: `einstellungen` = `{name, ort, strasse?}`, `haken:<YYYY-MM>` = `string[]`, `manuell:<YYYY-MM>` = `Manuell[]`. Dazu die Cache-Keys aus Task 3.

- [ ] **Step 1:** Erster Start ohne `einstellungen`: Formular mit Name, Ort (Pflicht) und Straße + Hausnummer (optional, Hinweis: „Optional – genauer, wird für die km-Berechnung an OpenStreetMap gesendet. Gespeichert wird nur auf diesem Handy.“). Beim Speichern `geocode`. Wird der Ort nicht gefunden, erscheint eine Fehlermeldung, und der Spieler kann ihn ändern. Wird er gefunden, wird der gefundene Ort angezeigt. Die Einstellungen sind später über ein Zahnrad erreichbar.
- [ ] **Step 2:** Monatsansicht wie die Skizze im Spec: Monat vor/zurück (Start: Vormonat, solange heute ≤ 10. des Monats, sonst aktueller Monat), Liste mit Checkbox, Wochentag, Datum, Grund, Ziel und km-Feld (antippbar, Zahl-Eingabe → `setzeKorrektur`). Abgesagte Spiele erscheinen durchgestrichen und deaktiviert. Fehlende km werden rot markiert. Unten stehen die Summe der angehakten km, „+ Fahrt hinzufügen“ (Dialog: Datum im Monat, Ziel, Grund) mit Löschmöglichkeit für manuelle Fahrten, „Spielplan-Stand: <stand>“ bzw. der Hinweis aus Review Focus 4 und „Excel herunterladen“.
- [ ] **Step 3:** km werden für alle Einträge nacheinander berechnet (Drossel aus Task 3), und die Liste wird schrittweise aktualisiert.
- [ ] **Step 4:** Export: Ist `exportBereit` nicht ok, erscheint eine Meldung mit den Daten der fehlenden Zeilen. Ist es ok, wird `exportiere` aufgerufen. Wenn `navigator.canShare({files})` geht, öffnet sich der Teilen-Dialog, sonst ein Download über `<a download>`. `von` = `einstellungen.ort`, `nach` = `ziel.ort`.
- [ ] **Step 5:** Prüfen: `npx http-server -p 8080` (oder `python -m http.server`). Ein Playwright-Skript im Scratchpad (Viewport iPhone 13) geht so vor: Einstellungen ausfüllen (`fetch` auf Nominatim/OSRM per `page.route` mit festen Antworten mocken), August 2026 öffnen, 3 Einträge anhaken, Summe prüfen, Excel herunterladen, Datei mit ExcelJS einlesen und `H5` prüfen. Dazu ein Screenshot zur Sichtkontrolle.
- [ ] **Step 6:** Commit `feat: Web-App-Oberfläche`.

### Task 7: Veröffentlichung und Anleitung

**Files:**
- Modify: `README.md`

- [ ] **Step 1:** README mit zwei Teilen. Für Spieler: Link öffnen, „Zum Home-Bildschirm“, Ort eintragen, monatlich anhaken und exportieren. Für den Admin: Workflow manuell starten, Fehler-Mails, `config.json` (Team-ID, Heim-Adresse) anpassen, Hinweis zur Saison-Logik.
- [ ] **Step 2:** `.gitignore` mit `node_modules/` und `*.pdf` (damit die Vorlage mit dem echten Namen nicht versehentlich ins Repo kommt).
- [ ] **Step 3:** Commit und Push auf den Arbeits-Branch.
- [ ] **Step 4:** Den Nutzer **fragen** (nach außen wirksam), bevor etwas passiert: Repo öffentlich machen, nach `main` mergen und GitHub Pages aktivieren (Quelle: Branch `main`, Ordner `/`). Erst nach seiner Zustimmung ausführen, danach den Pages-Link prüfen (lädt `index.html`, `data/index.json` mit HTTP 200).
