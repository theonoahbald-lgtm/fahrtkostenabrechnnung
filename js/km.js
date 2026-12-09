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
  if (letzteNominatim) await wait(Math.max(0, letzteNominatim + ABSTAND_MS - Date.now()));
  letzteNominatim = Date.now();
  try {
    const res = await fetchFn(NOMINATIM + encodeURIComponent(query));
    if (!res.ok) return null;
    const list = await res.json();
    if (!Array.isArray(list) || !list.length) return null;
    const pos = { lat: Number(list[0].lat), lon: Number(list[0].lon), name: list[0].display_name || "" };
    cache.set(key, pos);
    return pos;
  } catch {
    return null;
  }
}

export async function routeMeter(von, nach, { fetchFn = fetch }) {
  try {
    const res = await fetchFn(`${OSRM}${von.lon},${von.lat};${nach.lon},${nach.lat}?overview=false`);
    if (!res.ok) return null;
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

export async function berechneKm(vonQuery, nachQuery, deps) {
  const { cache } = deps;
  const korrektur = cache.get(korrekturKey(vonQuery, nachQuery));
  if (typeof korrektur === "number") return korrektur;
  const key = `km:${vonQuery}|${nachQuery}`;
  const hit = cache.get(key);
  if (typeof hit === "number") return hit;
  try {
    const von = await geocode(vonQuery, deps);
    if (!von) return null;
    const nach = await geocode(nachQuery, deps);
    if (!nach) return null;
    const meter = await routeMeter(von, nach, deps);
    if (meter == null) return null;
    const km = rundeKm(meter);
    cache.set(key, km);
    return km;
  } catch {
    return null;
  }
}
