// UI der Fahrtkosten-App. Alle Daten bleiben im localStorage dieses Geräts.
import { createStore } from "./storage.js";
import { kmFuerZiele, geocode, setzeKorrektur, korrekturKey } from "./km.js";
import { monatsEintraege, exportBereit, ladeSpiele } from "./eintraege.js";
import { exportiere, dateiname, teilenText } from "./excel.js";
import { monatName, wochentag, iso } from "./dates.js";

const $ = (id) => document.getElementById(id);
const store = createStore();
const deps = { cache: store };

const state = {
  config: null,
  einst: store.get("einstellungen"),
  jahr: 0,
  monat: 0,
  eintraege: [],
  haken: new Set(),
  km: {},
  lauf: 0,
};

const ym = () => `${state.jahr}-${String(state.monat).padStart(2, "0")}`;
const zielQuery = (e) => (e.ziel ? e.ziel.query : `eintrag:${e.key}`);

function el(tag, props = {}, ...kinder) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") n.className = v;
    else if (k in n) n[k] = v;
    else n.setAttribute(k, v);
  }
  for (const k of kinder) if (k != null) n.append(k);
  return n;
}

function startMonat(heute = new Date()) {
  let j = heute.getFullYear();
  let m = heute.getMonth() + 1;
  if (heute.getDate() <= 10) {
    m -= 1;
    if (m === 0) { m = 12; j -= 1; }
  }
  return [j, m];
}

// ---------- Einstellungen ----------

function zeigeEinstellungen(abbrechbar) {
  $("einstellungen").hidden = false;
  $("monat").hidden = true;
  $("fuss").hidden = true;
  $("zahnrad").hidden = true;
  $("einst-abbrechen").hidden = !abbrechbar;
  const f = $("einst-form");
  f.name.value = state.einst?.name || "";
  f.ort.value = state.einst?.ort || "";
  f.strasse.value = state.einst?.strasse || "";
  setStatus("einst-status", "");
}

async function speichereEinstellungen(ev) {
  ev.preventDefault();
  const f = ev.target;
  const name = f.name.value.trim();
  const ort = f.ort.value.trim();
  const strasse = f.strasse.value.trim();
  const query = strasse ? `${strasse}, ${ort}` : ort;
  setStatus("einst-status", "Suche Ort …");
  f.querySelector("button[type=submit]").disabled = true;
  const pos = await geocode(query, deps);
  f.querySelector("button[type=submit]").disabled = false;
  if (!pos) {
    setStatus("einst-status", `„${query}“ wurde nicht gefunden. Bitte Schreibweise prüfen (z. B. mit PLZ).`, "fehler");
    return;
  }
  state.einst = { name, ort, strasse, query, gefunden: pos.name };
  store.set("einstellungen", state.einst);
  zeigeMonat();
}

// ---------- Monatsansicht ----------

async function zeigeMonat() {
  $("einstellungen").hidden = true;
  $("monat").hidden = false;
  $("fuss").hidden = false;
  $("zahnrad").hidden = false;
  $("wer").textContent = `${state.einst.name} · ${state.einst.ort}`;
  $("startpunkt").textContent = state.einst.gefunden ? `Startpunkt: ${kurz(state.einst.gefunden)}` : "";
  $("monatsname").textContent = monatName(state.jahr, state.monat);
  setStatus("export-status", "");

  const lauf = ++state.lauf;
  const geladen = await ladeSpiele(state.jahr, state.monat);
  if (lauf !== state.lauf) return;
  $("spielplan-info").textContent = geladen.fehlt
    ? "Kein Spielplan für diesen Monat vorhanden – nur Trainings. Spiele kannst du über „+ Fahrt hinzufügen“ eintragen."
    : `Spielplan von fussball.de, Stand: ${new Date(geladen.stand).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })}`;

  state.eintraege = monatsEintraege({
    jahr: state.jahr, monat: state.monat, spiele: geladen.spiele, config: state.config,
    manuell: store.get(`manuell:${ym()}`) || [],
  });
  state.haken = new Set(store.get(`haken:${ym()}`) || []);
  state.km = {};
  render();
  await kmBerechnen(lauf);
}

