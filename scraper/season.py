"""Saison-Logik: eine Saison läuft vom 1. Juli bis 30. Juni, Kennung z. B. "2627"."""
from datetime import date


def season_for(d: date) -> str:
    start = d.year if d.month >= 7 else d.year - 1
    return f"{start % 100:02d}{(start + 1) % 100:02d}"


def seasons_to_fetch(today: date) -> list[str]:
    current = season_for(today)
    if today.month in (7, 8):
        return [current, season_for(date(today.year, 6, 30))]
    return [current]


def season_range(season: str) -> tuple[str, str]:
    start = 2000 + int(season[:2])
    return f"{start}-07-01", f"{start + 1}-06-30"
