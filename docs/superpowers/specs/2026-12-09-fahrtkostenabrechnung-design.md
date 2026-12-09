# Fahrtkostenabrechnung SV Gommersheim – Design

Stand: 2026-12-09

## Absicht und Warum

Die Spieler der 1. Mannschaft des SV 1945 Gommersheim müssen jeden Monat eine
Fahrtkostenabrechnung abgeben (Vorlage: `Fahrtkostenabrechnung_2020.pdf`, Beispiel
„Max Muster, August 26“). Bisher füllt jeder die Excel-Vorlage von Hand aus:
Datum, Fahrt von/nach, Grund (Spiel/Training) und km für jedes Spiel und jedes
Training.

Ziel ist eine einfache Handy-Web-App für alle Mitspieler:

1. Einmalig Name und Wohnadresse/Wohnort speichern.
2. Monat wählen. Die App zeigt alle Spiele der 1. Mannschaft (automatisch von
   fussball.de) und alle Trainings (Di + Do) des Monats.
3. Anhaken, wo man dabei war, und bei Bedarf Fahrten von Hand ergänzen.
4. Eine Excel-Datei (.xlsx, auch in Numbers lesbar) im Layout der Vorlage
   herunterladen bzw. teilen.

## Ziele

- In unter einer Minute pro Monat zur fertigen Abrechnung.
- Spielplan kommt automatisch von fussball.de, ohne dass jemand ihn abtippt.
- km werden automatisch berechnet, und zwar **einfache Strecke** vom Wohnort zum Spielort.
- Die Excel-Datei sieht so aus wie die bisherige Vorlage, damit der Verein nichts
  umstellen muss.

## Nicht-Ziele

- Keine Konten, kein Login, keine zentrale Speicherung von Spielerdaten.
- Keine Berechnung des Betrags. Das Feld „Betrag“ bleibt leer, wie in der Vorlage.
- Keine anderen Mannschaften (2., AH, Jugend).
- Kein Einreichen und keine Freigabe in der App. Abgegeben wird wie bisher
  (Datei ausdrucken bzw. weiterschicken).
- Keine native App aus dem App Store.

## Anti-Ziele (wäre ein Fehlschlag, auch wenn es technisch läuft)

- Die App rechnet stillschweigend falsche oder unplausible km aus (z. B. 0 km oder
  Hin- und Rückweg). Jeder km-Wert muss sichtbar und korrigierbar sein.
- Spieler-Adressen landen öffentlich im Repo oder werden auf einem Server
  gespeichert. (Für die km-Berechnung geht der Wohnort an Nominatim/OSRM. Das
  ist bewusst erlaubt, siehe unten.)
- Wenn fussball.de nicht erreichbar ist oder umgebaut wird, ist die App
  unbenutzbar. Mit manuellen Einträgen muss eine Abrechnung immer möglich bleiben.

## Rahmenbedingungen

- Mannschaft (fussball.de):
  `https://www.fussball.de/mannschaft/sv-gommersheim-sv-1945-gommersheim-suedwest/-/saison/2627/team-id/011MIBO2CG000000VTVG0001VTR8C1K7`
  Die Saison (`2627`) wechselt jährlich. Saison und Team-ID gehören deshalb in
  eine Konfigurationsdatei und dürfen nicht fest im Code stehen.
- fussball.de hat keine offizielle API. Die Daten müssen aus den HTML-Seiten bzw.
  den Ajax-Fragmenten ausgelesen werden, die die Seite selbst nachlädt. Ergebnisse
  sind dort teilweise verschleiert. Sie werden aber nicht gebraucht, nur Datum,
  Uhrzeit, Gegner, Heim/Auswärts und Spielstätte.
- Ein Browser darf fussball.de nicht direkt abfragen (CORS). Der Abruf muss
  serverseitig bzw. im CI passieren.
- Das Repo wird öffentlich gemacht und über GitHub Pages ausgeliefert. Deshalb
  dürfen keine personenbezogenen Daten ins Repo.
- Kostenlos, ohne eigenen Server.

## Ansätze (betrachtet)

| Ansatz | Vorteile | Nachteile |
|---|---|---|
| **A) GitHub-Action + statische Web-App** (gewählt) | kostenlos, kein Server, wenig Wartung | Spielplan bis zu 1 Tag alt; Repo muss für Pages öffentlich sein |
| B) Cloudflare Worker als Live-Proxy | immer aktuell | weiteres Konto, weiterer Baustein |
| C) manueller Spielplan-Import | am robustesten | erfüllt nicht „automatisch von fussball.de“ |

