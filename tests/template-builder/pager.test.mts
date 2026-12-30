import assert from "node:assert/strict";
import test from "node:test";
import { letterAt, planPages, type PagerBlock, type PagerMeasures, type PagerRow } from "../../src/template-builder/pager.ts";

// Recorded measurements: block heights, table rows and column parts, as the browser would report them (px).
function measures(heights: Record<string, number>, tables: Record<string, { head: number; rows: PagerRow[] }> = {}, parts: Record<string, number> = {}): PagerMeasures {
  return {
    height: (k) => heights[k] ?? (tables[k] ? tables[k].head + tables[k].rows.reduce((s, r) => s + r.h, 0) : 0),
    parts: (id) => parts[id] ?? 0,
    table: (k) => tables[k] ?? null,
  };
}
const rows = (n: number, h = 20, extra: (i: number) => Partial<PagerRow> = () => ({})): PagerRow[] => Array.from({ length: n }, (_, i) => ({ h, item: true, ...extra(i) }));
const block = (id: string, more: Partial<PagerBlock> = {}): PagerBlock => ({ id, type: "Text", printOn: "once", ...more });
const table = (id: string, t: Partial<NonNullable<PagerBlock["table"]>> = {}, more: Partial<PagerBlock> = {}): PagerBlock => ({
  id,
  type: "Table",
  printOn: "once",
  table: { annexed: false, annexWhenOverflowing: false, repeating: true, repeatHeader: true, ...t },
  ...more,
});
const input = (blocks: PagerBlock[], usable = 1000, more = {}) => ({ usable, minLeft: 0, contText: 0, blocks, ...more });
// Page by page: block index, or "index:from-to" for a table slice.
const shape = (plan: ReturnType<typeof planPages>) => plan.pages.map((p) => p.items.map((it) => (it.slice && it.slice.to !== Number.MAX_SAFE_INTEGER ? `${it.index}:${it.slice.from}-${it.slice.to}` : String(it.index))));

test("blocks that fit share a page; a block that does not fit moves whole to the next page", () => {
  const plan = planPages(input([block("a"), block("b"), block("c")]), measures({ a: 400, b: 500, c: 300 }));
  assert.deepEqual(shape(plan), [["0", "1"], ["2"]]);
  assert.equal(plan.bodyEnd, 1);
});

test("bands and every-page blocks take their room on each page", () => {
  const blocks = [block("logo", { printOn: "every" }), block("a"), block("b")];
  const plan = planPages(input(blocks), measures({ logo: 100, a: 450, b: 450, "bands-first": 100, "bands-middle": 100 }));
  assert.deepEqual(shape(plan), [["1"], ["2"]]);
});

test("a page break starts a new page; a minimum space left starts one too", () => {
  assert.deepEqual(shape(planPages(input([block("a"), block("pb", { type: "PageBreak" }), block("b")]), measures({ a: 10, b: 10 }))), [["0"], ["2"]]);
  assert.deepEqual(shape(planPages(input([block("a"), block("b")], 1000, { minLeft: 200 }), measures({ a: 850, b: 50 }))), [["0"], ["1"]]);
});

test("a long table splits between rows and repeats its header; the slices cover every row once", () => {
  const t = { head: 30, rows: rows(100) };
  const plan = planPages(input([block("a"), table("t")]), measures({ a: 200 }, { t }));
  const slices = plan.pages.flatMap((p) => p.items.filter((it) => it.slice).map((it) => it.slice!));
  assert.equal(slices[0].from, 0);
  assert.equal(slices.at(-1)!.to, 100);
  slices.slice(1).forEach((s, i) => assert.equal(s.from, slices[i].to));
  // Page 1: 1000 - 200 - 30 header = 770 → 38 rows; later pages 970 / 20 → 48 rows.
  assert.deepEqual(shape(plan)[0], ["0", "1:0-38"]);
  assert.deepEqual(shape(plan)[1], ["1:38-86"]);
  assert.ok(slices.slice(1).every((s) => s.continued));
});

