import assert from "node:assert/strict";
import test from "node:test";
import {
  parseClipboardTable,
  applyMinWidths,
  expandColumns,
  applyTableEdit,
  resizeWidths,
  toPercents,
  wideChunks,
  boxesToColumns,
  cellPreview,
  deleteColumn,
  shiftWidths,
  deleteRow,
  fixedLayout,
  insertColumn,
  insertRow,
  normalizeDesign,
  normalizeTable,
  setSpan,
  shiftRowIndexes,
  spanCells,
} from "../../src/template-builder/grid.ts";

test("a cell can span the columns to its right, and a new span splits the ones it covers", () => {
  const row = { cells: ["Title", "", "", ""] };
  const wide = setSpan(row, 4, 0, 3);
  assert.deepEqual(wide.spans, [3, 0, 0, 1]);
  assert.deepEqual(spanCells(wide, 4), [{ c: 0, span: 3 }, { c: 3, span: 1 }]);
  assert.deepEqual(setSpan(wide, 4, 0, 1).spans, undefined);
  // A span starting inside an older one takes over and frees the rest.
  assert.deepEqual(setSpan(setSpan(row, 4, 1, 3), 4, 0, 2).spans, [2, 0, 1, 1]);
  // Clipped to the columns left.
  assert.deepEqual(setSpan(row, 4, 2, 9).spans, [1, 1, 2, 0]);
});

test("adding or removing a column inside a span grows or shrinks it", () => {
  const rows = [{ cells: ["Amount in words", "", "Total"], spans: [2, 0, 1] }];
  const grown = insertColumn(rows, 1);
  assert.deepEqual(grown[0].spans, [3, 0, 0, 1]);
  assert.deepEqual(grown[0].cells, ["Amount in words", "", "", "Total"]);
  assert.deepEqual(insertColumn(rows, 2)[0].spans, [2, 0, 1, 1]);
  assert.deepEqual(deleteColumn(grown, 2)[0].spans, [2, 0, 1]);
  // Removing the span's first column keeps its text in the next one.
  const cut = deleteColumn(rows, 0)[0];
  assert.deepEqual(cut.cells, ["Amount in words", "Total"]);
  assert.equal(cut.spans, undefined);
});

test("designs from the short-lived row-box format convert back to columns with spans", () => {
  const { widths, spans } = fixedLayout([{ cells: ["A", "B"], split: [3, 7] }, { cells: ["C", "D", "E"] }, { cells: ["F"] }] as never);
  assert.deepEqual(widths, [30, 3.33, 33.34, 33.33]);
  assert.deepEqual(spans, [[1, 3], [2, 1, 1], [4]]);
  const out = normalizeTable({ format: "fixed" as const, grid: { columns: 2, rows: [{ cells: ["A", "B"], split: [1, 3] }, { cells: ["C", "D"] }] as never } });
  assert.deepEqual(out.grid.rows, [{ cells: ["A", "B", ""], spans: [1, 2, 0] }, { cells: ["C", "", "D"], spans: [2, 0, 1] }]);
  assert.equal(out.grid.columns, 3);
  assert.equal((out as { widths?: string }).widths, "25,25,50");
  const cols = boxesToColumns([{ cells: ["A"] }, { cells: ["B", "C"] }] as never);
  assert.equal(cols.columns, 2);
});

test("a new row is one empty cell per column", () => {
  assert.deepEqual(insertRow([{ cells: ["A", "B"] }], 2, 1)[1], { cells: ["", ""] });
  assert.deepEqual(deleteRow([{ cells: ["A"] }, { cells: ["B"] }], 0), [{ cells: ["B"] }]);
});

test("old designs with merged cells are converted on load", () => {
  // A horizontal merge becomes a span in every format; column widths and mm columns are kept.
  const form = normalizeTable({
    format: "fixed" as const,
    widths: "",
    grid: {
      columns: 3,
      rows: [{ cells: ["Shipper", "", "DO no."] }, { cells: ["A", "B", "C"] }],
      merges: [{ r: 0, c: 0, rs: 1, cs: 2, covered_text: [{ dr: 0, dc: 1, text: "x" }] }],
      cols: [{ width_mm: 40 }, { width_mm: 60 }, { width_mm: 80 }],
    },
  });
  assert.deepEqual(form.grid, {
    columns: 3,
    rows: [{ cells: ["Shipper", "", "DO no."], spans: [2, 0, 1] }, { cells: ["A", "B", "C"] }],
    cols: [{ width_mm: 40 }, { width_mm: 60 }, { width_mm: 80 }],
  });
  // A merge going down is dropped (the top keeps its text).
  const list = normalizeTable({
    format: "grouped" as const,
    grid: {
      columns: 3,
      rows: [{ cells: ["Charge", "Amount", ""] }, { cells: ["", "Buy", "Sell"] }],
      merges: [{ r: 0, c: 1, rs: 1, cs: 2 }, { r: 0, c: 0, rs: 2, cs: 1 }],
    },
  });
  assert.deepEqual(list.grid, { columns: 3, rows: [{ cells: ["Charge", "Amount", ""], spans: [1, 2, 0] }, { cells: ["", "Buy", "Sell"] }] });
  // Already current: the same object comes back.
  const current = { format: "rows" as const, grid: { columns: 1, rows: [{ cells: ["x"] }] } };
  assert.equal(normalizeTable(current), current);
  const design = { content: [{ type: "Text", props: {} }, { type: "Table", props: current }] };
  assert.equal(normalizeDesign(design), design);
  const old = { content: [{ type: "Table", props: { ...current, grid: { ...current.grid, merges: [] } } }] };
  assert.equal("merges" in (normalizeDesign(old).content[0].props.grid as object), false);
});

