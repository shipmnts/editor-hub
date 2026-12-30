import type { CellStyle, GridColumn, GridRow, TableFormat, TableGrid, TableProps } from "./table";

export type GridRange = { r1: number; r2: number; c1: number; c2: number };
export type GridRowIndexes = { header_rows: number; repeat_from: number; repeat_to: number; sub_row?: number; group_total_row?: number };
type Cells = TableGrid["rows"];

// Rows and cells copied from a spreadsheet: lines of tab-separated text. Leading spaces stay: they indent the text.
export const parseClipboardTable = (text: string): string[][] =>
  text
    .replace(/\r/g, "")
    .replace(/\n$/, "")
    .split("\n")
    .map((line) => line.split("\t").map((c) => c.trimEnd()));

// Header rows, the repeating rows and the sub-row are row numbers, so they move with an added or removed row.
export function shiftRowIndexes(ix: GridRowIndexes, at: number, delta: 1 | -1): GridRowIndexes {
  const move = (i: number) => (delta > 0 ? (i >= at ? i + 1 : i) : i > at ? i - 1 : i);
  const repeat_from = move(ix.repeat_from);
  return {
    header_rows: at < ix.header_rows ? Math.max(0, ix.header_rows + delta) : ix.header_rows,
    repeat_from,
    repeat_to: delta > 0 ? move(ix.repeat_to) : ix.repeat_to >= at ? Math.max(repeat_from, ix.repeat_to - 1) : ix.repeat_to,
    ...(ix.sub_row !== undefined ? { sub_row: move(ix.sub_row) } : {}),
    // The subtotal row moves with its row and is cleared when that row is deleted.
    ...(ix.group_total_row !== undefined && ix.group_total_row >= 0
      ? { group_total_row: delta < 0 && ix.group_total_row === at ? -1 : move(ix.group_total_row) }
      : {}),
  };
}

export function insertRow(rows: Cells, columns: number, at: number): Cells {
  return [...rows.slice(0, at), { cells: Array(columns).fill("") }, ...rows.slice(at)];
}

export function deleteRow(rows: Cells, at: number): Cells {
  return rows.filter((_, i) => i !== at);
}

// ---- Column spans (list formats): spans[c] is how many columns cell c covers; 0 marks a covered cell.

export function spanCells(row: GridRow, columns: number): { c: number; span: number }[] {
  const out: { c: number; span: number }[] = [];
  for (let c = 0; c < columns; ) {
    const span = Math.max(1, Math.min(row.spans?.[c] || 1, columns - c));
    out.push({ c, span });
    c += span;
  }
  return out;
}

const cleanSpans = (spans: number[]) => (spans.some((s) => s !== 1) ? spans : undefined);

function withSpans(row: GridRow, spans: number[] | undefined): GridRow {
  const next = { ...row };
  if (spans) next.spans = spans;
  else delete next.spans;
  return next;
}

// Makes cell c cover n columns. The cells it now covers keep their text, but it is not printed.
export function setSpan(row: GridRow, columns: number, c: number, n: number): GridRow {
  const spans: number[] = Array(columns).fill(1);
  spanCells(row, columns).forEach((s) => {
    spans[s.c] = s.span;
    for (let i = s.c + 1; i < s.c + s.span; i++) spans[i] = 0;
  });
  // Free the old span of c, then cover the next n - 1 cells, splitting any span they started.
  const old = spans[c] || 1;
  for (let i = c + 1; i < c + old; i++) spans[i] = 1;
  const span = Math.max(1, Math.min(n, columns - c));
  spans[c] = span;
  for (let i = c + 1; i < c + span; i++) {
    const own = spans[i];
    spans[i] = 0;
    if (own > 1 && i + own > c + span) for (let k = c + span; k < i + own; k++) spans[k] = 1;
  }
  return withSpans(row, cleanSpans(spans));
}

