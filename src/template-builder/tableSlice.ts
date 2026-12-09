// Rows of one page of a table: a merge cut by the page end stops there, and a page that starts inside an item's
// merge (sub-items with the item's cells merged beside them) prints the merged cells again on its first row.
export type SliceCell = { rowSpan: number; col?: number; colSpan?: number };
export type SliceRow<C extends SliceCell> = {
  cells: C[];
  // The item's cells removed from this row for the merge, and the merge's rows left from this row. Each cell knows its
  // template column, because hidden columns change positions in a row but not columns.
  merged?: { cell: C }[];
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
    [...first.merged]
      .sort((a, b) => (a.cell.col ?? 0) - (b.cell.col ?? 0))
      .forEach(({ cell }) => {
        const col = cell.col;
        if (col !== undefined && cells.some((c) => c.col !== undefined && c.col <= col && col < c.col + (c.colSpan ?? 1))) return;
        const at = cells.findIndex((c) => c.col !== undefined && col !== undefined && c.col > col);
        cells.splice(at < 0 ? cells.length : at, 0, { ...cell, rowSpan: Math.min(first.mergedLeft ?? 1, rows.length) });
      });
    rows[0] = { ...first, cells };
  }
  return rows;
}