test("a row added under the header pushes the repeating rows down", () => {
  assert.deepEqual(shiftRowIndexes({ header_rows: 1, repeat_from: 1, repeat_to: 1 }, 1, 1), { header_rows: 1, repeat_from: 2, repeat_to: 2 });
  assert.deepEqual(shiftRowIndexes({ header_rows: 1, repeat_from: 1, repeat_to: 1 }, 2, 1), { header_rows: 1, repeat_from: 1, repeat_to: 1 });
  assert.deepEqual(shiftRowIndexes({ header_rows: 1, repeat_from: 1, repeat_to: 2, sub_row: 2 }, 2, 1), { header_rows: 1, repeat_from: 1, repeat_to: 3, sub_row: 3 });
  assert.deepEqual(shiftRowIndexes({ header_rows: 2, repeat_from: 2, repeat_to: 2 }, 1, 1), { header_rows: 3, repeat_from: 3, repeat_to: 3 });
});

test("a removed row pulls the header and repeating rows up", () => {
  assert.deepEqual(shiftRowIndexes({ header_rows: 1, repeat_from: 2, repeat_to: 2 }, 1, -1), { header_rows: 1, repeat_from: 1, repeat_to: 1 });
  assert.deepEqual(shiftRowIndexes({ header_rows: 1, repeat_from: 1, repeat_to: 1 }, 0, -1), { header_rows: 0, repeat_from: 0, repeat_to: 0 });
  assert.deepEqual(shiftRowIndexes({ header_rows: 1, repeat_from: 1, repeat_to: 3 }, 2, -1), { header_rows: 1, repeat_from: 1, repeat_to: 2 });
  assert.deepEqual(shiftRowIndexes({ header_rows: 1, repeat_from: 1, repeat_to: 1 }, 1, -1), { header_rows: 1, repeat_from: 1, repeat_to: 1 });
});

test("a cell preview shows field labels, formulas and line breaks readably", () => {
  const labels: Record<string, string> = { "item.qty": "Qty", "item.amount": "Amount" };
  const label = (k: string) => labels[k];
  assert.equal(cellPreview("{item.qty} × {item.amount}", label), "Qty × Amount");
  assert.equal(cellPreview("Total\n{=sum(item.amount) * 2}", label), "Total ↵ = sum(Amount) * 2");
  assert.equal(cellPreview("{other.key}", label), "other.key");
  assert.equal(cellPreview("Plain text", label), "Plain text");
});

test("the subtotal row moves with an added or removed row and is cleared when deleted", () => {
  const ix = { header_rows: 2, repeat_from: 2, repeat_to: 2, group_total_row: 3 };
  assert.equal(shiftRowIndexes(ix, 3, 1).group_total_row, 4);
  assert.equal(shiftRowIndexes(ix, 4, 1).group_total_row, 3);
  assert.equal(shiftRowIndexes(ix, 3, -1).group_total_row, -1);
  assert.equal(shiftRowIndexes(ix, 2, -1).group_total_row, 2);
  assert.equal(shiftRowIndexes({ header_rows: 1, repeat_from: 1, repeat_to: 1 }, 0, 1).group_total_row, undefined);
});

