from scraper.geo import geocode_venues


class Resp:
    def __init__(self, data, status=200):
        self._d, self.status_code = data, status

    def json(self):
        return self._d


def make_get(answers):
    calls = []

    def get(url, params=None, **kw):
        calls.append(params["q"])
        return answers.get(params["q"], Resp([]))
    get.calls = calls
    return get


def spiel(adresse, ort):
    return {"spielstaette": {"name": "x", "adresse": adresse, "ort": ort}}


def test_full_address_found():
    sp = [spiel("Zeiskamer Str., 76756 Bellheim", "Bellheim")]
    get = make_get({"Zeiskamer Str., 76756 Bellheim": Resp([{"lat": "49.19", "lon": "8.27"}])})
    geocode_venues(sp, {}, get=get, sleep=lambda s: None)
    assert sp[0]["spielstaette"]["lat"] == 49.19
    assert sp[0]["spielstaette"]["lon"] == 8.27


def test_fallback_to_plz_ort():
    sp = [spiel("Rasenplatz 1, Adam-Stegerwald-Str. 1, 67454 Haßloch", "Haßloch")]
    get = make_get({"67454 Haßloch": Resp([{"lat": "49.36", "lon": "8.25"}])})
    geocode_venues(sp, {}, get=get, sleep=lambda s: None)
    assert sp[0]["spielstaette"]["lat"] == 49.36
    assert get.calls[-1] == "67454 Haßloch"


def test_known_coords_reused_without_request():
    sp = [spiel("A-Str., 11111 Ort", "Ort"), spiel("A-Str., 11111 Ort", "Ort")]
    get = make_get({})
    geocode_venues(sp, {"A-Str., 11111 Ort": [1.5, 2.5]}, get=get, sleep=lambda s: None)
    assert get.calls == []
    assert sp[1]["spielstaette"]["lat"] == 1.5


def test_not_found_leaves_no_coords_and_no_crash():
    sp = [spiel("Nirgends 1, 99999 Nix", "Nix"), {"spielstaette": None}]
    geocode_venues(sp, {}, get=make_get({}), sleep=lambda s: None)
    assert "lat" not in sp[0]["spielstaette"]


def test_http_error_tolerated():
    sp = [spiel("A, 11111 B", "B")]
    geocode_venues(sp, {}, get=make_get({"A, 11111 B": Resp({}, 429), "11111 B": Resp({}, 429)}), sleep=lambda s: None)
    assert "lat" not in sp[0]["spielstaette"]
