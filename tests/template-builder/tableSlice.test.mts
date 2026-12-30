import assert from "node:assert/strict";
import test from "node:test";
import { sliceRows } from "../../src/template-builder/tableSlice.ts";

type C = { text: string; rowSpan: number; col?: number };
// An item ("THC") merged beside its 4 sub-items: the first row holds the merged cell, the others had it removed.
const merged = { cell: { text: "THC", rowSpan: 4, col: 0 } };
const body = [
  { cells: [{ text: "THC", rowSpan: 4, col: 0 }, { text: "r1", rowSpan: 1, col: 1 }] },
  { cells: [{ text: "r2", rowSpan: 1, col: 1 }], merged: [merged], mergedLeft: 3 },
  { cells: [{ text: "r3", rowSpan: 1, col: 1 }], merged: [merged], mergedLeft: 2 },
  { cells: [{ text: "r4", rowSpan: 1, col: 1 }], merged: [merged], mergedLeft: 1 },
];
const texts = (rows: { cells: C[] }[]) => rows.map((r) => r.cells.map((c) => `${c.text}/${c.rowSpan}`));

test("a page ending inside a merge stops the merge there", () => {
  assert.deepEqual(texts(sliceRows(body, 0, 2)), [["THC/2", "r1/1"], ["r2/1"]]);
});

test("a page starting inside a merge prints the merged cells again on its first row", () => {
  assert.deepEqual(texts(sliceRows(body, 2, 4)), [["THC/2", "r3/1"], ["r4/1"]]);
  assert.deepEqual(texts(sliceRows(body, 1, 2)), [["THC/1", "r2/1"]]);
  assert.deepEqual(body[2].cells.length, 1);
});

test("a repeated merged cell goes before the first cell of a later column, not at an index", () => {
  const cell = { text: "THC", rowSpan: 3, col: 1 };
  const rows = [{ cells: [{ text: "r1", rowSpan: 1, col: 2 }], merged: [{ cell }], mergedLeft: 2 }];
  assert.deepEqual(texts(sliceRows(rows, 0, 1)), [["THC/1", "r1/1"]]);
  const later = [{ cells: [{ text: "a", rowSpan: 1, col: 0 }, { text: "r1", rowSpan: 1, col: 2 }], merged: [{ cell }], mergedLeft: 2 }];
  assert.deepEqual(texts(sliceRows(later, 0, 1)), [["a/1", "THC/1", "r1/1"]]);
});