test("an item with sub-items merged beside it moves on whole, unless it is longer than a third of a page", () => {
  // Page 1 has room for rows 0–37. A 4-row merged item at rows 35–38 moves to page 2 whole.
  const short = { head: 30, rows: rows(60, 20, (i) => (i >= 35 && i < 38 ? { keep: true } : {})) };
  assert.deepEqual(shape(planPages(input([block("a"), table("t")]), measures({ a: 200 }, { t: short })))[0], ["0", "1:0-35"]);
  // A 20-row merged item (400 px of a 1000 px page) at rows 30–49 splits at the page end instead.
  const long = { head: 30, rows: rows(60, 20, (i) => (i >= 30 && i < 49 ? { keep: true } : {})) };
  assert.deepEqual(shape(planPages(input([block("a"), table("t")]), measures({ a: 200 }, { t: long })))[0], ["0", "1:0-38"]);
});

test("a group heading never ends a page", () => {
  // Rows 0–37 fit on page 1; row 37 is a group heading, so it moves to page 2 with its first row.
  const t = { head: 30, rows: rows(60, 20, (i) => (i === 37 ? { group: true, item: false } : {})) };
  const plan = planPages(input([block("a"), table("t")]), measures({ a: 200 }, { t }));
  assert.deepEqual(shape(plan)[0], ["0", "1:0-37"]);
});

test("keep at least N rows together on both sides of a break", () => {
  // 3 rows would fit at the bottom of page 1: with keep 5 the table starts on page 2.
  const t = { head: 0, rows: rows(30) };
  const tight = planPages(input([block("a"), table("t", { keepRows: 5 })]), measures({ a: 940 }, { t }));
  assert.deepEqual(shape(tight)[0], ["0"]);
  // 48 fit, 2 would be left: rows are pulled over so at least 5 go to the next page.
  const t2 = { head: 0, rows: rows(51) };
  const pulled = planPages(input([table("t", { keepRows: 5 })]), measures({}, { t: t2 }));
  assert.deepEqual(shape(pulled), [["0:0-46"], ["0:46-51"]]);
  const t3 = { head: 0, rows: rows(51) };
  assert.deepEqual(shape(planPages(input([table("t")]), measures({}, { t: t3 }))), [["0:0-50"], ["0:50-51"]]);
});

test("most rows on the first page, and keep on one page", () => {
  const t = { head: 0, rows: rows(20) };
  assert.deepEqual(shape(planPages(input([table("t", { maxFirstPage: 5 })]), measures({}, { t }))), [["0:0-5"], ["0:5-20"]]);
  const big = { head: 0, rows: rows(30) };
  assert.deepEqual(shape(planPages(input([block("a"), table("t", { keepTogether: true })]), measures({ a: 500 }, { t: big }))), [["0"], ["1"]]);
});

test("an annexure: a note in place and the table on its own page after the document and its last-page blocks", () => {
  const t = { head: 20, rows: rows(40) };
  const blocks = [block("a"), table("t", { annexed: true }), block("sign", { printOn: "last" })];
  const plan = planPages(input(blocks), measures({ a: 100, sign: 50, "t:note": 15 }, { t, "t:annex": t }));
  assert.equal(plan.pages[0].items[1].slice?.annex?.role, "note");
  assert.equal(plan.bodyEnd, 0);
  const annexPage = plan.pages[1].items[0];
  assert.equal(annexPage.slice?.annex?.role, "annex");
  assert.equal(annexPage.slice?.annex?.letter, "A");
});

test("an annexure that keeps its first items in place", () => {
  const t = { head: 20, rows: rows(12) };
  const plan = planPages(input([table("t", { annexed: true, keepFirst: true, maxItems: 4 })]), measures({ "t:note": 15 }, { t, "t:annex": t }));
  assert.deepEqual(plan.pages[0].items[0].slice?.annex, { letter: "A", role: "in_place" });
  assert.equal(plan.pages[0].items[0].slice?.to, 4);
  assert.equal(plan.pages[1].items[0].slice?.from, 4);
});

