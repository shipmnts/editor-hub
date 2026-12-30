import assert from "node:assert/strict";
import test from "node:test";
import { addPage, deletePage, onDesignPage, pageCount, pageLists, pageNumbers, pageOfBlock, sheetLabel, usesPageLists } from "../../src/template-builder/pages.ts";
import { planPages, type PagerBlock, type PagerMeasures } from "../../src/template-builder/pager.ts";
import type { CmsComponentData } from "../../src/template-builder/types.ts";

const c = (type: string, id: string, rules: Record<string, unknown> = {}) => ({ type, props: { id, rules } }) as unknown as CmsComponentData;
const ids = (content: CmsComponentData[]) => content.map((x) => String(x.props.id));

test("pages are the stretches between Page breaks", () => {
  const content = [c("Header", "h"), c("Text", "a"), c("PageBreak", "b1"), c("Text", "b"), c("PageBreak", "b2")];
  assert.equal(pageCount(content), 3);
  assert.deepEqual(pageNumbers(content), [1, 1, 2, 2, 3]);
});

test("Add page appends an empty page; Delete page removes its blocks and its break, keeping shared ones", () => {
  const content = [c("Header", "h", { pages: [1, 3] }), c("Text", "a"), c("PageBreak", "b1"), c("Text", "b"), c("Letterhead", "lh", { print_on: "every" })];
  const added = addPage(content, "b2");
  assert.equal(pageCount(added), 3);
  assert.deepEqual(ids(added).slice(-1), ["b2"]);

  const withThird = [...added, c("Text", "c")];
  const noSecond = deletePage(withThird, 2);
  assert.deepEqual(ids(noSecond), ["h", "a", "lh", "b2", "c"]);
  // The header that printed on pages 1 and 3 now prints on 1 and 2 (old page 3 moved up).
  assert.deepEqual((noSecond[0].props.rules as { pages: number[] }).pages, [1, 2]);

  const noFirst = deletePage(withThird, 1);
  assert.deepEqual(ids(noFirst), ["h", "b", "lh", "b2", "c"]);
  assert.equal(deletePage([c("Text", "only")], 1).length, 1, "the only page cannot be deleted");
});

test("Apply to all pages: no list prints everywhere, a list only on its pages", () => {
  assert.equal(onDesignPage(undefined, 4), true);
  assert.equal(onDesignPage({ pages: [1, 3] }, 2), false);
  assert.equal(onDesignPage({ pages: [] }, 1), false);
  assert.equal(usesPageLists([c("Header", "h", { pages: [2] })]), true);
  assert.equal(usesPageLists([c("Header", "h")]), false);
});

test("the pager knows each printed page's own page, and reserves band space per page", () => {
  const measures = (h: Record<string, number>): PagerMeasures => ({ height: (k) => h[k] ?? 0, parts: () => 0, table: () => null });
  const block = (id: string, more: Partial<PagerBlock> = {}): PagerBlock => ({ id, type: "Text", printOn: "once", ...more });
  const blocks = [block("a"), block("b"), block("pb", { type: "PageBreak" }), block("c")];
  // Page 1 has a tall header (300), page 2 none: "a" + "b" (2 × 400) overflow page 1, so "b" goes to a second sheet.
  const plan = planPages(
    { usable: 1000, minLeft: 0, contText: 0, blocks, pagedBands: true },
    measures({ a: 400, b: 400, c: 900, "bands-first-p1": 300, "bands-middle-p1": 300, "bands-first-p2": 0, "bands-middle-p2": 0 })
  );
  assert.deepEqual(
    plan.pages.map((p) => [p.designPage, p.items.map((i) => i.index)]),
    [
      [1, [0]],
      [1, [1]],
      [2, [3]],
    ]
  );
});

test("the breadcrumb page of a block, nested ones included", () => {
  const inner = { type: "Text", props: { id: "in" } } as unknown as CmsComponentData;
  const cols = { type: "Columns", props: { id: "cols", columns: [{ items: [inner] }] } } as unknown as CmsComponentData;
  const content = [c("Header", "h"), c("Text", "a"), c("PageBreak", "b1"), cols];
  assert.equal(pageOfBlock(content, "a"), 1);
  assert.equal(pageOfBlock(content, "in"), 2);
  assert.equal(pageOfBlock(content, "h"), "all");
  assert.equal(pageOfBlock(content, "nope"), null);
});

test("a letterhead inside the Header limited to some pages counts, and Delete page renumbers it", () => {
  const lh = { type: "Letterhead", props: { id: "lh", rules: { print_on: "every", pages: [1, 3] } } };
  const header = { type: "Header", props: { id: "h", items: [lh], rules: { print_on: "every" } } } as unknown as CmsComponentData;
  const content = [header, c("Text", "a"), c("PageBreak", "b1"), c("Text", "b"), c("PageBreak", "b2"), c("Text", "c")];
  assert.equal(usesPageLists(content), true);
  assert.deepEqual(pageLists(content), { lh: [1, 3] });
  const after = deletePage(content, 2);
  assert.deepEqual(ids(after), ["h", "a", "b2", "c"]);
  assert.deepEqual(pageLists(after), { lh: [1, 2] });
  assert.deepEqual(pageLists(content), { lh: [1, 3] }, "the design passed in is not changed");
});

test("canvas sheets are labelled by their page when a page runs onto more sheets", () => {
  assert.equal(sheetLabel([1, 2], 1), "Page 2 of 2");
  assert.equal(sheetLabel([1, 1, 2], 0), "Page 1 · sheet 1 of 3");
  assert.equal(sheetLabel([1, 1, 2], 1), "Page 1 (continued) · sheet 2 of 3");
  assert.equal(sheetLabel([1, 1, 2], 2), "Page 2 · sheet 3 of 3");
});