async function kmBerechnen(lauf) {
  const aktiv = state.eintraege.filter((e) => !e.abgesagt);
  for (const e of aktiv.filter((x) => !x.ziel)) {
    const k = store.get(korrekturKey(state.einst.query, zielQuery(e)));
    state.km[e.key] = typeof k === "number" ? k : null;
    aktualisiereKm(e);
  }
  const ziele = aktiv.filter((e) => e.ziel).map((e) => e.ziel);
  const km = await kmFuerZiele(state.einst.query, ziele, deps);
  if (lauf !== state.lauf) return;
  for (const e of aktiv.filter((x) => x.ziel)) {
    state.km[e.key] = km[e.ziel.query] ?? null;
    aktualisiereKm(e);
  }
  aktualisiereSumme();
}

function render() {
  const liste = $("liste");
  liste.replaceChildren();
  for (const e of state.eintraege) liste.append(zeile(e));
  for (const e of state.eintraege) if (e.key in state.km) aktualisiereKm(e);
  aktualisiereSumme();
}

function zeile(e) {
  const an = state.haken.has(e.key) && !e.abgesagt;
  const cb = el("input", { type: "checkbox", checked: an, disabled: e.abgesagt });
  cb.setAttribute("aria-label", `${e.datum} ${e.titel}`);
  cb.addEventListener("change", () => {
    if (cb.checked) state.haken.add(e.key); else state.haken.delete(e.key);
    speichereHaken();
    li.classList.toggle("an", cb.checked);
    aktualisiereSumme();
  });

  const [, m, t] = e.datum.split("-");
  const badge = el("span", { class: `badge ${e.grund === "Spiel" ? "spiel" : "training"}` }, e.grund);
  const text = el("div", { class: "text" },
    el("div", { class: "datum" }, badge, `${wochentag(e.datum)} ${t}.${m}.${e.uhrzeit ? ` · ${e.uhrzeit} Uhr` : ""}`),
    el("div", { class: "titel" }, e.titel),
    e.zusatz ? el("div", { class: "zusatz" }, e.zusatz) : null,
    el("div", { class: "ziel" }, e.ziel ? e.ziel.ort : e.abgesagt ? "" : "Spielort unbekannt – km bitte eintragen"),
  );
  if (e.quelle === "manuell") {
    const del = el("button", { class: "loeschen", type: "button" }, "Entfernen");
    del.addEventListener("click", () => entferneManuell(e));
    text.append(del);
  }

  const input = el("input", { type: "number", inputMode: "numeric", min: "0", step: "1", disabled: e.abgesagt });
  input.dataset.key = e.key;
  input.setAttribute("aria-label", "Kilometer");
  input.addEventListener("change", () => {
    const v = Math.round(Number(input.value));
    if (input.value === "" || !Number.isFinite(v) || v < 0) {
      aktualisiereKm(e);
      return;
    }
    setzeKorrektur(state.einst.query, zielQuery(e), v, store);
    for (const x of state.eintraege) {
      if (zielQuery(x) === zielQuery(e)) { state.km[x.key] = v; aktualisiereKm(x); }
    }
    aktualisiereSumme();
  });
  const km = el("label", { class: "km" }, input, "km");

  const li = el("li", { class: `eintrag${an ? " an" : ""}${e.abgesagt ? " abgesagt" : ""}` }, cb, text, km);
  // Ganze Kachel antippen = an-/abwählen (außer km-Feld und Knöpfe)
  li.addEventListener("click", (ev) => {
    if (e.abgesagt || ev.target === cb || ev.target.closest(".km, button")) return;
    cb.click();
  });
  return li;
}

function aktualisiereKm(e) {
  const input = document.querySelector(`input[data-key="${CSS.escape(e.key)}"]`);
  if (!input) return;
  const v = state.km[e.key];
  input.value = typeof v === "number" ? String(v) : "";
  input.classList.toggle("fehlt", v === null);
  input.placeholder = v === undefined ? "…" : "?";
}

function speichereHaken() {
  store.set(`haken:${ym()}`, [...state.haken]);
}

