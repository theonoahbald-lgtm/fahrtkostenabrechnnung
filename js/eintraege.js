// Baut die Liste der möglichen Fahrten eines Monats und prüft die Export-Bereitschaft.
import { trainingsTage, saisonsFuerMonat } from "./dates.js";

const prefix = (jahr, monat) => `${jahr}-${String(monat).padStart(2, "0")}-`;

function mitKoordinaten(ziel, quelle) {
  if (Number.isFinite(quelle.lat) && Number.isFinite(quelle.lon)) {
    ziel.lat = quelle.lat;
    ziel.lon = quelle.lon;
  }
  return ziel;
}

function heimZiel(config) {
  const h = config.heim_sportplatz;
  return mitKoordinaten({ ort: h.ort, query: h.adresse || h.ort }, h);
}

export function monatsEintraege({ jahr, monat, spiele, config, manuell }) {
  const p = prefix(jahr, monat);
  const out = [];
  for (const s of spiele) {
    if (!s.datum.startsWith(p)) continue;
    let ziel;
    if (s.heim) ziel = heimZiel(config);
    else if (s.spielstaette) {
      ziel = mitKoordinaten({ ort: s.spielstaette.ort, query: s.spielstaette.adresse || s.spielstaette.ort }, s.spielstaette);
    }
    else ziel = null;
    out.push({
      key: `spiel:${s.id}:${s.datum}`,
      datum: s.datum,
      uhrzeit: s.uhrzeit || "",
      grund: "Spiel",
      titel: `${s.heim ? "Heim" : "Auswärts"} gegen ${s.gegner}${s.wettbewerb ? ` (${s.wettbewerb})` : ""}`,
      nach: ziel ? ziel.ort : s.gegner,
      ziel,
      abgesagt: s.status !== "ok",
      zusatz: s.status === "verlegt" ? (s.hinweis ? `verlegt auf ${s.hinweis}` : "verlegt")
        : s.status === "abgesagt" ? "abgesagt" : "",
      status: s.status,
      quelle: "spiel",
    });
  }
  for (const datum of trainingsTage(jahr, monat, config.trainingstage)) {
    const ziel = heimZiel(config);
    out.push({ key: `training:${datum}`, datum, uhrzeit: "", grund: "Training", titel: "Training",
      nach: ziel.ort, ziel, abgesagt: false, status: "ok", quelle: "training" });
  }
  for (const m of manuell) {
    if (!m.datum.startsWith(p)) continue;
    out.push({ key: `manuell:${m.id}`, datum: m.datum, uhrzeit: "", grund: m.grund,
      titel: `${m.grund} (eigene Fahrt)`, nach: m.ziel, ziel: { ort: m.ziel, query: m.ziel },
      abgesagt: false, status: "ok", quelle: "manuell" });
  }
  return out.sort((a, b) => (a.datum + a.uhrzeit).localeCompare(b.datum + b.uhrzeit));
}

export function exportBereit(eintraege, haken, kmMap) {
  const gewaehlt = eintraege.filter((e) => haken.has(e.key) && !e.abgesagt);
  if (!gewaehlt.length) return { ok: false, fehlt: [], leer: true };
  if (gewaehlt.some((e) => kmMap[e.key] === undefined)) return { ok: false, fehlt: [], laedt: true };
  const fehlt = gewaehlt.filter((e) => typeof kmMap[e.key] !== "number");
  return fehlt.length ? { ok: false, fehlt } : { ok: true };
}

export async function ladeSpiele(jahr, monat, fetchFn = fetch, basis = "data") {
  const leer = { spiele: [], stand: null, fehlt: true };
  try {
    const idxRes = await fetchFn(`${basis}/index.json`);
    if (!idxRes.ok) return leer;
    const { saisons = [] } = await idxRes.json();
    const spiele = [];
    let stand = null;
    for (const s of saisonsFuerMonat(jahr, monat)) {
      if (!saisons.includes(s)) return leer;
      const res = await fetchFn(`${basis}/spiele-${s}.json`);
      if (!res.ok) return leer;
      const data = await res.json();
      spiele.push(...(data.spiele || []));
      stand = data.stand || stand;
    }
    return { spiele, stand, fehlt: false };
  } catch {
    return leer;
  }
}
