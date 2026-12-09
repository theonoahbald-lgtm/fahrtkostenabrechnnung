import { test } from "node:test";
import assert from "node:assert/strict";
import { trainingsTage, saisonFuer, saisonsFuerMonat, datumLabel, monatLabel } from "../../js/dates.js";

test("trainingsTage August 2026 Di+Do wie Vorlage", () => {
  assert.deepEqual(trainingsTage(2026, 8, [2, 4]), [
    "2026-08-04", "2026-08-06", "2026-08-11", "2026-08-13",
    "2026-08-18", "2026-08-20", "2026-08-25", "2026-08-27",
  ]);
});

test("trainingsTage über Zeitumstellung (März/Oktober)", () => {
  assert.equal(trainingsTage(2027, 3, [2])[4], "2027-03-30");
  assert.equal(trainingsTage(2026, 10, [4]).at(-1), "2026-10-29");
});

test("datumLabel und monatLabel", () => {
  assert.equal(datumLabel("2026-08-02"), "2/ Aug./");
  assert.equal(datumLabel("2026-03-05"), "5/ März/");
  assert.equal(monatLabel(2026, 8), "August 26");
  assert.equal(monatLabel(2027, 1), "Januar 27");
});

test("Saison-Regel", () => {
  assert.equal(saisonFuer("2026-06-30"), "2526");
  assert.equal(saisonFuer("2026-07-01"), "2627");
  assert.deepEqual(saisonsFuerMonat(2026, 6), ["2526"]);
  assert.deepEqual(saisonsFuerMonat(2026, 7), ["2627"]);
});