function waehlbare() {
  return state.eintraege.filter((e) => !e.abgesagt);
}

function alleUmschalten() {
  const w = waehlbare();
  const alleAn = w.length > 0 && w.every((e) => state.haken.has(e.key));
  for (const e of w) {
    if (alleAn) state.haken.delete(e.key); else state.haken.add(e.key);
  }
  speichereHaken();
  render();
}

function gewaehlte() {
  return state.eintraege.filter((e) => state.haken.has(e.key) && !e.abgesagt);
}

function aktualisiereSumme() {
  const g = gewaehlte();
  const summe = g.reduce((s, e) => s + (typeof state.km[e.key] === "number" ? state.km[e.key] : 0), 0);
  $("summe").textContent = String(summe);
  $("anzahl").textContent = `(${g.length} ${g.length === 1 ? "Fahrt" : "Fahrten"})`;
  const w = waehlbare();
  $("alle").textContent = w.length && w.every((e) => state.haken.has(e.key)) ? "Alle abwählen" : "Alle markieren";
  $("alle").disabled = !w.length;
}

// ---------- Manuelle Fahrten ----------

function oeffneDialog() {
  const f = $("dialog-form");
  const letzter = new Date(Date.UTC(state.jahr, state.monat, 0)).getUTCDate();
  f.datum.min = iso(state.jahr, state.monat, 1);
  f.datum.max = iso(state.jahr, state.monat, letzter);
  f.datum.value = f.datum.min;
  f.ziel.value = "";
  f.grund.value = "Training";
  $("dialog").showModal();
}

function speichereManuell(ev) {
  if (ev.submitter?.value !== "ok") return;
  const f = $("dialog-form");
  const datum = f.datum.value;
  const ziel = f.ziel.value.trim();
  if (!datum || !ziel || !datum.startsWith(ym())) return;
  const id = globalThis.crypto?.randomUUID?.() || String(Date.now());
  const liste = store.get(`manuell:${ym()}`) || [];
  liste.push({ id, datum, ziel, grund: f.grund.value });
  store.set(`manuell:${ym()}`, liste);
  state.haken.add(`manuell:${id}`);
  speichereHaken();
  zeigeMonat();
}

function entferneManuell(e) {
  const id = e.key.slice("manuell:".length);
  store.set(`manuell:${ym()}`, (store.get(`manuell:${ym()}`) || []).filter((m) => m.id !== id));
  state.haken.delete(e.key);
  speichereHaken();
  zeigeMonat();
}

// ---------- Export ----------