test("table bar edits: rows, columns, bold, align and span, with the row settings kept in step", () => {
  const p = { grid: { columns: 2, rows: [{ cells: ["H1", "H2"] }, { cells: ["{a}", "{b}"] }] }, header_rows: 1, repeat_from: 1, repeat_to: 1 };
  const added = applyTableEdit(p, { kind: "addRow", at: 1 })!;
  assert.equal(added.grid.rows.length, 3);
  assert.equal(added.repeat_from, 2);
  assert.equal(applyTableEdit({ ...p, grid: { columns: 2, rows: [{ cells: ["x", "y"] }] } }, { kind: "removeRow", at: 0 }), null);
  assert.equal(applyTableEdit(p, { kind: "addCol", at: 2 })!.grid.columns, 3);
  assert.equal(applyTableEdit({ ...p, grid: { columns: 1, rows: [{ cells: ["x"] }] } }, { kind: "removeCol", at: 0 }), null);
  const bold = applyTableEdit(p, { kind: "bold", r: 0, c: 1 })!;
  assert.deepEqual(bold.grid.rows[0].styles, [null, { bold: true }]);
  assert.deepEqual(applyTableEdit({ ...p, grid: bold.grid }, { kind: "bold", r: 0, c: 1 })!.grid.rows[0].styles, [null, null]);
  const centred = applyTableEdit(p, { kind: "align", r: 1, c: 0 })!;
  assert.deepEqual(centred.grid.rows[1].styles?.[0], { align: "center" });
  assert.deepEqual(applyTableEdit(p, { kind: "span", r: 0, c: 0, n: 2 })!.grid.rows[0].spans, [2, 0]);
});

test("typing a cell on the canvas changes only that cell", () => {
  const p = { grid: { columns: 2, rows: [{ cells: ["H1", "H2"] }, { cells: ["a", "b"] }] }, header_rows: 1, repeat_from: 1, repeat_to: 1 };
  assert.deepEqual(applyTableEdit(p, { kind: "text", r: 1, c: 1, text: "{x.y}" })!.grid.rows[1].cells, ["a", "{x.y}"]);
  assert.equal(applyTableEdit(p, { kind: "text", r: 5, c: 0, text: "z" }), null);
});

test("a too-wide table splits into column parts that repeat the first columns", () => {
  const cols = [{ width_mm: 60 }, { width_mm: 40 }, { width_mm: 40 }, { width_mm: 40 }, { width_mm: 40 }, { width_mm: 40 }];
  const p = { format: "rows" as const, wide: { when_too_wide: "split" as const, min_text_pt: 6.5, repeat_columns: 1 }, grid: { columns: 6, rows: [], cols } };
  assert.deepEqual(wideChunks(p, [0, 1, 2, 3, 4, 5], 186), [[0, 1, 2, 3], [0, 4, 5]]);
  // Fits: one part. Off: one part.
  assert.deepEqual(wideChunks(p, [0, 1, 2], 186), [[0, 1, 2]]);
  assert.deepEqual(wideChunks({ ...p, wide: { ...p.wide, when_too_wide: "off" as const } }, [0, 1, 2, 3, 4, 5], 186), [[0, 1, 2, 3, 4, 5]]);
  // Repeated columns wider than 60 % of the page are not repeated.
  const wideFirst = { ...p, grid: { ...p.grid, cols: [{ width_mm: 150 }, ...cols.slice(1)] } };
  assert.deepEqual(wideChunks(wideFirst, [0, 1, 2], 186), [[0], [1, 2]]);
});

test("resizeWidths moves one border and keeps both neighbours above the minimum", () => {
  assert.deepEqual(resizeWidths([100, 100, 100], 1, 30), [130, 70, 100]);
  assert.deepEqual(resizeWidths([100, 100, 100], 2, -40), [100, 60, 140]);
  assert.deepEqual(resizeWidths([100, 100], 1, 500), [188, 12]);
  assert.deepEqual(resizeWidths([100, 100], 1, -500), [12, 188]);
  assert.deepEqual(resizeWidths([100, 100], 0, 20), [100, 100]);
});

test("toPercents gives percentages that add up to 100", () => {
  assert.deepEqual(toPercents([130, 70]), [65, 35]);
  const p = toPercents([1, 1, 1]);
  assert.equal(Math.round(p.reduce((a, b) => a + b, 0) * 10) / 10, 100);
});

test("applyMinWidths raises narrow columns to their minimum and takes the space from the others", () => {
  const pct = applyMinWidths([70, 10, 10, 10], [undefined, 30, undefined, undefined], 200);
  assert.equal(Math.round(pct.reduce((a, b) => a + b, 0)), 100);
  assert.equal(Math.round((pct[1] / 100) * 200), 30);
  assert.ok(pct[0] < 70 && pct[2] < 10);
  assert.deepEqual(applyMinWidths([50, 50], [10, 10], 100).map(Math.round), [50, 50]);
  // Minimums wider than the page: everything at its minimum, nothing negative.
  const tight = applyMinWidths([1, 1], [80, 80], 100);
  assert.ok(tight.every((w) => w > 0));
});

