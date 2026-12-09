from datetime import date
from scraper.season import season_for, seasons_to_fetch, season_range


def test_season_for_boundaries():
    assert season_for(date(2026, 6, 30)) == "2526"
    assert season_for(date(2026, 7, 1)) == "2627"
    assert season_for(date(2027, 1, 10)) == "2627"


def test_seasons_to_fetch():
    assert seasons_to_fetch(date(2026, 8, 31)) == ["2627", "2526"]
    assert seasons_to_fetch(date(2026, 9, 1)) == ["2627"]


def test_season_range():
    assert season_range("2627") == ("2026-07-01", "2027-06-30")