async function exportieren() {
  const pruef = exportBereit(state.eintraege, state.haken, state.km);
  if (!pruef.ok) {
    if (pruef.leer) setStatus("export-status", "Bitte zuerst die Fahrten anhaken.", "fehler");
    else if (pruef.laedt) setStatus("export-status", "km werden noch berechnet – bitte kurz warten.", "fehler");
    else {
      const tage = pruef.fehlt.map((e) => e.datum.split("-").reverse().slice(0, 2).join(".") + ".").join(", ");
      setStatus("export-status", `Bitte km eintragen für: ${tage}`, "fehler");
    }
    return;
  }
  const zeilen = gewaehlte().map((e) => ({
    datum: e.datum, von: state.einst.ort, nach: e.nach, grund: e.grund, km: state.km[e.key],
  }));
  const blob = await exportiere(window.ExcelJS, { name: state.einst.name, jahr: state.jahr, monat: state.monat, zeilen });
  const name = dateiname(state.einst.name, state.jahr, state.monat);
  const file = new File([blob], name, { type: blob.type });
  const g = gewaehlte();
  const text = teilenText({
    name: state.einst.name, jahr: state.jahr, monat: state.monat,
    km: g.reduce((s, e) => s + state.km[e.key], 0), fahrten: g.length,
  });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name, text });
      setStatus("export-status", "Geteilt.", "ok");
      return;
    } catch (err) {
      if (err?.name === "AbortError") return;
    }
  }
  // Rückfall (z. B. Laptop): Datei herunterladen, Text in die Zwischenablage.
  const url = URL.createObjectURL(blob);
  const a = el("a", { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  let kopiert = false;
  try { await navigator.clipboard?.writeText(text); kopiert = !!navigator.clipboard; } catch { /* egal */ }
  setStatus("export-status", kopiert
    ? `${name} heruntergeladen, Text kopiert – jetzt in WhatsApp/Mail einfügen und Datei anhängen.`
    : `${name} wurde heruntergeladen.`, "ok");
}

// ---------- Hilfen & Start ----------

function kurz(anzeigeName) {
  return anzeigeName.split(",").map((t) => t.trim()).filter((t) => !/^\d{5}$/.test(t)).slice(0, 3).join(", ");
}

function setStatus(id, text, art = "") {
  const n = $(id);
  n.textContent = text;
  n.className = `status ${art}`;
}

function wechsleMonat(delta) {
  let m = state.monat + delta;
  let j = state.jahr;
  if (m < 1) { m = 12; j -= 1; }
  if (m > 12) { m = 1; j += 1; }
  state.jahr = j;
  state.monat = m;
  zeigeMonat();
}

async function start() {
  state.config = await (await fetch("config.json")).json();
  [state.jahr, state.monat] = startMonat();
  $("einst-form").addEventListener("submit", speichereEinstellungen);
  $("einst-abbrechen").addEventListener("click", zeigeMonat);
  $("zahnrad").addEventListener("click", () => zeigeEinstellungen(true));
  $("zurueck").addEventListener("click", () => wechsleMonat(-1));
  $("vor").addEventListener("click", () => wechsleMonat(1));
  $("hinzufuegen").addEventListener("click", oeffneDialog);
  $("alle").addEventListener("click", alleUmschalten);
  $("dialog-abbrechen").addEventListener("click", () => $("dialog").close());
  $("dialog-form").addEventListener("submit", speichereManuell);
  $("export").addEventListener("click", exportieren);
  $("logo-btn").addEventListener("click", jubeln);
  if (state.einst?.query) zeigeMonat();
  else zeigeEinstellungen(false);
}

// ---------- Logo-Animation ----------

let jubelTimer = [];
const FARBEN = ["#2a5db0", "#1a1a1a", "#2a5db0", "#ffffff", "#d40000"];

function splittern(buehne) {
  buehne.querySelectorAll(".splitter").forEach((x) => x.remove());
  for (let i = 0; i < 18; i++) {
    const w = Math.PI * (0.05 + 0.9 * Math.random());
    const r = 90 + Math.random() * 130;
    const sp = el("div", { class: "splitter" });
    sp.style.setProperty("--dx", `${Math.round(Math.cos(w) * r * (i % 2 ? 1 : -1))}px`);
    sp.style.setProperty("--dy", `${Math.round(-Math.sin(w) * r * 0.8)}px`);
    sp.style.setProperty("--dr", `${Math.round(Math.random() * 720 - 360)}deg`);
    sp.style.background = FARBEN[i % FARBEN.length];
    if (i % 5 === 3) sp.style.outline = "1px solid #999";
    buehne.append(sp);
  }
}

function jubeln() {
  const j = $("jubel");
  const buehne = j.querySelector(".buehne");
  jubelTimer.forEach(clearTimeout);
  j.hidden = true;
  j.classList.remove("weg", "einschlag");
  buehne.querySelectorAll(".splitter").forEach((x) => x.remove());
  // Animationen neu starten
  for (const x of [j, ...buehne.querySelectorAll("img")]) { x.style.animation = "none"; void x.offsetWidth; x.style.animation = ""; }
  j.hidden = false;
  const ende = () => {
    jubelTimer.forEach(clearTimeout);
    j.classList.add("weg");
    jubelTimer = [setTimeout(() => { j.hidden = true; j.classList.remove("weg", "einschlag"); }, 400)];
  };
  jubelTimer = [
    setTimeout(() => { j.classList.add("einschlag"); splittern(buehne); navigator.vibrate?.([80, 40, 120]); }, 1700),
    setTimeout(ende, 3400),
  ];
  j.onclick = ende;
}

start();
