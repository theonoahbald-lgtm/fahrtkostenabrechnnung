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