Gewählt hat der Nutzer **A**, mit öffentlichem Repo und GitHub Pages.

## Entscheidungen des Nutzers

- Nur die 1. Mannschaft.
- Trainings werden mit abgerechnet: feste Trainingstage **Dienstag und Donnerstag**,
  in der App zum Anhaken.
- km werden **automatisch** berechnet, **einfache Strecke**.
- Training- und Heimspiel-km: Wohnort → Sportplatz Gommersheim (wer in
  Gommersheim wohnt, hat ca. 1 km).
- Auswärtsspiel-km: Wohnort → Spielstätte des Gegners.
- Nutzung als **Web-App am Handy**. Die Daten bleiben auf dem Handy.
- „Betrag“ bleibt leer.
- Manuelle Zusatzfahrten (Zusatztraining, Testspiel, Pokal …) können hinzugefügt werden.

## Aufbau

### 1. Spielplan-Abruf (GitHub Action)

- Ein Skript (Sprache: Builder-Entscheidung, Vorschlag Python) liest den
  Spielplan der Mannschaft für die konfigurierte Saison von fussball.de.
- Pro Spiel: Datum, Anstoß, Wettbewerb (Meisterschaft/Pokal/Freundschaftsspiel),
  Heim/Auswärts, Gegner, Spielstätte (Name + Adresse, von der Spielseite) und
  Status (z. B. abgesagt/verlegt), falls erkennbar.
- Ausgabe: eine Datei pro Saison, `data/spiele-2627.json` (komplette Saison),
  jeweils mit Zeitstempel `stand`, dazu `data/index.json` mit der Liste der
  vorhandenen Saisons. Alte Saisons bleiben liegen, damit man auch nach dem
  Wechsel noch z. B. den Juni abrechnen kann. Die App lädt die Saison(s), die
  den gewählten Monat abdecken (*meine Entscheidung*).
- Saisonwechsel automatisch: Die Saison wird aus dem Datum abgeleitet (ab 1. Juli
  neue Saison, z. B. `2728`). Die Action ruft die aktuelle und, bis Ende
  August, auch die vorherige Saison ab. Die Team-ID bleibt in `config.json`.
  Falls fussball.de die Team-ID zur neuen Saison ändert, muss sie einmal von Hand
  angepasst werden (*meine Entscheidung*, nicht verifiziert).
- Alle Spiele, die fussball.de für die Mannschaft führt, kommen rein, also auch
  Pokal- und Freundschafts-/Vorbereitungsspiele. Grund in der Excel ist immer
  „Spiel“ (*meine Entscheidung*).
- Läuft täglich per Cron und zusätzlich manuell startbar. Die Datei wird nur
  committet, wenn sich etwas geändert hat.
- Schlägt der Abruf fehl, bleibt die alte Datei stehen und die Action schlägt
  sichtbar fehl. Es wird niemals eine leere Liste geschrieben.
- Konfiguration in `config.json`: Team-ID, Saison, Trainingstage, Heim-Sportplatz
  (Adresse SV Gommersheim).

### 2. Web-App (statisch, GitHub Pages)

Reines HTML/CSS/JS ohne Build-Schritt (Builder-Entscheidung, wenn ein Build
nötig ist), mobil zuerst. Als „Zum Home-Bildschirm“ installierbar (Manifest,
Icon). Offline-Fähigkeit ist nicht nötig.

**Einstellungen (einmalig, in `localStorage`):** Name und Wohnort. **Der Spieler
entscheidet selbst**, ob er nur den Ort (z. B. „Gommersheim“, gerechnet ab
Ortsmitte) oder die volle Adresse mit Straße einträgt (Nutzer-Entscheidung).
Ein kurzer Hinweis erklärt, dass die Angabe für die km-Berechnung an
OpenStreetMap-Dienste geht und sonst nur auf dem Handy bleibt. Der Ort wird
einmal in Koordinaten umgewandelt (Nominatim), und der gefundene Ort wird zur
Bestätigung angezeigt.

**Monatsansicht:**

```
┌─────────────────────────────┐
│  ◀  August 2026  ▶          │
│  Max Muster · Gommersheim  │
├─────────────────────────────┤
│ ☐ So 02.08. Spiel  Schöntal  15 km │
│ ☐ Di 04.08. Training         1 km  │
│ ☐ Do 06.08. Training         1 km  │
│ ☐ So 09.08. Spiel  Heim      1 km  │
│ …                                  │
│ + Fahrt hinzufügen                 │
├─────────────────────────────┤
│ Gesamt: 75 km               │
│ [ Excel herunterladen ]     │
└─────────────────────────────┘
```

