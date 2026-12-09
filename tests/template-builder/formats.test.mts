import assert from "node:assert/strict";
import test from "node:test";
import { applyCase, convertAmount, convertUnit, formatDate, formatNumber, joinList, ratesFrom, roundMoney, unitOf } from "../../src/template-builder/formats.ts";

test("date styles", () => {
  const d = "2026-11-02T18:05:00";
  assert.equal(formatDate(d, "date"), "02-Nov-2026");
  assert.equal(formatDate(d, "date_slash"), "02/11/2026");
  assert.equal(formatDate(d, "date_long"), "02 November 2026");
  assert.equal(formatDate(d, "date_us"), "Nov 02, 2026");
  assert.equal(formatDate(d, "date_iso"), "2026-11-02");
  assert.equal(formatDate(d, "time"), "18:05");
  assert.equal(formatDate(d, "date_ordinal"), "2nd Nov, 2026");
  assert.equal(formatDate("not a date", "date"), "not a date");
});

test("numbers: decimals and grouping", () => {
  assert.equal(formatNumber(123456.5, 2, 2, "en-IN"), "1,23,456.50");
  assert.equal(formatNumber(123456.5, 0, 3, "en-US", false), "123456.5");
  assert.equal(formatNumber(1.2345, 3, 3, "en-US"), "1.235");
});

test("money rounds half away from zero, once", () => {
  assert.equal(roundMoney(1.005), 1.01);
  assert.equal(roundMoney(-2.5, 0), -3);
  assert.equal(roundMoney(2.4449, 2), 2.44);
});

test("case", () => {
  assert.equal(applyCase("MAERSK LINE (india)", "title"), "Maersk Line (India)");
  assert.equal(applyCase("02-Nov-2026", "upper"), "02-NOV-2026");
  assert.equal(applyCase("Abc", undefined), "Abc");
});

test("currency conversion goes through the base currency; a missing rate gives null", () => {
  const rates = ratesFrom(
    [
      { "rate.currency": "USD", "rate.to_base": 83.1 },
      { "rate.currency": "EUR", "rate.to_base": 90.2 },
    ],
    "INR"
  );
  assert.equal(rates.INR, 1);
  assert.equal(convertAmount(2400, "USD", "INR", rates), 199440);
  assert.equal(roundMoney(convertAmount(199440, "INR", "USD", rates)!), 2400);
  assert.equal(roundMoney(convertAmount(100, "EUR", "USD", rates)!), 108.54);
  assert.equal(convertAmount(5, "USD", "USD", rates), 5);
  assert.equal(convertAmount(5, "USD", "JPY", rates), null);
  // The charge's own exchange rate wins over the table.
  assert.equal(convertAmount(10, "USD", "INR", rates, 80), 800);
});

test("weights and volumes print in another unit only when the value carries its unit", async () => {
  const { convertUnit } = await import("../../src/template-builder/formats.ts");
  const lb = convertUnit(1000, "KGS", "lb")!;
  assert.equal(lb.unit, "LBS");
  assert.equal(Math.round(lb.value * 100) / 100, 2204.62);
  assert.equal(Math.round(convertUnit(10, "cbm", "cft")!.value * 100) / 100, 353.15);
  assert.deepEqual(convertUnit(5, "KGS", "kg"), { value: 5, unit: "KGS" });
  assert.equal(convertUnit(5, "PCS", "kg"), null);
  assert.equal(convertUnit(5, "KGS", "cbm"), null);
});

test("joinList keeps the first N and says how many are left out", () => {
  assert.equal(joinList(["A", "B", "C", "D", "E"]), "A, B, C, D, E");
  assert.equal(joinList(["A", "B", "C", "D", "E"], { list_max: 3 }), "A, B, C and 2 more");
  assert.equal(joinList(["A", "B", "C", "D"], { list_max: 2, list_more: "(+{n} containers)" }), "A, B (+2 containers)");
  assert.equal(joinList(["A", "B", "C"], { list_join: "and" }), "A, B and C");
  assert.equal(joinList(["A", "B", "C"], { list_join: "newline", list_max: 2 }), "A\nB\nand 1 more");
  assert.equal(joinList(["A", "", "C"], { list_join: "slash" }), "A / C");
  assert.equal(joinList(["A", "B"], { list_max: 5 }), "A, B");
  assert.equal(joinList([]), "");
});

test("units: tonnes, pounds and kilograms convert through the base unit", () => {
  assert.deepEqual(convertUnit(8400, "KGS", "mt"), { value: 8.4, unit: "MTS" });
  assert.equal(Math.round(convertUnit(2, "MT", "lb")!.value), 4409);
  assert.equal(Math.round(convertUnit(1, "cbm", "cft")!.value * 1000) / 1000, 35.315);
  assert.equal(convertUnit(1, "KGS", "cbm"), null);
  assert.equal(convertUnit(1, "BOXES", "kg"), null);
  assert.equal(unitOf("mts"), "mt");
  assert.equal(unitOf("lb"), "lb");
  assert.equal(unitOf("pallets"), undefined);
});

test("an ISO date or date-time prints the date and time it holds, in any machine time zone", () => {
  assert.equal(formatDate("2026-11-02", "date"), "02-Nov-2026");
  assert.equal(formatDate("2026-11-02T00:10:00+05:30", "date_iso"), "2026-11-02");
  assert.equal(formatDate("2026-11-02T23:30:00+05:30", "datetime"), "02-Nov-2026 23:30");
  assert.equal(formatDate("2026-13-45", "date"), "2026-13-45");
});