test("wideChunks caps each part at max_columns, repeated columns included", () => {
  const p = { wide: { when_too_wide: "split" as const, min_text_pt: 6, repeat_columns: 1, max_columns: 3 }, format: "rows" as const, grid: { columns: 7, rows: [] } };
  assert.deepEqual(wideChunks(p as never, [0, 1, 2, 3, 4, 5, 6], 400), [[0, 1, 2], [0, 3, 4], [0, 5, 6]]);
  const off = { ...p, wide: { ...p.wide, when_too_wide: "off" as const } };
  assert.deepEqual(wideChunks(off as never, [0, 1, 2, 3], 400), [[0, 1, 2, 3]]);
});

test("expandColumns copies a repeating column once per list item, with spans and widths", () => {
  const grid = {
    columns: 3,
    rows: [
      { cells: ["Charge", "Rates", ""], spans: [1, 2, 0] },
      { cells: ["", "{t.code}", "Total"] },
      { cells: ["{c.name}", "{=lookup(c.rates, r.type, t.code, r.amount)}", "{c.total}"], styles: [null, { bold: true }, null] },
    ],
    cols: [null, { repeat_list: "types", width_mm: 20 }, null],
  };
  const types = [{ "t.code": "20GP" }, { "t.code": "40HC" }, { "t.code": "45HC" }];
  const out = expandColumns(grid as never, "40,20,30", (k) => (k === "types" ? types : []))!;
  assert.equal(out.grid.columns, 5);
  assert.deepEqual(out.src, [0, 1, 1, 1, 2]);
  assert.deepEqual(out.items, [undefined, ...types, undefined]);
  // "Rates" spanned the repeating column and "Total": now it spans the three copies and "Total".
  assert.deepEqual(out.grid.rows[0].spans, [1, 4, 0, 0, 0]);
  assert.deepEqual(out.grid.rows[1].cells, ["", "{t.code}", "{t.code}", "{t.code}", "Total"]);
  assert.deepEqual(out.grid.rows[2].styles, [null, { bold: true }, { bold: true }, { bold: true }, null]);
  assert.equal(out.widths, "40,20,20,20,30");
  assert.deepEqual(out.grid.cols, [null, { width_mm: 20 }, { width_mm: 20 }, { width_mm: 20 }, null]);
});

test("expandColumns drops a repeating column whose list is empty, and does nothing without one", () => {
  const grid = { columns: 2, rows: [{ cells: ["A", "{t.code}"] }], cols: [null, { repeat_list: "types" }] };
  const out = expandColumns(grid as never, "", () => [])!;
  assert.equal(out.grid.columns, 1);
  assert.deepEqual(out.grid.rows[0].cells, ["A"]);
  assert.equal(expandColumns({ columns: 1, rows: [{ cells: ["x"] }] } as never, "", () => []), null);
});

test("deleting a merged cell's first column moves its text and style to the next column", () => {
  const [row] = deleteColumn([{ cells: ["Title", "", "x"], spans: [2, 0, 1], styles: [{ bold: true }, null, null] }] as never, 0) as any;
  assert.deepEqual(row.cells, ["Title", "x"]);
  assert.deepEqual(row.styles, [{ bold: true }, null]);
});

test("relative widths move with an added or removed column", () => {
  assert.equal(shiftWidths("20,30,50", 3, 1, -1), "20,50");
  assert.equal(shiftWidths("20,30,50", 3, 1, 1), "20,33.33,30,50");
  assert.equal(shiftWidths("20,30", 3, 1, -1), "20,30", "widths that do not match the columns are left alone");
  const edit = applyTableEdit({ header_rows: 0, repeat_from: 0, repeat_to: 0, widths: "20,30,50", grid: { columns: 3, rows: [{ cells: ["a", "b", "c"] }] } } as never, { kind: "removeCol", at: 1 } as never);
  assert.equal(edit?.widths, "20,50");
});

test("with a column cap, the repeated columns leave room for one other in each part", () => {
  const p = { wide: { when_too_wide: "split", repeat_columns: 1, max_columns: 1 }, grid: { columns: 3, rows: [] } } as never;
  assert.deepEqual(wideChunks(p, [0, 1, 2], 186), [[0], [1], [2]]);
  const p2 = { wide: { when_too_wide: "split", repeat_columns: 1, max_columns: 2 }, grid: { columns: 3, rows: [] } } as never;
  assert.deepEqual(wideChunks(p2, [0, 1, 2], 186), [[0, 1], [0, 2]]);
});

test("cells pasted from a spreadsheet keep the spaces that indent them", () => {
  assert.deepEqual(parseClipboardTable("Total\t100 \r\n  Subtotal\t40\r\n"), [["Total", "100"], ["  Subtotal", "40"]]);
});
