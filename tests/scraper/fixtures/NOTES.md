# fussball.de-Fixtures

Abgerufen am 2026-12-09.

- `matchplan_2627.html`: Spielplan-Fragment der Saison 2026/27
- `matchplan_2526.html`: Spielplan-Fragment der Saison 2025/26

URL-Muster (ein Abruf je Saison, Spielstätten sind schon enthalten):

    https://www.fussball.de/ajax.team.matchplan/-/datum-bis/{bis}/datum-von/{von}/match-type/-1/max/100/mode/PAGE/show-venues/true/team-id/{team_id}

`von` = `20{yy}-07-01`, `bis` = `20{yy+1}-06-30`. Die Team-ID ist in beiden Saisons dieselbe.

Struktur je Spiel (Tabelle, `tr` in dieser Reihenfolge):

1. `tr.row-headline`: „Sonntag, 02.08.2026 - 17:00 Uhr | B-Klasse“ (vollständiges Datum, immer vorhanden)
2. `tr.row-competition`: Wettbewerb, „ME | 420102001“ (Spielnummer)
3. `tr` (ohne Klasse oder `odd`): zwei `td.column-club` (Heim : Gast), `td.column-score`
   - `span.info-text` = „Absetzung“/„Ausfall“/… → abgesagt
   - `span.info-text` = Datum → verlegt (das neue Spiel steht separat mit eigener Zeile)
   - Gast „spielfrei“ ohne Link → kein Spiel
4. `tr.row-venue` (optional): „Rasenplatz, Gommersheim Rasen 1, Gartenstr., 67377 Gommersheim“
