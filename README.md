# Fahrtkostenabrechnung SV Gommersheim

Kleine Handy-Web-App für die monatliche Fahrtkostenabrechnung der 1. Mannschaft.
Den Spielplan holt sie automatisch von fussball.de, die Trainings (Di + Do)
kennt sie selbst. Man hakt an, wo man dabei war, und bekommt eine Excel-Datei
im Layout der bisherigen Vorlage.

## Für Spieler

1. Link öffnen (wird vom Admin verteilt).
2. Am Handy über **Teilen → „Zum Home-Bildschirm“** (iPhone) bzw.
   **⋮ → „App installieren“** (Android) als App-Symbol ablegen.
3. Beim ersten Start Name und Wohnort eintragen. Straße und Hausnummer sind
   optional und machen die km genauer. Die Angaben werden nur auf dem
   eigenen Handy gespeichert. Für die km-Berechnung wird der Ort bzw. die
   Adresse an OpenStreetMap (Nominatim/OSRM) gesendet.
4. Jeden Monat:
   - Monat wählen (◀ ▶). Bis zum 10. eines Monats ist automatisch der Vormonat eingestellt.
   - Spiele und Trainings anhaken, bei denen man dabei war.
   - Stimmt ein km-Wert nicht, einfach antippen und ändern. Die Korrektur
     gilt dann für diesen Zielort auch in Zukunft.
   - Fehlt eine Fahrt (Zusatztraining, Testspiel …): **„+ Fahrt hinzufügen“**.
   - **„Excel herunterladen“** erzeugt die Abrechnung
     (`Fahrtkosten_2026-08_Vorname_Nachname.xlsx`). Sie lässt sich in Excel
     oder Numbers öffnen, ausdrucken und unterschreiben.

Gerechnet wird immer die **einfache Strecke**, auf ganze km gerundet,
mindestens 1 km. Das Feld „Betrag“ bleibt leer und wird vom Verein ausgefüllt.

## Für den Admin

- **Spielplan-Abruf:** Der Workflow `.github/workflows/spielplan.yml` läuft
  jede Nacht (03:17 UTC) und schreibt `data/spiele-<saison>.json`. Er lässt
  sich unter *Actions → „Spielplan abrufen“ → Run workflow* auch von Hand
  starten. Schlägt er fehl (z. B. weil fussball.de die Seite umgebaut hat),
  schickt GitHub eine Mail. Die alten Daten bleiben dann erhalten, und die
  Spieler können Spiele über „+ Fahrt hinzufügen“ eintragen.
- **Saisonwechsel:** passiert automatisch. Ab dem 1. Juli wird die neue Saison
  abgerufen, im Juli und August zusätzlich noch die alte. Ältere Saisons
  bleiben gespeichert. Ändert fussball.de zur neuen Saison die Team-ID
  (bisher nicht der Fall), muss sie in `config.json` angepasst werden.
- **`config.json`:** Team-ID, Trainingstage (`2` = Dienstag, `4` = Donnerstag)
  und Adresse des Heim-Sportplatzes.
- **Google Maps (km wie in Google Maps):** In `config.json` steht unter
  `google_maps_key` der API-Schlüssel (Google Cloud → Routes API). Ist der Eintrag leer
  oder antwortet Google nicht, rechnet die App mit OpenStreetMap. Der Schlüssel ist in der
  Webseite sichtbar und muss deshalb in der Google Cloud Console auf die Website
  `https://theonoahbald-lgtm.github.io/*` und auf die „Routes API“ beschränkt sein.
  Google-Ergebnisse speichert die App nicht dauerhaft (Nutzungsbedingungen von Google),
  pro Monatsansicht wird eine Abfrage gestellt.
- **Veröffentlichung:** GitHub Pages (Settings → Pages → Branch `main`, Ordner `/`).

## Entwicklung

```bash
pip install -r scraper/requirements.txt
python -m pytest tests/scraper -q      # Scraper-Tests
npm ci && npm test                     # JS-Tests (Datum, km, Excel, Monatsliste)
python -m scraper.fetch                # Spielplan lokal abrufen
python -m http.server 8080             # App unter http://localhost:8080
```

`vendor/exceljs.min.js` ist ExcelJS 4.4.0 (kopiert aus `node_modules/exceljs/dist/`).
