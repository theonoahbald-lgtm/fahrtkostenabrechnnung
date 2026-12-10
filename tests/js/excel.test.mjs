import { test } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { baueWorkbook, dateiname } from "../../js/excel.js";

const VORLAGE = [
  ["2026-08-02", "Schöntal", "Spiel", 15], ["2026-08-04", "Gommersheim", "Training", 1],
  ["2026-08-06", "Gommersheim", "Training", 1], ["2026-08-09", "Gommersheim", "Spiel", 1],
  ["2026-08-11", "Gommersheim", "Training", 1], ["2026-08-13", "Gommersheim", "Training", 1],
  ["2026-08-15", "Estahl", "Spiel", 28], ["2026-08-18", "Gommersheim", "Training", 1],
  ["2026-08-20", "Gommersheim", "Training", 1], ["2026-08-23", "Gommersheim", "Spiel", 1],
  ["2026-08-25", "Gommersheim", "Training", 1], ["2026-08-27", "Gommersheim", "Training", 1],
  ["2026-08-30", "Deidesheim", "Spiel", 22],
].map(([datum, nach, grund, km]) => ({ datum, von: "Gommersheim", nach, grund, km }));

async function roundtrip(daten) {
  const buf = await baueWorkbook(ExcelJS, daten).xlsx.writeBuffer();
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  return wb.getWorksheet("Abrechnung");
}

test("Vorlage August 26 wird nachgebaut", async () => {
  const ws = await roundtrip({ name: "Max Muster", jahr: 2026, monat: 8, zeilen: VORLAGE });
  assert.equal(ws.getCell("A1").value, "Fahrtkostenabrechnung");
  assert.equal(ws.getCell("F1").value, "Monat:");
  assert.equal(ws.getCell("A2").value, "Name: Max Muster");
  assert.equal(ws.getCell("F2").value, "August 26");
  assert.equal(ws.getCell("A4").value, "Datum");
  assert.equal(ws.getCell("B4").value, "Fahrt /von /nach");
  assert.equal(ws.getCell("F4").value, "Grund");
  assert.equal(ws.getCell("H4").value, "KM");
  assert.equal(ws.getCell("A5").value, "2/ Aug./");
  assert.equal(ws.getCell("B5").value, "Gommersheim-Schöntal");
  assert.equal(ws.getCell("F5").value, "Spiel");
  assert.equal(ws.getCell("H5").value, 15);
  assert.equal(ws.getCell("A17").value, "30/ Aug./");
  assert.equal(ws.getCell("A18").value, null);
  assert.equal(ws.getCell("F27").value, "Kilometer gesamt");
  assert.equal(ws.getCell("H27").value.formula, "SUM(H5:H25)");
  assert.equal(ws.getCell("H27").value.result, 75);
  assert.equal(ws.getCell("A25").border?.bottom?.style, "thin");
});

test("Betrag bleibt leer, Unterschrift vorhanden", async () => {
  const ws = await roundtrip({ name: "Max Muster", jahr: 2026, monat: 8, zeilen: VORLAGE });
  assert.equal(ws.getCell("F31").value, "Betrag");
  assert.equal(ws.getCell("H31").value, null);
  assert.equal(ws.getCell("B34").value, "Betrag dankend erhalten");
  assert.equal(ws.getCell("F35").value, "Datum / Unterschrift");
});

test("mehr als 21 Fahrten → zusätzliche Zeilen, Summe über alle", async () => {
  const zeilen = Array.from({ length: 25 }, (_, i) => ({
    datum: `2026-08-${String(i + 1).padStart(2, "0")}`, von: "A", nach: "B", grund: "Training", km: 2,
  }));
  const ws = await roundtrip({ name: "Max Muster", jahr: 2026, monat: 8, zeilen });
  assert.equal(ws.getCell("A29").value, "25/ Aug./");
  assert.equal(ws.getCell("F31").value, "Kilometer gesamt");
  assert.equal(ws.getCell("H31").value.formula, "SUM(H5:H29)");
  assert.equal(ws.getCell("H31").value.result, 50);
});

test("Umlaute: Excel behält sie, Dateiname bereinigt", async () => {
  const ws = await roundtrip({ name: "Jürgen Möller", jahr: 2026, monat: 8, zeilen: VORLAGE });
  assert.equal(ws.getCell("A2").value, "Name: Jürgen Möller");
  assert.equal(dateiname("Jürgen Möller", 2026, 8), "Fahrtkosten_2026-08_Juergen_Moeller.xlsx");
  assert.equal(dateiname("  Max   Straß ", 2027, 1), "Fahrtkosten_2027-01_Max_Strass.xlsx");
});

test("teilenText: Kurztext für den Kassierer", async () => {
  const { teilenText } = await import("../../js/excel.js");
  assert.equal(
    teilenText({ name: "Max Muster", jahr: 2026, monat: 8, km: 75, fahrten: 13 }),
    "Fahrtkosten August 2026 – Max Muster: 75 km (13 Fahrten). Abrechnung im Anhang.",
  );
  assert.equal(
    teilenText({ name: " ", jahr: 2026, monat: 12, km: 15, fahrten: 1 }),
    "Fahrtkosten Dezember 2026: 15 km (1 Fahrt). Abrechnung im Anhang.",
  );
});
