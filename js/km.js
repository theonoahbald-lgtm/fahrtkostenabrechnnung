// km-Berechnung: Nominatim (Ort → Koordinaten) + OSRM (Fahrstrecke).
const NOMINATIM = "https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=de&q=";
const OSRM = "https://router.project-osrm.org/route/v1/driving/";
const ABSTAND_MS = 1100; // Nominatim: max. 1 Anfrage pro Sekunde

let letzteNominatim = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function rundeKm(meter) {
  return Math.max(1, Math.round(meter / 1000));
}

export async function geocode(query, { fetchFn = fetch, cache, wait = sleep }) {
  const key = `geo:${query}`;
  const hit = cache.get(key);
  if (hit) return hit;
  let res = null;
  for (let versuch = 0; versuch < 2 && !res?.ok; versuch++) {
    if (versuch) await wait(2000);
    if (letzteNominatim) await wait(Math.max(0, letzteNominatim + ABSTAND_MS - Date.now()));
    letzteNominatim = Date.now();
    try { res = await fetchFn(NOMINATIM + encodeURIComponent(query)); } catch { res = null; }
  }
  if (!res?.ok) return null;
  try {
    const list = await res.json();
    if (!Array.isArray(list) || !list.length) return null;
    const pos = { lat: Number(list[0].lat), lon: Number(list[0].lon), name: list[0].display_name || "" };
    cache.set(key, pos);
    return pos;
  } catch {
    return null;
  }
}

export async function routeMeter(von, nach, { fetchFn = fetch, wait = sleep }) {
  let res = null;
  for (let versuch = 0; versuch < 2 && !res?.ok; versuch++) {
    if (versuch) await wait(2000);
    try { res = await fetchFn(`${OSRM}${von.lon},${von.lat};${nach.lon},${nach.lat}?overview=false`); } catch { res = null; }
  }
  if (!res?.ok) return null;
  try {
    const data = await res.json();
    const d = data?.routes?.[0]?.distance;
    return typeof d === "number" ? d : null;
  } catch {
    return null;
  }
}

export const korrekturKey = (vonQuery, nachQuery) => `override:${vonQuery}|${nachQuery}`;

export function setzeKorrektur(vonQuery, nachQuery, km, cache) {
  cache.set(korrekturKey(vonQuery, nachQuery), km);
}

async function zielPosition(nach, nachQuery, deps) {
  if (typeof nach === "object" && Number.isFinite(nach.lat) && Number.isFinite(nach.lon)) return nach;
  const pos = await geocode(nachQuery, deps);
  if (pos || !nachQuery.includes(",")) return pos;
  return geocode(nachQuery.slice(nachQuery.lastIndexOf(",") + 1).trim(), deps); // Rückfall: "PLZ Ort"
}

// nach: Adresse als Text oder {query, lat?, lon?} (Koordinaten kommen aus dem Spielplan)
export async function berechneKm(vonQuery, nach, deps) {
  const { cache } = deps;
  const nachQuery = typeof nach === "string" ? nach : nach.query;
  const korrektur = cache.get(korrekturKey(vonQuery, nachQuery));
  if (typeof korrektur === "number") return korrektur;
  const key = `km:${vonQuery}|${nachQuery}`;
  const hit = cache.get(key);
  if (typeof hit === "number") return hit;
  try {
    const von = await geocode(vonQuery, deps);
    if (!von) return null;
    const ziel = await zielPosition(nach, nachQuery, deps);
    if (!ziel) return null;
    const meter = await routeMeter(von, ziel, deps);
    if (meter == null) return null;
    const km = rundeKm(meter);
    cache.set(key, km);
    return km;
  } catch {
    return null;
  }
}

// km für mehrere Ziele auf einmal: Korrektur → OpenStreetMap.
// Rückgabe: { [ziel.query]: km | null }
export async function kmFuerZiele(vonQuery, ziele, deps) {
  const eindeutig = [...new Map(ziele.map((z) => [z.query, z])).values()];
  const out = {};
  for (const z of eindeutig) out[z.query] = await berechneKm(vonQuery, z, deps);
  return out;
}