export function insertColumn(rows: Cells, at: number): Cells {
  return rows.map((row) => {
    let spans = row.spans;
    if (spans) {
      const anchor = spanCells(row, row.cells.length).find((s) => s.c < at && at < s.c + s.span);
      spans = [...spans.slice(0, at), anchor ? 0 : 1, ...spans.slice(at)];
      if (anchor) spans[anchor.c] = anchor.span + 1;
    }
    return withSpans(
      {
        ...row,
        cells: [...row.cells.slice(0, at), "", ...row.cells.slice(at)],
        ...(row.styles ? { styles: [...row.styles.slice(0, at), null, ...row.styles.slice(at)] } : {}),
      },
      spans && cleanSpans(spans)
    );
  });
}

export function deleteColumn(rows: Cells, at: number): Cells {
  return rows.map((row) => {
    let spans = row.spans ? [...row.spans] : undefined;
    let cells = [...row.cells];
    const styles = row.styles ? [...row.styles] : undefined;
    if (spans) {
      const s = spanCells(row, row.cells.length).find((x) => x.c <= at && at < x.c + x.span);
      if (s && s.span > 1) {
        // The span loses one column; if its first column goes, the next column takes over its text and style.
        if (s.c === at) {
          spans[at + 1] = s.span - 1;
          cells[at + 1] = cells[at];
          if (styles) styles[at + 1] = styles[at];
        } else spans[s.c] = s.span - 1;
      }
      spans = spans.filter((_, j) => j !== at);
    }
    cells = cells.filter((_, j) => j !== at);
    return withSpans({ ...row, cells, ...(styles ? { styles: styles.filter((_, j) => j !== at) } : {}) }, spans && cleanSpans(spans));
  });
}

// Relative widths ("20,30,50") move with an added or removed column; a new column gets the average share. Widths
// that do not match the column count are left as they are (they are not used).
export function shiftWidths(widths: string | undefined, columns: number, at: number, delta: 1 | -1): string | undefined {
  const parts = (widths || "").split(",").map((w) => Number(w.trim()));
  if (!widths || parts.length !== columns || !parts.every((w) => Number.isFinite(w) && w > 0)) return widths;
  if (delta === -1) return parts.filter((_, j) => j !== at).join(",");
  const avg = Math.round((parts.reduce((a, b) => a + b, 0) / parts.length) * 100) / 100;
  return [...parts.slice(0, at), avg, ...parts.slice(at)].join(",");
}

// Column settings move with an added or removed column.
export function shiftColumns(cols: (GridColumn | null)[] | undefined, at: number, delta: 1 | -1): (GridColumn | null)[] | undefined {
  if (!cols) return cols;
  return delta > 0 ? [...cols.slice(0, at), null, ...cols.slice(at)] : cols.filter((_, j) => j !== at);
}

// Applies a style change to every cell of a range, creating the styles list where a row has none.
export function styleRange<T extends object>(rows: { cells: string[]; styles?: (T | null)[] }[], range: GridRange, patch: (old: T | null) => T | null) {
  return rows.map((row, r) => {
    if (r < range.r1 || r > range.r2) return row;
    const styles = Array.from({ length: row.cells.length }, (_, c) => row.styles?.[c] ?? null);
    for (let c = range.c1; c <= Math.min(range.c2, row.cells.length - 1); c++) styles[c] = patch(styles[c]);
    return { ...row, styles };
  });
}

// What a grid cell shows while it isn't being edited: field labels instead of raw keys, one line.
export function cellPreview(text: string, label: (key: string) => string | undefined): string {
  const named = (key: string) => label(key) ?? key;
  return text
    .replace(/\{(=?)([^{}]*)\}/g, (_, formula: string, body: string) =>
      formula ? `= ${body.trim().replace(/[a-z_]+\.[a-z_0-9.]+/g, named)}` : named(body.trim())
    )
    .replace(/\n/g, " ↵ ");
}

// ---- Old saved designs with fixed-grid rows of boxes: converted to one cell per column with spans. Remove once none remain.

type BoxRow = GridRow & { split?: number[] };

function rowSplit(row: BoxRow): number[] {
  const n = Math.max(1, row.cells.length);
  const s = row.split;
  return s && s.length === n && s.every((w) => w > 0) ? s : Array(n).fill(1);
}

