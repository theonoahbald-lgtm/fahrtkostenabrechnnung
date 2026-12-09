// Datums-Hilfen. Alle Berechnungen in UTC, damit Sommerzeit keine Rolle spielt.

const MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli",
  "August", "September", "Oktober", "November", "Dezember"];
const KUERZEL = ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli",
  "Aug.", "Sep.", "Okt.", "Nov.", "Dez."];
export const WOCHENTAGE = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];

const pad = (n) => String(n).padStart(2, "0");
export const iso = (jahr, monat, tag) => `${jahr}-${pad(monat)}-${pad(tag)}`;

export function parseIso(isoDatum) {
  const [j, m, t] = isoDatum.split("-").map(Number);
  return new Date(Date.UTC(j, m - 1, t));
}

export function wochentag(isoDatum) {
  return WOCHENTAGE[parseIso(isoDatum).getUTCDay()];
}

export function trainingsTage(jahr, monat, wochentage) {
  const tage = new Date(Date.UTC(jahr, monat, 0)).getUTCDate();
  const out = [];
  for (let t = 1; t <= tage; t++) {
    if (wochentage.includes(new Date(Date.UTC(jahr, monat - 1, t)).getUTCDay())) out.push(iso(jahr, monat, t));
  }
  return out;
}

export function saisonFuer(isoDatum) {
  const [j, m] = isoDatum.split("-").map(Number);
  const start = m >= 7 ? j : j - 1;
  return `${pad(start % 100)}${pad((start + 1) % 100)}`;
}

export function saisonsFuerMonat(jahr, monat) {
  return [saisonFuer(iso(jahr, monat, 1))];
}

export function datumLabel(isoDatum) {
  const [, m, t] = isoDatum.split("-").map(Number);
  return `${t}/ ${KUERZEL[m - 1]}/`;
}

export function monatLabel(jahr, monat) {
  return `${MONATE[monat - 1]} ${pad(jahr % 100)}`;
}

export function monatName(jahr, monat) {
  return `${MONATE[monat - 1]} ${jahr}`;
}
