import json
from datetime import date
from pathlib import Path
from unittest import mock

from scraper import fetch

FIX = Path(__file__).parent / "fixtures"
HTML = (FIX / "matchplan_2627.html").read_text(encoding="utf-8")
EMPTY = "<div><table><tr class='thead'><th>Datum</th></tr></table></div>"


class Resp:
    def __init__(self, text, status=200):
        self.text, self.status_code = text, status

    def raise_for_status(self):
        if self.status_code >= 400:
            raise RuntimeError(f"HTTP {self.status_code}")


def run(tmp_path, responder, today=date(2026, 12, 9)):
    with mock.patch.object(fetch.requests, "get", side_effect=responder), \
         mock.patch.object(fetch, "geocode_venues", side_effect=lambda spiele, known, **k: None), \
         mock.patch.object(fetch.time, "sleep"):
        return fetch.main(data_dir=tmp_path, today=today)


def seed(tmp_path):
    (tmp_path / "spiele-2627.json").write_text('{"alt": true}', encoding="utf-8")
    (tmp_path / "index.json").write_text('{"saisons": ["2526", "2627"]}', encoding="utf-8")


def test_keeps_old_file_on_empty(tmp_path):
    seed(tmp_path)
    assert run(tmp_path, lambda *a, **k: Resp(EMPTY)) == 1
    assert (tmp_path / "spiele-2627.json").read_text(encoding="utf-8") == '{"alt": true}'


def test_keeps_old_file_on_http_error(tmp_path):
    seed(tmp_path)
    assert run(tmp_path, lambda *a, **k: Resp("", 500)) == 1
    assert (tmp_path / "spiele-2627.json").read_text(encoding="utf-8") == '{"alt": true}'


def test_writes_sorted_and_index(tmp_path):
    (tmp_path / "index.json").write_text('{"saisons": ["2425"]}', encoding="utf-8")
    calls = []
    def responder(url, **k):
        calls.append(url)
        return Resp(HTML)
    assert run(tmp_path, responder) == 0
    assert "datum-von/2026-07-01" in calls[0] and "datum-bis/2027-06-30" in calls[0]
    assert "show-venues/true" in calls[0]
    data = json.loads((tmp_path / "spiele-2627.json").read_text(encoding="utf-8"))
    assert data["saison"] == "2627"
    assert data["team_id"] == "011MIBO2CG000000VTVG0001VTR8C1K7"
    keys = [(s["datum"], s["uhrzeit"]) for s in data["spiele"]]
    assert keys == sorted(keys)
    idx = json.loads((tmp_path / "index.json").read_text(encoding="utf-8"))
    assert idx["saisons"] == ["2425", "2627"]


def test_no_rewrite_if_unchanged(tmp_path):
    assert run(tmp_path, lambda *a, **k: Resp(HTML)) == 0
    first = (tmp_path / "spiele-2627.json").read_text(encoding="utf-8")
    assert run(tmp_path, lambda *a, **k: Resp(HTML), today=date(2026, 12, 10)) == 0
    assert (tmp_path / "spiele-2627.json").read_text(encoding="utf-8") == first


def test_coords_from_previous_file_are_reused(tmp_path):
    seen = {}
    def fake_geo(spiele, known, **k):
        seen.update(known)
    prev = {"saison": "2627", "spiele": [{"spielstaette": {"adresse": "X 1, 11111 Y", "ort": "Y", "lat": 1.0, "lon": 2.0}}]}
    (tmp_path / "spiele-2627.json").write_text(json.dumps(prev), encoding="utf-8")
    with mock.patch.object(fetch.requests, "get", side_effect=lambda *a, **k: Resp(HTML)), \
         mock.patch.object(fetch, "geocode_venues", side_effect=fake_geo), \
         mock.patch.object(fetch.time, "sleep"):
        assert fetch.main(data_dir=tmp_path, today=date(2026, 12, 9)) == 0
    assert seen == {"X 1, 11111 Y": [1.0, 2.0]}