// Every box edge of every row becomes a column edge, so each box spans whole columns.
export function fixedLayout(rows: BoxRow[]): { widths: number[]; spans: number[][] } {
  const edges = new Set<number>([0, 10000]);
  const rowEdges = rows.map((row) => {
    const split = rowSplit(row);
    const total = split.reduce((x, y) => x + y, 0);
    let at = 0;
    return split.map((w) => {
      at += w;
      const e = Math.round((at / total) * 10000);
      edges.add(e);
      return e;
    });
  });
  const sorted = [...edges].sort((a, b) => a - b);
  const widths = sorted.slice(1).map((e, i) => (e - sorted[i]) / 100);
  const spans = rowEdges.map((ends) => {
    let from = 0;
    return ends.map((e) => {
      const span = sorted.indexOf(e) - sorted.indexOf(from);
      from = e;
      return span;
    });
  });
  return { widths, spans };
}

export function boxesToColumns(rows: BoxRow[]): { columns: number; rows: Cells; widths: number[] } {
  const { widths, spans } = fixedLayout(rows);
  return {
    columns: widths.length,
    widths,
    rows: rows.map((row, r) => {
      const cells: string[] = [];
      const styles: (CellStyle | null)[] = [];
      const rowSpans: number[] = [];
      spans[r].forEach((span, b) => {
        cells.push(row.cells[b] ?? "", ...Array(span - 1).fill(""));
        styles.push(row.styles?.[b] ?? null, ...Array(span - 1).fill(null));
        rowSpans.push(span, ...Array(span - 1).fill(0));
      });
      const next: GridRow = { cells, ...(row.height_mm ? { height_mm: row.height_mm } : {}) };
      if (row.styles) next.styles = styles;
      return withSpans(next, cleanSpans(rowSpans));
    }),
  };
}

// ---- Old saved designs with merged cells: converted when loaded. Remove once none remain.

type LegacyMerge = { r: number; c: number; rs: number; cs: number };
type TableLike = {
  grid: TableGrid & { merges?: LegacyMerge[] };
  format: TableFormat;
  header_rows?: number;
  widths?: string;
  width?: string;
  width_value?: number;
};

export function normalizeTable<T extends TableLike>(p: T): T {
  const grid = p.grid;
  if (!grid) return p;
  const rowsIn = grid.rows as BoxRow[];
  // Interim Fixed-grid boxes → one cell per column with spans; the box widths become relative column widths.
  if (!Array.isArray(grid.merges) && rowsIn.some((r) => r.split)) {
    const out = boxesToColumns(rowsIn);
    return { ...p, grid: { columns: out.columns, rows: out.rows }, widths: out.widths.join(",") };
  }
  if (!Array.isArray(grid.merges)) return p;
  const merges = grid.merges;
  const columns = Math.max(1, grid.columns);
  // A horizontal merge becomes a span on each row it covered; a merge going down is dropped (its text is in the top
  // cell; the cells under it were empty).
  const rows: Cells = grid.rows.map((row, r) => {
    const cells = Array.from({ length: columns }, (_, c) => row.cells[c] ?? "");
    const spans: number[] = Array(columns).fill(1);
    merges
      .filter((m) => m.cs > 1 && m.r <= r && r < m.r + m.rs)
      .forEach(({ c, cs }) => {
        spans[c] = Math.min(cs, columns - c);
        for (let i = c + 1; i < c + cs && i < columns; i++) spans[i] = 0;
      });
    return withSpans({ ...row, cells }, cleanSpans(spans));
  });
  const { merges: _drop, ...rest } = grid;
  return { ...p, grid: { ...rest, rows } };
}

// Converts every Table in a saved design (including tables inside header / footer slots). Returns the same object
// when nothing needed converting, so a design that is already current is never re-rendered.
export function normalizeDesign<D>(design: D): D {
  const walk = (node: unknown): unknown => {
    if (Array.isArray(node)) {
      const out = node.map(walk);
      return out.some((x, i) => x !== node[i]) ? out : node;
    }
    if (!node || typeof node !== "object") return node;
    const o = node as Record<string, unknown>;
    let next = o;
    for (const [k, v] of Object.entries(o)) {
      const w = walk(v);
      if (w !== v) {
        if (next === o) next = { ...o };
        next[k] = w;
      }
    }
    if (next.type === "Table" && next.props && typeof next.props === "object") {
      const props = normalizeTable(next.props as TableLike);
      if (props !== next.props) {
        if (next === o) next = { ...o };
        next.props = props;
      }
    }
    return next;
  };
  return walk(design) as D;
}

