import assert from "node:assert/strict";
import test from "node:test";
import { fromPx, toPx } from "../../src/template-builder/units.ts";

test("the px shown for a stored mm or pt value maps back to the same value", () => {
  for (const mm of [10, 12, 15, 20, 40]) assert.equal(fromPx(toPx(mm, "mm"), "mm"), mm);
  for (const pt of [10, 11, 12, 14]) assert.equal(fromPx(toPx(pt, "pt"), "pt"), pt);
  assert.equal(fromPx(toPx(0.75, "pt"), "pt"), 0.75);
  assert.equal(fromPx(38, "mm"), 10);
});

test("a px between whole values gives the nearest quarter", () => {
  assert.equal(fromPx(1, "mm"), 0.25);
  assert.equal(fromPx(6, "mm"), 1.5);
});
