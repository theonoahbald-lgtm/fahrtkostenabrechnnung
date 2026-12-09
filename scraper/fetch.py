"""Ruft den Spielplan von fussball.de ab und schreibt data/spiele-<saison>.json.

Aufruf: python -m scraper.fetch   (Exit 0 = ok, 1 = Fehler, alte Dateien bleiben)
"""
import json
import sys
import time
from datetime import date, datetime, timezone
from pathlib import Path

import requests

from scraper.geo import geocode_venues
from scraper.parse import parse_matchplan
from scraper.season import season_range, seasons_to_fetch

ROOT = Path(__file__).resolve().parent.parent
URL = ("https://www.fussball.de/ajax.team.matchplan/-/datum-bis/{bis}/datum-von/{von}"
       "/match-type/-1/max/100/mode/PAGE/show-venues/true/team-id/{team_id}")
HEADERS = {"User-Agent": "SVG-Fahrtkosten-Bot (Spielplan-Abruf, 1x taeglich)"}


def _write_json(path: Path, data) -> None:
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def fetch_season(season: str, team_id: str) -> list[dict]:
    von, bis = season_range(season)
    resp = requests.get(URL.format(von=von, bis=bis, team_id=team_id), headers=HEADERS, timeout=30)
    resp.raise_for_status()
    spiele = parse_matchplan(resp.text)
    if not spiele:
        raise RuntimeError(f"Saison {season}: keine Spiele gefunden (Seite umgebaut?)")
    return sorted(spiele, key=lambda s: (s["datum"], s["uhrzeit"]))


def _known_coords(data_dir: Path) -> dict:
    """Koordinaten aus allen vorhandenen Saison-Dateien, damit nichts doppelt abgefragt wird."""
    known = {}
    for f in sorted(data_dir.glob("spiele-*.json")):
        try:
            spiele = json.loads(f.read_text(encoding="utf-8")).get("spiele", [])
        except ValueError:
            continue
        for s in spiele:
            st = s.get("spielstaette") or {}
            if st.get("adresse") and "lat" in st and "lon" in st:
                known[st["adresse"]] = [st["lat"], st["lon"]]
    return known


def main(data_dir: Path = ROOT / "data", today: date | None = None,
         config_path: Path = ROOT / "config.json") -> int:
    today = today or date.today()
    team_id = json.loads(config_path.read_text(encoding="utf-8"))["team_id"]
    data_dir.mkdir(parents=True, exist_ok=True)
    index_path = data_dir / "index.json"
    saisons = set(json.loads(index_path.read_text(encoding="utf-8"))["saisons"]) if index_path.exists() else set()
    ok = True
    for i, season in enumerate(seasons_to_fetch(today)):
        if i:
            time.sleep(1)
        try:
            spiele = fetch_season(season, team_id)
        except Exception as exc:  # noqa: BLE001 - jeder Fehler: alte Datei behalten
            print(f"FEHLER {season}: {exc}", file=sys.stderr)
            ok = False
            continue
        path = data_dir / f"spiele-{season}.json"
        known = _known_coords(data_dir)
        geocode_venues(spiele, known)
        if path.exists():
            try:
                if json.loads(path.read_text(encoding="utf-8")).get("spiele") == spiele:
                    saisons.add(season)
                    print(f"{season}: unverändert ({len(spiele)} Spiele)")
                    continue
            except ValueError:
                pass
        _write_json(path, {
            "saison": season,
            "stand": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "team_id": team_id,
            "spiele": spiele,
        })
        saisons.add(season)
        print(f"{season}: {len(spiele)} Spiele geschrieben")
    if saisons:
        new_index = {"saisons": sorted(saisons)}
        if not index_path.exists() or json.loads(index_path.read_text(encoding="utf-8")) != new_index:
            _write_json(index_path, new_index)
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