// ---- Edits from the table bar on the canvas (the panel's cell grid makes the same changes).

export type TableEdit =
  | { kind: "addRow" | "removeRow" | "addCol" | "removeCol"; at: number }
  | { kind: "bold" | "align"; r: number; c: number }
  | { kind: "span"; r: number; c: number; n: number }
  | { kind: "text"; r: number; c: number; text: string }
  // Sets (or with undefined, clears) style settings of one cell.
  | { kind: "style"; r: number; c: number; patch: Partial<CellStyle> }
  // A row's minimum height in mm; 0 = as tall as the text.
  | { kind: "height"; r: number; mm: number }
  // Row r repeats for each item of a list (an empty list stops repeating).
  | { kind: "repeat"; r: number; list: string };
type EditableTable = GridRowIndexes & { grid: TableGrid; format?: string; widths?: string };

const ALIGN_NEXT: Record<string, "center" | "right" | undefined> = { left: "center", center: "right", right: undefined };

// The props to change, or null when the edit cannot be made (e.g. removing the last row).
export function applyTableEdit(p: EditableTable, e: TableEdit): (Partial<GridRowIndexes> & { grid: TableGrid; repeat_list?: string; format?: string; widths?: string }) | null {
  const columns = Math.max(1, p.grid.columns);
  const rows = p.grid.rows.map((row) => ({ ...row, cells: Array.from({ length: columns }, (_, c) => row.cells[c] ?? "") }));
  const ix: GridRowIndexes = {
    header_rows: p.header_rows,
    repeat_from: p.repeat_from,
    repeat_to: p.repeat_to,
    ...(p.sub_row !== undefined ? { sub_row: p.sub_row } : {}),
    ...(p.group_total_row !== undefined ? { group_total_row: p.group_total_row } : {}),
  };
  const grid = (next: Partial<TableGrid>) => ({ ...p.grid, rows, ...next });
  const widthsAfter = (at: number, delta: 1 | -1) => (p.widths ? { widths: shiftWidths(p.widths, columns, at, delta) } : {});
  switch (e.kind) {
    case "addRow":
      return { grid: grid({ rows: insertRow(rows, columns, e.at) }), ...shiftRowIndexes(ix, e.at, 1) };
    case "removeRow":
      return rows.length > 1 ? { grid: grid({ rows: deleteRow(rows, e.at) }), ...shiftRowIndexes(ix, e.at, -1) } : null;
    case "addCol":
      return { grid: grid({ columns: columns + 1, rows: insertColumn(rows, e.at), cols: shiftColumns(p.grid.cols, e.at, 1) }), ...widthsAfter(e.at, 1) };
    case "removeCol":
      return columns > 1 ? { grid: grid({ columns: columns - 1, rows: deleteColumn(rows, e.at), cols: shiftColumns(p.grid.cols, e.at, -1) }), ...widthsAfter(e.at, -1) } : null;
    case "bold":
    case "align": {
      const old = (rows[e.r]?.styles?.[e.c] ?? {}) as CellStyle;
      const patch: CellStyle = e.kind === "bold" ? { bold: !old.bold } : { align: ALIGN_NEXT[old.align ?? "left"] };
      return {
        grid: grid({
          rows: styleRange<CellStyle>(rows, { r1: e.r, r2: e.r, c1: e.c, c2: e.c }, (s) => {
            const next = { ...(s || {}), ...patch } as CellStyle;
            (Object.keys(next) as (keyof CellStyle)[]).forEach((k) => (next[k] === undefined || next[k] === false) && delete next[k]);
            return Object.keys(next).length ? next : null;
          }),
        }),
      };
    }
    case "span":
      return { grid: grid({ rows: rows.map((row, r) => (r === e.r ? setSpan(row, columns, e.c, e.n) : row)) }) };
    case "style": {
      if (!rows[e.r] || e.c >= columns) return null;
      return {
        grid: grid({
          rows: styleRange<CellStyle>(rows, { r1: e.r, r2: e.r, c1: e.c, c2: e.c }, (s) => {
            const next = { ...(s || {}), ...e.patch } as CellStyle;
            (Object.keys(next) as (keyof CellStyle)[]).forEach((k) => (next[k] === undefined || next[k] === false || next[k] === "") && delete next[k]);
            return Object.keys(next).length ? next : null;
          }),
        }),
      };
    }
    case "height": {
      if (!rows[e.r]) return null;
      const mm = Math.max(0, Math.round(e.mm * 10) / 10);
      return {
        grid: grid({
          rows: rows.map((row, r) => {
            if (r !== e.r) return row;
            const next = { ...row };
            if (mm > 0) next.height_mm = mm;
            else delete next.height_mm;
            return next;
          }),
        }),
      };
    }
    case "repeat": {
      if (!rows[e.r]) return null;
      if (!e.list) return { grid: grid({}), repeat_list: "" };
      return {
        grid: grid({}),
        repeat_list: e.list,
        repeat_from: e.r,
        repeat_to: e.r,
        header_rows: Math.min(p.header_rows, e.r),
        ...(p.format === "fixed" ? { format: "rows" } : {}),
      };
    }
    case "text":
      if (!rows[e.r] || e.c >= columns) return null;
      return { grid: grid({ rows: rows.map((row, r) => (r === e.r ? { ...row, cells: row.cells.map((t, c) => (c === e.c ? e.text : t)) } : row)) }) };
  }
}

