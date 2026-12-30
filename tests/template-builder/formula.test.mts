import assert from "node:assert/strict";
import test from "node:test";
import { amountInWords, amountInWordsIntl, evaluateFormula, fieldLabels, formulaFunctions, formulaRefs } from "../../src/template-builder/formula.ts";

const scope = (values: Record<string, unknown>) => ({ values, listOf: (k: string) => (k.startsWith("charge.") ? "charges" : undefined) });

test("arithmetic, comparisons and functions", () => {
  assert.equal(evaluateFormula("(2 + 3) * 4 / 2 - 1", scope({})).value, 9);
  assert.equal(evaluateFormula("round(2.456, 2)", scope({})).value, 2.46);
  assert.equal(evaluateFormula('if(a > 1, "big", "small")', scope({ a: 2 })).value, "big");
  assert.equal(evaluateFormula('days_between("2026-11-01", "2026-11-10")', scope({})).value, 9);
  const charges = [{ "charge.amount": 100, "charge.currency": "USD" }, { "charge.amount": 50, "charge.currency": "INR" }, { "charge.amount": 20, "charge.currency": "USD" }];
  assert.equal(evaluateFormula("sum(charge.amount)", scope({ charges })).value, 170);
  assert.equal(evaluateFormula("count(charge.amount)", scope({ charges })).value, 3);
  assert.equal(evaluateFormula("max(charge.amount)", scope({ charges })).value, 100);
  assert.equal(evaluateFormula("sum_by(charge.amount, charge.currency)", scope({ charges })).value, "USD 120.00 + INR 50.00");
  const big = { charges: [{ "charge.amount": 1234567, "charge.currency": "USD" }] };
  assert.equal(evaluateFormula("sum_by(charge.amount, charge.currency)", { ...scope(big), grouping: "international" }).value, "USD 1,234,567.00");
  assert.equal(evaluateFormula("sum_by(charge.amount, charge.currency)", scope(big)).value, "USD 12,34,567.00");
});

test("formulas never run code", () => {
  assert.ok(evaluateFormula("alert(1)", scope({})).error);
  assert.ok(evaluateFormula("constructor.constructor('x')()", scope({})).error);
  assert.ok(evaluateFormula("${1+1}", scope({})).error);
  assert.equal(evaluateFormula("1 / 0", scope({})).error, undefined);
});

test("amount in words, Indian and international", () => {
  assert.equal(amountInWords(1250000.5), "Twelve Lakh Fifty Thousand and Fifty Paise Only");
  assert.equal(amountInWordsIntl(1234567.5, "USD"), "USD One Million Two Hundred Thirty Four Thousand Five Hundred Sixty Seven and Fifty Cents Only");
  assert.equal(amountInWordsIntl(0.01), "One Cent Only");
  assert.equal(amountInWordsIntl(0), "Zero Only");
  assert.equal(evaluateFormula('words_intl(2400, "EUR")', scope({})).value, "EUR Two Thousand Four Hundred Only");
});

test("convert() changes currency with the rates the caller gives, and is empty without a rate", () => {
  const rates: Record<string, number> = { INR: 1, USD: 83.1, AED: 22.6 };
  const convert = (a: number, f: string, t: string) => (rates[f] && rates[t] ? (a * rates[f]) / rates[t] : null);
  const s = { ...scope({ "charge.amount": 100, "charge.currency": "USD" }), convert };
  assert.equal(evaluateFormula('convert(100, "USD", "INR")', s).value, 8310);
  assert.equal(evaluateFormula('convert(charge.amount, charge.currency, "AED")', s).value, 367.7);
  assert.equal(evaluateFormula('convert(100, "USD", "EUR")', s).value, null);
  assert.equal(evaluateFormula('convert(100, "USD", "INR")', scope({})).value, null);
  assert.equal(evaluateFormula('round(convert(10, "USD", "INR") * 2, 0)', s).value, 1662);
});

test("lookup() finds a value in the row item's list or a record list", () => {
  const item = { "c.rates": [{ "r.type": "20GP", "r.amount": 1200 }, { "r.type": "40HC", "r.amount": 2100 }], "t.code": "40hc" };
  const s = { values: { tariff: [{ "x.k": "a", "x.v": 7 }] }, item, listOf: () => undefined };
  assert.equal(evaluateFormula("lookup(c.rates, r.type, t.code, r.amount)", s).value, 2100);
  assert.equal(evaluateFormula('lookup(c.rates, r.type, "45HC", r.amount)', s).value, null);
  assert.equal(evaluateFormula('lookup(tariff, x.k, "a", x.v) * 2', s).value, 14);
  assert.ok(evaluateFormula("lookup(c.rates)", s).error);
});

test("+ adds numbers and numeric strings, and joins text", () => {
  assert.equal(evaluateFormula("a + b", scope({ a: "5.00", b: "2.50" })).value, 7.5);
  assert.equal(evaluateFormula("a + b", scope({ a: 5, b: "2" })).value, 7);
  assert.equal(evaluateFormula('"No. " + a', scope({ a: "5" })).value, "No. 5");
  assert.equal(evaluateFormula("a + b", scope({ a: "AB-", b: "5" })).value, "AB-5");
});

test("a field named like an object property reads nothing", () => {
  assert.equal(evaluateFormula("constructor", scope({})).value, undefined);
});

test("amounts in words from 1,000 crore count the crore part in words", () => {
  assert.equal(amountInWords(999e7), "Nine Hundred Ninety Nine Crore Only");
  assert.equal(amountInWords(1000e7), "One Thousand Crore Only");
  assert.equal(amountInWords(25340e7 + 1205000.5), "Twenty Five Thousand Three Hundred Forty Crore Twelve Lakh Five Thousand and Fifty Paise Only");
  assert.equal(amountInWords(100000e7), "One Lakh Crore Only");
});

test("amounts in words round to paise / cents before splitting, so the whole amount carries", () => {
  assert.equal(amountInWords(1.999), "Two Only");
  assert.equal(amountInWords(-1.996), "Minus Two Only");
  assert.equal(amountInWordsIntl(99.995, "USD"), "USD One Hundred Only");
  assert.equal(amountInWords(12.5), "Twelve and Fifty Paise Only");
});

test("lookup() reads its quoted match and value fields, so they count as fields the formula uses", () => {
  assert.deepEqual(formulaRefs('lookup(rows, "code", "A", "secret")'), ["rows", "code", "secret"]);
  assert.deepEqual(formulaFunctions('CONVERT (x, "USD", "INR") + round(y, 2)'), ["convert", "round"]);
});

test("a formula shows its fields' labels, and a very long word does not slow it down", () => {
  const labels: Record<string, string> = { "order.total": "Total", total: "never used" };
  assert.equal(fieldLabels("round(order.total * 2, 1) + total + other.key", (k) => labels[k]), "round(Total * 2, 1) + total + other.key");
  const long = "A".repeat(200_000);
  const started = performance.now();
  assert.equal(fieldLabels(long, () => undefined), long);
  assert.ok(performance.now() - started < 1000);
});