test("items kept in place that are taller than a page go to the annexure, so no row is lost", () => {
  const plan = (h: number, before = 0) => {
    const t = { head: 0, rows: rows(6, h) };
    const blocks = [...(before ? [block("a")] : []), table("t", { annexed: true, keepFirst: true, maxItems: 4 })];
    const items = planPages(input(blocks), measures({ a: before, "t:note": 15 }, { t, "t:annex": t })).pages.flatMap((p) => p.items);
    return items.filter((i) => i.slice).map((i) => `${i.slice!.annex?.role}:${i.slice!.from}-${Math.min(6, i.slice!.to)}`);
  };
  assert.deepEqual(plan(200), ["in_place:0-4", "annex:4-6"]);
  assert.deepEqual(plan(300), ["in_place:0-3", "annex:3-6"]);
  assert.deepEqual(plan(300, 500), ["in_place:0-3", "annex:3-6"]);
  assert.equal(plan(1100)[0], "note:0-6");
});

test("what follows a last row taller than a page starts on a new page", () => {
  const plan = (h: number) => shape(planPages(input([table("t"), block("a")]), measures({ a: 100 }, { t: { head: 0, rows: [...rows(1, 300), ...rows(1, h)] } })));
  assert.deepEqual(plan(900), [["0:0-1"], ["0:1-2", "1"]]);
  assert.deepEqual(plan(1100), [["0:0-1"], ["0:1-2"], ["1"]]);
});

test("letters go on after Z", () => {
  assert.deepEqual([0, 25, 26, 51, 52].map(letterAt), ["A", "Z", "AA", "AZ", "BA"]);
});

test("a kept-together annexure or block longer than a page adds no empty page after it", () => {
  const t = { head: 0, rows: rows(11, 100) };
  const annex = planPages(input([table("t", { annexed: true, keepTogether: true })]), measures({ "t:note": 15 }, { t, "t:annex": t }));
  assert.deepEqual(annex.pages.map((p) => p.items.map((i) => i.slice?.annex?.role)), [["note"], ["annex"]]);
  assert.equal(planPages(input([block("a")]), measures({ a: 1100 })).pages.length, 1);
});

test("last-page blocks that do not fit get a page of their own", () => {
  const plan = planPages(input([block("a"), block("sign", { printOn: "last" })]), measures({ a: 980, sign: 50 }));
  assert.equal(plan.pages.length, 2);
  assert.equal(plan.bodyEnd, 1);
});

test("column parts of a too-wide table print in turn, each part after the first on a new page", () => {
  const plan = planPages(input([table("t")]), measures({ "t#0": 200, "t#1": 200 }, { "t#0": { head: 0, rows: rows(10) }, "t#1": { head: 0, rows: rows(10) } }, { t: 2 }));
  assert.equal(plan.pages.length, 2);
  assert.deepEqual(plan.pages.map((p) => p.items[0].slice?.chunk), [0, 1]);
});

test("pulling rows back for keep-rows never leaves a group heading last on a page", () => {
  const t = { head: 0, rows: rows(8, 20, (i) => (i === 4 ? { group: true, item: false } : {})) };
  assert.deepEqual(shape(planPages(input([table("t", { keepRows: 3 })], 150), measures({}, { t }))), [["0:0-4"], ["0:4-8"]]);
});

test("last-page bands that do not fit under the last annexure rows get a page of their own", () => {
  const t = { head: 0, rows: rows(1, 900) };
  const blocks = [block("a"), table("t", { annexed: true })];
  const heights = { a: 100, "t:note": 15, "bands-first": 0, "bands-middle": 0, "bands-last": 300 };
  const plan = planPages(input(blocks), measures(heights, { t, "t:annex": t }));
  assert.equal(plan.pages.length, 3, "document, annexure, then a page for the last-page bands");
  assert.deepEqual(plan.pages[2].items, []);
  const fits = planPages(input(blocks), measures({ ...heights, "bands-last": 50 }, { t, "t:annex": t }));
  assert.equal(fits.pages.length, 2);
});

test("a kept-together annexure whose first items print in place starts after them", () => {
  const t = { head: 10, rows: rows(6, 20) };
  const blocks = [table("t", { annexed: true, keepFirst: true, maxItems: 4, keepTogether: true })];
  const plan = planPages(input(blocks), measures({ "t:note": 15 }, { t, "t:annex": t }));
  assert.deepEqual(plan.pages[0].items[0].slice && [plan.pages[0].items[0].slice.from, plan.pages[0].items[0].slice.to], [0, 4]);
  assert.equal(plan.pages[1].items[0].slice?.from, 4);
});
