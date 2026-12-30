import assert from "node:assert/strict";
import test from "node:test";
import {
  columnPercents,
  columnsDefaults,
  COLUMN_TYPES,
  equalWidths,
  insertColumn,
  keepColumns,
  MAX_COLUMNS,
  parseWidths,
  removeColumn,
  rowLike,
  setColumnStyle,
} from "../../src/template-builder/columns.ts";

test("each palette tile starts with its layout", () => {
  assert.deepEqual(columnPercents(columnsDefaults(COLUMN_TYPES.Columns1.layout)), [100]);
  assert.deepEqual(columnPercents(columnsDefaults(COLUMN_TYPES.Columns2.layout)), [50, 50]);
  assert.deepEqual(columnPercents(columnsDefaults(COLUMN_TYPES.Columns3.layout)), [33.33, 33.33, 33.33]);
  assert.deepEqual(columnPercents(columnsDefaults(COLUMN_TYPES.Columns37.layout)), [30, 70]);
});

test("custom widths are shares of the row; an invalid value falls back to two equal columns", () => {
  assert.deepEqual(columnPercents({ layout: "custom", widths: "28, 28, 44" }), [28, 28, 44]);
  assert.deepEqual(columnPercents({ layout: "custom", widths: "1/3" }), [25, 75]);
  assert.deepEqual(columnPercents({ layout: "custom", widths: "x" }), [50, 50]);
  assert.deepEqual(parseWidths("1,1,1,1,1,1"), [1, 1, 1, 1, 1, 1]);
  assert.equal(parseWidths("1,1,1,1,1,1,1"), null);
  assert.equal(parseWidths("0,1"), null);
});

test("insert a column: empty, an equal share, the others shrink in proportion and keep their blocks and looks", () => {
  const p = { ...columnsDefaults("3/7"), col1: ["a"], col2: ["b"], col_styles: [null, { fill: "#eee" }] };
  const left = insertColumn(p, 0)!;
  assert.deepEqual(columnPercents(left as never), [33.33, 20, 46.67]);
  assert.deepEqual([left.col1, left.col2, left.col3], [[], ["a"], ["b"]]);
  assert.deepEqual(left.col_styles, [null, null, { fill: "#eee" }]);
  const right = insertColumn(p, 2)!;
  assert.deepEqual(columnPercents(right as never), [20, 46.67, 33.33]);
  assert.deepEqual([right.col1, right.col2, right.col3], [["a"], ["b"], []]);
  const full = { ...columnsDefaults("6") };
  assert.equal(columnPercents(full).length, MAX_COLUMNS);
  assert.equal(insertColumn(full, 1), null);
});

test("remove a column: its blocks and width go to the column before it (after it, for the first)", () => {
  const p = { ...columnsDefaults("3"), col1: ["a"], col2: ["b"], col3: ["c"], col_styles: [{ fill: "#111" }, null, { border: "box" as const }] };
  const mid = removeColumn(p, 1)!;
  assert.deepEqual(columnPercents(mid as never), [66.67, 33.33]);
  assert.deepEqual([mid.col1, mid.col2, mid.col3], [["a", "b"], ["c"], []]);
  assert.deepEqual(mid.col_styles, [{ fill: "#111" }, { border: "box" }]);
  const first = removeColumn(p, 0)!;
  assert.deepEqual([first.col1, first.col2], [["a", "b"], ["c"]]);
  assert.equal(removeColumn(columnsDefaults("1"), 0), null);
});

test("same widths go back to the preset; one column's look is kept apart and dropped when empty", () => {
  assert.deepEqual(equalWidths({ layout: "custom", widths: "20, 80" }), { layout: "2", widths: "" });
  assert.deepEqual(equalWidths({ layout: "custom", widths: "1,2,3,4,5" }), { layout: "5", widths: "" });
  const p = { ...columnsDefaults("2") };
  const styled = setColumnStyle(p, 1, { fill: "#f2f3f5", padding_mm: 2 });
  assert.deepEqual(styled.col_styles, [null, { fill: "#f2f3f5", padding_mm: 2 }]);
  assert.deepEqual(setColumnStyle({ ...p, ...styled }, 1, { fill: undefined, padding_mm: undefined }), { col_styles: undefined });
});

test("a row added below has the same widths, gap, lines and column looks, and no blocks", () => {
  const p = { ...columnsDefaults("custom"), widths: "28, 72", gap_mm: 0, lines: "all" as const, col1: ["x"], col_styles: [{ fill: "#eee" }] };
  const next = rowLike(p);
  assert.deepEqual(columnPercents(next), [28, 72]);
  assert.equal(next.gap_mm, 0);
  assert.equal(next.lines, "all");
  assert.deepEqual(next.col1, []);
  assert.deepEqual(next.col_styles, [{ fill: "#eee" }]);
  assert.notEqual(next.col_styles, p.col_styles);
});

test("fewer columns move the removed columns' blocks into the last column kept", () => {
  const p = { col1: ["a"], col2: ["b"], col3: ["c", "d"], col4: [] };
  assert.deepEqual(keepColumns(p, 2), { col2: ["b", "c", "d"], col3: [], col4: [], col5: [], col6: [] });
  assert.deepEqual(keepColumns(p, 1), { col1: ["a", "b", "c", "d"], col2: [], col3: [], col4: [], col5: [], col6: [] });
  assert.deepEqual(keepColumns(p, 3), {});
});

test("uploaded images used by a design, at any depth, each once", async () => {
  const { assetsUsed, checkImageFile } = await import("../../src/template-builder/assets.ts");
  const design = {
    content: [
      { type: "Image", props: { asset_id: "a1" } },
      { type: "Header", props: { items: [{ type: "Letterhead", props: { logo_asset_id: "a2" } }] } },
      { type: "Columns2", props: { col1: [{ type: "Stamp", props: { asset_id: "a1" } }] } },
    ],
  };
  assert.deepEqual(assetsUsed(design), ["a1", "a2"]);
  assert.equal(checkImageFile({ type: "image/png", size: 1000 }), null);
  assert.match(checkImageFile({ type: "image/gif", size: 1000 })!, /PNG, JPG or SVG/);
  assert.match(checkImageFile({ type: "image/png", size: 3 * 1024 * 1024 })!, /limit is 2 MB/);
});

test("custom widths must be finite", () => {
  assert.equal(parseWidths("Infinity,1"), null);
  assert.equal(parseWidths("1e400,1"), null);
  assert.equal(parseWidths("1e308,1e308"), null);
});