- Spiele aus den Saison-Dateien und Trainings (alle Di + Do des Monats), nach
  Datum sortiert. Abgesagte Spiele werden durchgestrichen angezeigt und lassen
  sich nicht anhaken.
- Jede km-Zahl lässt sich antippen und korrigieren. Die Korrektur wird pro
  Zielort gespeichert und das nächste Mal wieder vorgeschlagen.
- „Fahrt hinzufügen“: Datum, Ziel (Ort/Adresse), Grund (Spiel/Training/sonstiges).
  Die km werden automatisch berechnet.
- Haken und manuelle Fahrten werden pro Monat lokal gespeichert, damit man über
  den Monat verteilt abhaken kann.
- Anzeige „Spielplan-Stand: …“ aus der Saison-Datei.

**km-Berechnung:**
- Ort in Koordinaten umwandeln: Nominatim (höchstens 1 Anfrage/s, Ergebnisse
  lokal zwischenspeichern).
- Route: OSRM (öffentlicher Server `router.project-osrm.org`, Profil Auto),
  Fahrstrecke in km.
- Runden auf ganze km, mindestens 1 km (*meine Entscheidung*, passend zur
  Vorlage „Gommersheim–Gommersheim = 1“).
- Ergebnisse pro Zielort im `localStorage` zwischenspeichern.
- Schlägt die Berechnung fehl, ist das km-Feld leer und rot markiert und muss
  von Hand gefüllt werden.

### 3. Excel-Export

- Es gibt keine Original-.xlsx. Das Layout wird **nach dem PDF nachgebaut**
  (Nutzer-Entscheidung). Kleine Abweichungen bei Spaltenbreite und Schrift sind
  in Ordnung. Das Beispiel-PDF enthält einen echten Namen und kommt **nicht** ins
  öffentliche Repo. Testdaten verwenden einen erfundenen Namen.
- Bibliothek mit Formatierung (Vorschlag: ExcelJS, im Repo abgelegt, kein CDN).
- Layout wie die Vorlage: Titel „Fahrtkostenabrechnung“, „Monat:“ + „August 26“,
  „Name:“, Tabelle Datum | Fahrt /von /nach | Grund | KM, mindestens so viele
  Leerzeilen wie in der Vorlage (21 Zeilen), mehr Zeilen bei Bedarf, „Kilometer
  gesamt“ als Formel (`SUMME`), „Betrag“ leer, „Betrag dankend erhalten“,
  „Datum / Unterschrift“.
- Datum im Format der Vorlage (`2/ Aug./`). Fahrt als `Wohnort-Zielort`
  (z. B. `Gommersheim-Schöntal`). Als Ortsname wird der Ort aus der Adresse
  verwendet, nicht die Straße.
- Druckbereich A4 hoch.
- Dateiname: `Fahrtkosten_2026-08_Max_Muster.xlsx`. Auf dem Handy über
  Download bzw. Teilen-Dialog.

## Meine Entscheidungen (bitte prüfen)

- Standardmäßig ist **nichts vorab angehakt**. Jeder hakt aktiv an, wo er da war.
  Das vermeidet versehentlich zu viel abgerechnete Fahrten.
- Mindestens 1 km pro Fahrt, gerundet auf ganze km.
- Abgesagte Spiele sind sichtbar, aber nicht anhakbar.
- Trainingstage gelten das ganze Jahr. Ausfälle (Winterpause, Feiertage) erledigt
  der Spieler einfach, indem er nicht anhakt.

## Dem Builder überlassen

- Genaue Auslesetechnik für fussball.de (HTML/Ajax-Endpunkte), Sprache des
  Skripts.
- UI-Details und Styling (Vereinsfarben, falls bekannt).
- Teststrategie. Mindestens: Parser-Test gegen eine gespeicherte Beispielseite,
  Test der km-Rundung, Test des Excel-Layouts.

## Offene Risiken

- fussball.de kann Seiten umbauen oder Anfragen aus GitHub-Runnern blockieren.
  Dann schlägt die Action fehl, und die App funktioniert mit manuellen Fahrten
  weiter.
- Aus der Entwicklungsumgebung ist fussball.de derzeit nicht erreichbar (der
  Proxy blockiert). Der Parser kann erst getestet werden, wenn der Zugang
  freigegeben ist oder echte Beispielseiten vorliegen.
- Der öffentliche OSRM- und Nominatim-Server sind nur für geringe Nutzung
  gedacht. Für ca. 20 Spieler mit Zwischenspeicher reicht das.
