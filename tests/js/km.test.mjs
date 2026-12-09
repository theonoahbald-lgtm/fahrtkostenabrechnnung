import { test } from "node:test";
import assert from "node:assert/strict";
import { rundeKm, berechneKm, setzeKorrektur, geocode } from "../../js/km.js";
import { createStore } from "../../js/storage.js";

function memBackend() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
}

function fakeFetch({ geo = { lat: "49.29", lon: "8.26" }, meter = 14600, fail = false } = {}) {
  const calls = [];
  const fn = async (url) => {
    calls.push(url);
    if (fail) throw new Error("offline");
    if (url.includes("nominatim")) return { ok: true, json: async () => (geo ? [geo] : []) };
    return { ok: true, json: async () => ({ code: "Ok", routes: [{ distance: meter }] }) };
  };
  fn.calls = calls;
  return fn;
}

const deps = (fetchFn, cache = createStore(memBackend())) => ({ fetchFn, cache, wait: async () => {} });

test("rundeKm", () => {
  assert.equal(rundeKm(400), 1);
  assert.equal(rundeKm(14600), 15);
  assert.equal(rundeKm(0), 1);
});

test("berechneKm Erfolg und Cache", async () => {
  const f = fakeFetch();
  const d = deps(f);
  assert.equal(await berechneKm("Gommersheim", "Sauterstraße, 67433 Neustadt", d), 15);
  const n = f.calls.length;
  assert.equal(n, 3);
  assert.equal(await berechneKm("Gommersheim", "Sauterstraße, 67433 Neustadt", d), 15);
  assert.equal(f.calls.length, n);
});

test("berechneKm Ort nicht gefunden → null", async () => {
  assert.equal(await berechneKm("Xyz", "Abc", deps(fakeFetch({ geo: null }))), null);
});

test("berechneKm Netzwerkfehler → null", async () => {
  assert.equal(await berechneKm("A", "B", deps(fakeFetch({ fail: true }))), null);
});

test("Korrektur hat Vorrang, ohne Fetch", async () => {
  const f = fakeFetch();
  const d = deps(f);
  setzeKorrektur("Gommersheim", "Hauptstr. 1, 67472 Esthal", 28, d.cache);
  assert.equal(await berechneKm("Gommersheim", "Hauptstr. 1, 67472 Esthal", d), 28);
  assert.equal(f.calls.length, 0);
});

test("geocode drosselt: wartet zwischen zwei Nominatim-Anfragen", async () => {
  const waits = [];
  const d = { fetchFn: fakeFetch(), cache: createStore(memBackend()), wait: async (ms) => waits.push(ms) };
  await geocode("A", d);
  await geocode("B", d);
  assert.ok(waits.some((ms) => ms > 0));
});

test("Korrektur gilt nur für den Wohnort, bei dem sie gesetzt wurde", async () => {
  const f = fakeFetch({ meter: 1000 });
  const d = deps(f);
  setzeKorrektur("Speyer", "Gartenstr., 67377 Gommersheim", 12, d.cache);
  assert.equal(await berechneKm("Speyer", "Gartenstr., 67377 Gommersheim", d), 12);
  assert.equal(await berechneKm("Gommersheim", "Gartenstr., 67377 Gommersheim", d), 1);
});

test("Ziel mit Koordinaten: kein Geocoding fürs Ziel", async () => {
  const f = fakeFetch({ meter: 14681 });
  const d = deps(f);
  const km = await berechneKm("Gommersheim", { query: "Zeiskamer Str., 76756 Bellheim", lat: 49.19, lon: 8.27 }, d);
  assert.equal(km, 15);
  assert.equal(f.calls.filter((u) => u.includes("nominatim")).length, 1);
  assert.ok(f.calls.some((u) => u.includes("8.27,49.19")));
});

test("Ziel-Adresse nicht gefunden → Rückfall auf PLZ Ort", async () => {
  const calls = [];
  const fetchFn = async (url) => {
    calls.push(decodeURIComponent(url));
    if (url.includes("nominatim")) {
      const q = decodeURIComponent(url.split("q=")[1]);
      const hit = q === "Gommersheim" || q === "67454 Haßloch";
      return { ok: true, json: async () => (hit ? [{ lat: "49.3", lon: "8.2" }] : []) };
    }
    return { ok: true, json: async () => ({ routes: [{ distance: 9000 }] }) };
  };
  const km = await berechneKm("Gommersheim", "Rasenplatz 1, Adam-Stegerwald-Str. 1, 67454 Haßloch", deps(fetchFn));
  assert.equal(km, 9);
  assert.ok(calls.some((u) => u.endsWith("q=67454 Haßloch")));
});

test("Dienst antwortet kurz mit Fehler (429) → zweiter Versuch klappt", async () => {
  let n = 0;
  const fetchFn = async (url) => {
    if (url.includes("nominatim")) {
      n++;
      if (n === 1) return { ok: false, status: 429, json: async () => ({}) };
      return { ok: true, json: async () => [{ lat: "49.3", lon: "8.2" }] };
    }
    return { ok: true, json: async () => ({ routes: [{ distance: 5000 }] }) };
  };
  assert.equal(await berechneKm("Gommersheim", { query: "x", lat: 1, lon: 2 }, deps(fetchFn)), 5);
});

import { kmFuerZiele } from "../../js/km.js";

const ZIELE = [
  { query: "Gartenstr., 67377 Gommersheim", lat: 49.29, lon: 8.268 },
  { query: "Zeiskamer Str., 76756 Bellheim", lat: 49.19, lon: 8.27 },
  { query: "Gartenstr., 67377 Gommersheim", lat: 49.29, lon: 8.268 },
];

test("kmFuerZiele: je Ziel einmal OpenStreetMap, Korrektur hat Vorrang", async () => {
  const f = fakeFetch({ meter: 15500 });
  const d = deps(f);
  setzeKorrektur("Speyer", "Zeiskamer Str., 76756 Bellheim", 29, d.cache);
  const r = await kmFuerZiele("Speyer", ZIELE, d);
  assert.deepEqual(r, { "Gartenstr., 67377 Gommersheim": 16, "Zeiskamer Str., 76756 Bellheim": 29 });
  assert.equal(f.calls.filter((u) => u.includes("osrm")).length, 1);
});

test("kmFuerZiele: keine Anfrage an Google", async () => {
  const f = fakeFetch();
  await kmFuerZiele("Speyer", ZIELE, deps(f));
  assert.equal(f.calls.filter((u) => u.includes("googleapis")).length, 0);
});