// ---- Too-wide tables

const MIN_COLUMN_MM = 15;

// Column parts of a too-wide table: the visible columns packed into the page width in order; parts after the first
// repeat the first repeat_columns columns. One part when it fits or splitting is off.
export function wideChunks(p: Pick<TableProps, "wide" | "format" | "grid">, visible: number[], printable?: number): number[][] {
  if (p.wide?.when_too_wide !== "split" || !printable || p.format === "transposed") return [visible];
  const mm = (c: number) => p.grid.cols?.[c]?.width_mm || p.grid.cols?.[c]?.min_width_mm || MIN_COLUMN_MM;
  const maxCols = p.wide.max_columns && p.wide.max_columns > 0 ? p.wide.max_columns : Infinity;
  if (visible.reduce((s, c) => s + mm(c), 0) <= printable && visible.length <= maxCols) return [visible];
  const repeat = visible.slice(0, Math.max(0, Math.min(p.wide.repeat_columns ?? 1, visible.length - 1)));
  const repeatMm = repeat.reduce((s, c) => s + mm(c), 0);
  // Repeating is dropped when the repeated columns leave no room. "Show at most N columns" caps each part with the
  // repeated columns included, so they leave room for at least one other.
  const keep = (repeatMm < printable * 0.6 ? repeat : []).slice(0, Number.isFinite(maxCols) ? Math.max(0, maxCols - 1) : undefined);
  const room = printable - keep.reduce((s, c) => s + mm(c), 0);
  const rest = visible.filter((c) => !keep.includes(c));
  const chunks: number[][] = [];
  let cur: number[] = [];
  let used = 0;
  const perPart = Math.max(1, maxCols - keep.length);
  rest.forEach((c) => {
    if (cur.length && (used + mm(c) > room || cur.length >= perPart)) {
      chunks.push(cur);
      cur = [];
      used = 0;
    }
    cur.push(c);
    used += mm(c);
  });
  if (cur.length) chunks.push(cur);
  return chunks.map((ch) => [...keep, ...ch]);
}

// ---- Dragging a column border on the canvas

// Moves the border before column `index` by `delta` px: the columns on either side change, the rest stay. Neither
// column goes below min px.
export function resizeWidths(widths: number[], index: number, delta: number, min = 12): number[] {
  if (index <= 0 || index >= widths.length) return widths;
  const left = widths[index - 1];
  const right = widths[index];
  const d = Math.max(min - left, Math.min(right - min, delta));
  return widths.map((w, i) => (i === index - 1 ? w + d : i === index ? w - d : w));
}

// Widths in px as relative percentages that add up to 100 (for the table's "Column widths" or a row of columns).
export function toPercents(widths: number[]): number[] {
  const total = widths.reduce((a, b) => a + b, 0) || 1;
  const pct = widths.map((w) => Math.round((w / total) * 1000) / 10);
  const drift = Math.round((100 - pct.reduce((a, b) => a + b, 0)) * 10) / 10;
  pct[pct.length - 1] = Math.round((pct[pct.length - 1] + drift) * 10) / 10;
  return pct;
}

