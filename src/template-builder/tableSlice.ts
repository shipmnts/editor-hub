// Rows of one page of a table: a merge cut by the page end stops there, and a page that starts inside an item's
// merge (sub-items with the item's cells merged beside them) prints the merged cells again on its first row.
export type SliceCell = { rowSpan: number };
export type SliceRow<C extends SliceCell> = {
  cells: C[];
  // The item's cells removed from this row for the merge, in removal order, and the merge's rows left from this row.
  merged?: { at: number; cell: C }[];
  mergedLeft?: number;
};

export function sliceRows<C extends SliceCell, R extends SliceRow<C>>(body: R[], from: number, to: number): R[] {
  const rows = body.slice(from, to).map((row, i, all) => ({
    ...row,
    cells: row.cells.map((c) => (c.rowSpan > 1 ? { ...c, rowSpan: Math.min(c.rowSpan, all.length - i) } : c)),
  }));
  const first = rows[0];
  if (first?.merged?.length) {
    const cells = [...first.cells];
    [...first.merged].reverse().forEach(({ at, cell }) => cells.splice(at, 0, { ...cell, rowSpan: Math.min(first.mergedLeft ?? 1, rows.length) }));
    rows[0] = { ...first, cells };
  }
  return rows;
}
