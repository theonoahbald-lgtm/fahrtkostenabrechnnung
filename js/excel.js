// Excel-Export im Layout der Vereinsvorlage (Fahrtkostenabrechnung).
import { datumLabel, monatLabel, monatName } from "./dates.js";

const MIN_ZEILEN = 21;
const ERSTE = 5;
const DUENN = { style: "thin" };
const RAHMEN = { top: DUENN, left: DUENN, bottom: DUENN, right: DUENN };
const DICK = { style: "medium" };

function rahmenUm(ws, von, bis) {
  const [c1, r1, c2, r2] = [von.col, von.row, bis.col, bis.row];
  for (let r = r1; r <= r2; r++) {
    for (let c = c1; c <= c2; c++) {
      const cell = ws.getCell(r, c);
      cell.border = {
        ...cell.border,
        ...(r === r1 ? { top: DICK } : {}),
        ...(r === r2 ? { bottom: DICK } : {}),
        ...(c === c1 ? { left: DICK } : {}),
        ...(c === c2 ? { right: DICK } : {}),
      };
    }
  }
}

function zeile(ws, r, werte, { fett = false } = {}) {
  ws.mergeCells(r, 2, r, 5);
  ws.mergeCells(r, 6, r, 7);
  const [a, b, f, h] = werte;
  const set = (c, v) => {
    const cell = ws.getCell(r, c);
    if (v !== undefined) cell.value = v;
    cell.border = RAHMEN;
    cell.alignment = { horizontal: c === 1 ? (fett ? "left" : "right") : "center", vertical: "middle" };
    cell.font = { name: "Calibri", size: fett ? 11 : 10, bold: fett };
  };
  set(1, a); set(2, b); for (const c of [3, 4, 5]) set(c); set(6, f); set(7); set(8, h);
}

export function baueWorkbook(ExcelJS, { name, jahr, monat, zeilen }) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Abrechnung", {
    pageSetup: { paperSize: 9, orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  ws.columns = [10, 11, 11, 11, 11, 10, 10, 10].map((width) => ({ width }));

  ws.mergeCells("A1:E1");
  ws.getCell("A1").value = "Fahrtkostenabrechnung";
  ws.getCell("A1").font = { name: "Arial Black", size: 18, bold: true };
  ws.mergeCells("F1:H1");
  ws.getCell("F1").value = "Monat:";
  ws.getCell("F1").font = { name: "Arial", size: 14, bold: true, underline: true };
  ws.getCell("F1").alignment = { horizontal: "center", vertical: "bottom" };
  ws.mergeCells("A2:E2");
  ws.getCell("A2").value = `Name: ${name}`;
  ws.getCell("A2").font = { name: "Arial", size: 14, bold: true };
  ws.mergeCells("F2:H2");
  ws.getCell("F2").value = monatLabel(jahr, monat);
  ws.getCell("F2").font = { name: "Arial", size: 14, bold: true };
  ws.getCell("F2").alignment = { horizontal: "center" };
  ws.getRow(1).height = 30;
  ws.getRow(2).height = 22;
  rahmenUm(ws, { col: 1, row: 2 }, { col: 5, row: 2 });
  rahmenUm(ws, { col: 6, row: 1 }, { col: 8, row: 2 });

  zeile(ws, 4, ["Datum", "Fahrt /von /nach", "Grund", "KM"], { fett: true });

  const anzahl = Math.max(MIN_ZEILEN, zeilen.length);
  const letzte = ERSTE + anzahl - 1;
  let summe = 0;
  for (let i = 0; i < anzahl; i++) {
    const z = zeilen[i];
    if (z) summe += Number(z.km) || 0;
    zeile(ws, ERSTE + i, z ? [datumLabel(z.datum), `${z.von}-${z.nach}`, z.grund, z.km] : []);
  }

  const sumRow = letzte + 2;
  ws.mergeCells(sumRow, 6, sumRow, 7);
  ws.getCell(sumRow, 6).value = "Kilometer gesamt";
  ws.getCell(sumRow, 6).font = { bold: true, size: 10 };
  ws.getCell(sumRow, 6).alignment = { horizontal: "center" };
  ws.getCell(sumRow, 8).value = { formula: `SUM(H${ERSTE}:H${letzte})`, result: summe };
  ws.getCell(sumRow, 8).font = { bold: true, size: 10 };
  ws.getCell(sumRow, 8).alignment = { horizontal: "center" };

  const betragRow = sumRow + 4;
  ws.mergeCells(betragRow, 6, betragRow, 7);
  ws.getCell(betragRow, 6).value = "Betrag";
  ws.getCell(betragRow, 6).font = { bold: true, size: 10 };
  ws.getCell(betragRow, 6).alignment = { horizontal: "center" };
  ws.getCell(betragRow, 8).border = { bottom: DUENN };

  const dankRow = betragRow + 3;
  ws.getCell(dankRow, 2).value = "Betrag dankend erhalten";
  ws.getCell(dankRow, 2).font = { size: 9 };
  const unterschriftRow = dankRow + 1;
  for (let c = 4; c <= 8; c++) ws.getCell(unterschriftRow, c).border = { top: DICK };
  ws.getCell(unterschriftRow, 6).value = "Datum / Unterschrift";
  ws.getCell(unterschriftRow, 6).font = { size: 9 };

  ws.pageSetup.printArea = `A1:H${unterschriftRow}`;
  return wb;
}

const ERSATZ = { ä: "ae", ö: "oe", ü: "ue", Ä: "Ae", Ö: "Oe", Ü: "Ue", ß: "ss" };

export function dateiname(name, jahr, monat) {
  const sauber = name.trim()
    .replace(/[äöüÄÖÜß]/g, (c) => ERSATZ[c])
    .normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  return `Fahrtkosten_${jahr}-${String(monat).padStart(2, "0")}_${sauber || "Spieler"}.xlsx`;
}

export async function exportiere(ExcelJS, daten) {
  const buf = await baueWorkbook(ExcelJS, daten).xlsx.writeBuffer();
  return new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

// Kurzer Begleittext zum Teilen (WhatsApp/Mail) für den Kassierer.
export function teilenText({ name, jahr, monat, km, fahrten }) {
  const wer = name?.trim() ? ` – ${name.trim()}` : "";
  return `Fahrtkosten ${monatName(jahr, monat)}${wer}: ${km} km (${fahrten} ${fahrten === 1 ? "Fahrt" : "Fahrten"}). Abrechnung im Anhang.`;
}
