import { test } from "node:test";
import assert from "node:assert/strict";
import { monatsEintraege, exportBereit, ladeSpiele } from "../../js/eintraege.js";

const config = {
  trainingstage: [2, 4],
  heim_sportplatz: { name: "Sportplatz Gommersheim", adresse: "Gartenstr., 67377 Gommersheim", ort: "Gommersheim", lat: 49.29, lon: 8.268 },
};
const spiele = [
  { id: "A1", datum: "2026-08-02", uhrzeit: "17:00", wettbewerb: "B-Klasse", heim: false, gegner: "SV Schöntal",
    spielstaette: { name: "Stadion", adresse: "Sauterstraße, 67433 Neustadt an der Weinstraße", ort: "Neustadt an der Weinstraße", lat: 49.35, lon: 8.14 }, status: "ok" },
  { id: "H1", datum: "2026-08-09", uhrzeit: "15:00", wettbewerb: "B-Klasse", heim: true, gegner: "1. FC 08 Hassloch II",
    spielstaette: null, status: "ok" },
  { id: "X1", datum: "2026-08-16", uhrzeit: "15:30", wettbewerb: "B-Klasse", heim: false, gegner: "SG Esthal",
    spielstaette: null, status: "verlegt" },
  { id: "J1", datum: "2026-09-06", uhrzeit: "15:00", wettbewerb: "B-Klasse", heim: true, gegner: "Andere", spielstaette: null, status: "ok" },
];

const eintraege = (manuell = []) => monatsEintraege({ jahr: 2026, monat: 8, spiele, config, manuell });

test("Spiele + Trainings des Monats, sortiert", () => {
  const e = eintraege();
  assert.equal(e.filter((x) => x.quelle === "training").length, 8);
  assert.equal(e.filter((x) => x.quelle === "spiel").length, 3);
  assert.deepEqual(e.map((x) => x.datum), [...e.map((x) => x.datum)].sort());
  assert.equal(e[0].key, "spiel:A1:2026-08-02");
});

test("Ziele: Heim/Training → Heim-Sportplatz, Auswärts → Spielstätte", () => {
  const e = eintraege();
  const heim = e.find((x) => x.key === "spiel:H1:2026-08-09");
  assert.deepEqual(heim.ziel, { ort: "Gommersheim", query: "Gartenstr., 67377 Gommersheim", lat: 49.29, lon: 8.268 });
  assert.equal(e.find((x) => x.key === "training:2026-08-04").ziel.ort, "Gommersheim");
  const ausw = e.find((x) => x.key === "spiel:A1:2026-08-02");
  assert.deepEqual(ausw.ziel, { ort: "Neustadt an der Weinstraße", query: "Sauterstraße, 67433 Neustadt an der Weinstraße", lat: 49.35, lon: 8.14 });
  assert.equal(ausw.grund, "Spiel");
  assert.match(ausw.titel, /SV Schöntal/);
});

test("verlegt/abgesagt → nicht anhakbar markiert", () => {
  assert.equal(eintraege().find((x) => x.key === "spiel:X1:2026-08-16").abgesagt, true);
  assert.equal(eintraege().find((x) => x.key === "spiel:A1:2026-08-02").abgesagt, false);
});

test("Auswärtsspiel ohne Spielstätte → Ziel unbekannt (null)", () => {
  const s = [{ ...spiele[0], id: "A2", spielstaette: null }];
  const e = monatsEintraege({ jahr: 2026, monat: 8, spiele: s, config, manuell: [] });
  assert.equal(e.find((x) => x.key === "spiel:A2:2026-08-02").ziel, null);
});

test("manueller Eintrag erscheint am richtigen Datum", () => {
  const e = eintraege([{ id: "m1", datum: "2026-08-05", ziel: "Speyer", grund: "Sonstiges" }]);
  const i = e.findIndex((x) => x.key === "manuell:m1");
  assert.equal(e[i - 1].datum, "2026-08-04");
  assert.equal(e[i + 1].datum, "2026-08-06");
  assert.deepEqual(e[i].ziel, { ort: "Speyer", query: "Speyer" });
});

test("exportBereit: nur angehakte ohne km blockieren", () => {
  const e = eintraege();
  const km = Object.fromEntries(e.map((x) => [x.key, 1]));
  km["spiel:A1:2026-08-02"] = null;
  assert.deepEqual(exportBereit(e, new Set(["training:2026-08-04"]), km), { ok: true });
  const r = exportBereit(e, new Set(["spiel:A1:2026-08-02", "training:2026-08-04"]), km);
  assert.equal(r.ok, false);
  assert.deepEqual(r.fehlt.map((x) => x.key), ["spiel:A1:2026-08-02"]);
});

test("exportBereit: nichts angehakt → nicht ok", () => {
  assert.equal(exportBereit(eintraege(), new Set(), {}).ok, false);
});

function fakeFetch(files) {
  return async (url) => {
    const name = url.split("/").pop();
    if (!(name in files)) return { ok: false, status: 404, json: async () => ({}) };
    return { ok: true, json: async () => files[name] };
  };
}

test("ladeSpiele: Saison fehlt im Index → fehlt", async () => {
  const r = await ladeSpiele(2026, 6, fakeFetch({ "index.json": { saisons: ["2627"] } }));
  assert.deepEqual(r, { spiele: [], stand: null, fehlt: true });
});

test("ladeSpiele: lädt Saison und filtert nicht", async () => {
  const r = await ladeSpiele(2026, 8, fakeFetch({
    "index.json": { saisons: ["2627"] },
    "spiele-2627.json": { saison: "2627", stand: "2026-12-09T03:00:00Z", spiele },
  }));
  assert.equal(r.fehlt, false);
  assert.equal(r.stand, "2026-12-09T03:00:00Z");
  assert.equal(r.spiele.length, 4);
});

test("ladeSpiele: Netzwerkfehler → fehlt", async () => {
  const r = await ladeSpiele(2026, 8, async () => { throw new Error("offline"); });
  assert.equal(r.fehlt, true);
});

test("verlegtes Spiel und neuer Termin (gleiche ID) haben verschiedene keys", () => {
  const s = [
    { ...spiele[0], id: "V1", datum: "2026-08-16", status: "verlegt" },
    { ...spiele[0], id: "V1", datum: "2026-08-15", status: "ok" },
  ];
  const e = monatsEintraege({ jahr: 2026, monat: 8, spiele: s, config, manuell: [] }).filter((x) => x.quelle === "spiel");
  assert.equal(new Set(e.map((x) => x.key)).size, 2);
});

test("exportBereit: km noch nicht berechnet → laedt statt fehlt", () => {
  const e = eintraege();
  const r = exportBereit(e, new Set(["spiel:A1:2026-08-02", "training:2026-08-04"]), { "training:2026-08-04": 1 });
  assert.equal(r.ok, false);
  assert.equal(r.laedt, true);
});


test("verlegtes Spiel zeigt neuen Termin im Titel", () => {
  const s = [{ ...spiele[0], id: "V2", status: "verlegt", hinweis: "06.12.2026 14:00" }];
  const e = monatsEintraege({ jahr: 2026, monat: 8, spiele: s, config, manuell: [] }).find((x) => x.quelle === "spiel");
  assert.equal(e.zusatz, "verlegt auf 06.12.2026 14:00");
});
