"""Liest das Spielplan-Fragment (ajax.team.matchplan) von fussball.de."""
import re

from bs4 import BeautifulSoup

OWN_TEAM = "SV Gommersheim"
ABGESAGT = ("absetzung", "ausfall", "annul", "nichtantritt")
_HEADLINE = re.compile(r"(\d{2})\.(\d{2})\.(\d{4})\s*-\s*(\d{1,2}:\d{2})?")
_DATE_INFO = re.compile(r"\d{2}\.\d{2}\.\d{4}")
_PLZ = re.compile(r"^(\d{5})\s+(.+)$")


def _clean(text: str) -> str:
    return re.sub(r"\s+", " ", text.replace("​", "")).strip()


def _parse_venue(text: str) -> dict | None:
    parts = [p.strip() for p in _clean(text).split(",")]
    if len(parts) < 2:
        return None
    m = _PLZ.match(parts[-1])
    if not m:
        return None
    street = [p for p in parts[2:-1] if p]
    return {
        "name": parts[1] if len(parts) > 2 else parts[0],
        "adresse": ", ".join(street + [parts[-1]]),
        "ort": m.group(2),
    }


def _status(info: str | None) -> str:
    if not info:
        return "ok"
    low = info.lower()
    if any(k in low for k in ABGESAGT):
        return "abgesagt"
    if _DATE_INFO.search(info):
        return "verlegt"
    return "ok"


def parse_matchplan(html: str) -> list[dict]:
    soup = BeautifulSoup(html, "html.parser")
    table = soup.find("table")
    if table is None:
        return []
    spiele: list[dict] = []
    current: dict | None = None
    for tr in table.find_all("tr"):
        cls = tr.get("class") or []
        if "row-headline" in cls:
            m = _HEADLINE.search(tr.get_text(" ", strip=True))
            current = None
            if m:
                d, mo, y, t = m.groups()
                current = {"datum": f"{y}-{mo}-{d}", "uhrzeit": t or ""}
        elif "row-competition" in cls and current is not None:
            team = tr.find("td", class_="column-team")
            current["wettbewerb"] = _clean(team.get_text()) if team else ""
        elif "row-venue" in cls:
            if spiele and spiele[-1].get("_open"):
                tds = tr.find_all("td")
                text = max((td.get_text(" ", strip=True) for td in tds), key=len, default="")
                venue = _parse_venue(text)
                if venue:
                    spiele[-1]["spielstaette"] = venue
        else:
            clubs = tr.find_all("td", class_="column-club")
            if len(clubs) != 2 or current is None:
                continue
            names = [_clean(c.get_text(" ", strip=True)) for c in clubs]
            if spiele and spiele[-1].get("_open"):
                spiele[-1].pop("_open")
            if not clubs[1].find("a") or not clubs[0].find("a"):
                current = None
                continue  # spielfrei
            heim = names[0] == OWN_TEAM
            score = tr.find("td", class_="column-score")
            link = score.find("a") if score else None
            info = score.find("span", class_="info-text") if score else None
            url = link["href"] if link and link.has_attr("href") else ""
            spiele.append({
                "id": url.rstrip("/").rsplit("/", 1)[-1] if url else "",
                "datum": current["datum"],
                "uhrzeit": current["uhrzeit"],
                "wettbewerb": current.get("wettbewerb", ""),
                "heim": heim,
                "gegner": names[1] if heim else names[0],
                "spielstaette": None,
                "status": _status(_clean(info.get_text()) if info else None),
                "hinweis": _clean(info.get_text()) if info else "",
                "spiel_url": url,
                "_open": True,
            })
            current = None
    for s in spiele:
        s.pop("_open", None)
    return spiele