// Relative column widths (any units) with minimum widths in mm on a printable width: columns below their minimum are
// raised to it and the others give up the space in proportion. Returns percentages; unchanged when nothing is below.
export function applyMinWidths(rel: number[], minMm: (number | undefined)[], printableMm: number): number[] {
  const total = rel.reduce((a, b) => a + b, 0) || 1;
  let mm = rel.map((w) => (w / total) * printableMm);
  for (let pass = 0; pass < rel.length; pass++) {
    const short = mm.map((w, i) => (minMm[i] ?? 0) - w);
    const need = short.reduce((a, d) => a + Math.max(0, d), 0);
    if (need <= 0.01) break;
    const free = mm.map((w, i) => (short[i] < 0 ? w - (minMm[i] ?? 0) : 0));
    const spare = free.reduce((a, b) => a + b, 0);
    if (spare <= 0) break;
    const take = Math.min(need, spare);
    mm = mm.map((w, i) => (short[i] > 0 ? minMm[i]! : w - (free[i] / spare) * take));
  }
  return mm.map((w) => (w / printableMm) * 100);
}

// ---- Columns from data: a column marked "repeat for each <list>" becomes one column per item of that list

export type ColumnExpansion = {
  grid: TableGrid;
  widths: string;
  // For each column of the expanded grid: the template column it came from, and the list item it prints (if any).
  src: number[];
  items: (Record<string, unknown> | undefined)[];
};

// The grid with every repeating column copied once per item (none when the list is empty). A cell spanning over a
// repeating column spans all of its copies. Relative widths repeat with their columns. null when nothing repeats.
export function expandColumns(
  grid: TableGrid,
  widths: string,
  listItems: (key: string) => Record<string, unknown>[]
): ColumnExpansion | null {
  const n = grid.columns;
  const lists = Array.from({ length: n }, (_, c) => grid.cols?.[c]?.repeat_list || "");
  if (!lists.some(Boolean)) return null;
  const itemsOf = lists.map((key) => (key ? listItems(key) : null));
  const count = itemsOf.map((items) => (items ? items.length : 1));
  const src: number[] = [];
  const items: (Record<string, unknown> | undefined)[] = [];
  for (let c = 0; c < n; c++) {
    if (itemsOf[c]) itemsOf[c]!.forEach((item) => (src.push(c), items.push(item)));
    else src.push(c), items.push(undefined);
  }
  const rows = grid.rows.map((row) => {
    const cells: string[] = [];
    const styles: (CellStyle | null)[] = [];
    const spans: number[] = [];
    spanCells(row, n).forEach(({ c, span }) => {
      const wide = Array.from({ length: span }, (_, k) => count[c + k]).reduce((a, b) => a + b, 0);
      if (!wide) return;
      const text = row.cells[c] ?? "";
      const style = (row.styles?.[c] ?? null) as CellStyle | null;
      if (span === 1 && lists[c]) {
        for (let k = 0; k < wide; k++) (cells.push(text), styles.push(style), spans.push(1));
        return;
      }
      cells.push(text);
      styles.push(style);
      spans.push(wide);
      for (let k = 1; k < wide; k++) (cells.push(""), styles.push(null), spans.push(0));
    });
    const next: GridRow = { ...row, cells };
    if (styles.some(Boolean)) next.styles = styles;
    else delete next.styles;
    if (spans.some((s) => s !== 1)) next.spans = spans;
    else delete next.spans;
    return next;
  });
  const cols = grid.cols ? src.map((c) => (grid.cols![c] ? (({ repeat_list: _r, ...rest }) => (Object.keys(rest).length ? rest : null))(grid.cols![c]!) : null)) : undefined;
  const typed = (widths || "").split(",").map((w) => w.trim());
  const expandedWidths = typed.length === n && typed.every((w) => Number(w) > 0) ? src.map((c) => typed[c]).join(",") : "";
  return { grid: { ...grid, columns: src.length, rows, ...(cols ? { cols } : {}) }, widths: expandedWidths, src, items };
}
