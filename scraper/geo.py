"""Wandelt Spielstätten-Adressen einmalig in Koordinaten um (Nominatim, max. 1 Anfrage/s)."""
import time

import requests

NOMINATIM = "https://nominatim.openstreetmap.org/search"
HEADERS = {"User-Agent": "SVG-Fahrtkosten-Bot (Spielstaetten-Koordinaten)"}


def _lookup(q, get, sleep):
    sleep(1.1)
    try:
        resp = get(NOMINATIM, params={"format": "json", "limit": 1, "countrycodes": "de", "q": q},
                   headers=HEADERS, timeout=30)
    except Exception:  # noqa: BLE001
        return None
    if resp.status_code != 200:
        return None
    data = resp.json()
    if not isinstance(data, list) or not data:
        return None
    return [float(data[0]["lat"]), float(data[0]["lon"])]


def geocode_venues(spiele, known, get=requests.get, sleep=time.sleep):
    """Ergänzt spielstaette.lat/lon. `known`: {adresse: [lat, lon]}, wird erweitert."""
    misses = set()
    for s in spiele:
        st = s.get("spielstaette")
        if not st or not st.get("adresse"):
            continue
        adr = st["adresse"]
        if adr not in known and adr not in misses:
            pos = _lookup(adr, get, sleep)
            if pos is None and "," in adr:
                pos = _lookup(adr.rsplit(",", 1)[1].strip(), get, sleep)
            if pos is None:
                misses.add(adr)
            else:
                known[adr] = pos
        if adr in known:
            st["lat"], st["lon"] = known[adr]
