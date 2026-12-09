import re
from pathlib import Path
from scraper.parse import parse_matchplan

FIX = Path(__file__).parent / "fixtures"


def spiele():
    return parse_matchplan((FIX / "matchplan_2627.html").read_text(encoding="utf-8"))


def by_date(datum):
    return [s for s in spiele() if s["datum"] == datum]


def test_basic_shape():
    sp = spiele()
    assert len(sp) > 30
    for s in sp:
        assert re.match(r"^\d{4}-\d{2}-\d{2}$", s["datum"])
        assert isinstance(s["heim"], bool)
        assert s["gegner"] and s["gegner"] != "SV Gommersheim"
        assert s["status"] in ("ok", "abgesagt", "verlegt")


def test_auswaertsspiel_schoental_complete():
    (s,) = by_date("2026-08-02")
    assert s == {
        "id": s["spiel_url"].rsplit("/", 1)[-1],
        "datum": "2026-08-02",
        "uhrzeit": "17:00",
        "wettbewerb": "B-Klasse",
        "heim": False,
        "gegner": "SV Schöntal",
        "spielstaette": {
            "name": "Neustadt Stadion Kunstrasen",
            "adresse": "Sauterstraße, 67433 Neustadt an der Weinstraße",
            "ort": "Neustadt an der Weinstraße",
        },
        "status": "ok",
        "hinweis": "",
        "spiel_url": s["spiel_url"],
    }
    assert s["spiel_url"].startswith("https://www.fussball.de/spiel/")
    assert len(s["id"]) > 20


def test_heimspiel():
    (s,) = by_date("2026-08-09")
    assert s["heim"] is True
    assert s["gegner"] == "1. FC 08 Hassloch II"
    assert s["spielstaette"]["ort"] == "Gommersheim"
    assert s["spielstaette"]["adresse"] == "Gartenstr., 67377 Gommersheim"


def test_abgesetzt():
    (s,) = by_date("2026-07-19")
    assert s["status"] == "abgesagt"
    assert s["gegner"] == "SV Schauernheim"


def test_verlegt_alt_und_neu():
    (alt,) = by_date("2026-08-16")
    assert alt["status"] == "verlegt"
    assert alt["hinweis"] == "15.08.2026 14:30"
    (neu,) = by_date("2026-08-15")
    assert neu["status"] == "ok"
    assert neu["gegner"] == "SG Esthal/Weidenthal/Frankenstein"


def test_spielfrei_weggelassen():
    assert all(s["gegner"] != "spielfrei" for s in spiele())
    assert len(by_date("2026-09-06")) == 1


def test_vorsaison_letztes_spiel_hat_datum():
    sp = parse_matchplan((FIX / "matchplan_2526.html").read_text(encoding="utf-8"))
    assert sp[-1]["datum"] == "2026-06-25"
    assert sp[-1]["uhrzeit"] == "19:30"
