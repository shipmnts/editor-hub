import { useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type MouseEvent as ReactMouseEvent, type ReactElement } from "react";
import { cellFocus } from "./cellFocus";
import type { CmsValues } from "./types";
import { Block, canSee, CanvasContext, fontSizeCss, groupHolds, linesWithValues, TokenText, useRenderState, type Align, type BlockStyle, type RenderState, type Size } from "./render";
import { listValue } from "./formula";
import { formatValue, isEmpty, lookup, splitTokens, type RuleGroup, type Rules, type ValueFormat } from "./values";
import type { FormatOptions } from "./formats";
import { applyMinWidths, expandColumns, spanCells, toPercents, wideChunks, type ColumnExpansion } from "./grid";
import { CellMenu, ColumnResizer, edgesOf, GridLabels, type MenuState } from "./canvasTools";
import { FieldPopover, useFields } from "./fields";
import { typedBrace, type FieldSearchExit } from "./fieldSearch";
import { sliceRows } from "./tableSlice";

export type BorderSide = "none" | "thin" | "thick";
export type CellStyle = {
  bold?: boolean;
  italic?: boolean;
  align?: Align;
  valign?: "top" | "middle" | "bottom";
  size?: Size;
  size_px?: number;
  color?: string;
  fill?: string;
  border?: { top?: BorderSide; right?: BorderSide; bottom?: BorderSide; left?: BorderSide };
  // How the cell's values print (date style, decimals, currency conversion …).
  format?: ValueFormat;
  format_options?: FormatOptions;
};
// styles run parallel to cells; height_mm is the row's minimum height.
// spans[c] is how many columns cell c covers, 0 for a covered cell (missing = 1 each).
export type GridRow = { cells: string[]; styles?: (CellStyle | null)[]; height_mm?: number; spans?: number[] };
// width_mm fixes a column's width; show_when hides the whole column when its rule fails (e.g. a print option is off).
// min_width_mm: the column never prints narrower (with relative widths, or when columns are sized to their content).
// repeat_list: the column is printed once for each item of that list (columns from data); its cells can use the item's
// fields, e.g. a header {type.name} and a body {=lookup(charge.rates, rate.type, type.code, rate.amount)}.
export type GridColumn = { width_mm?: number; min_width_mm?: number; hide_if_empty?: boolean; show_when?: RuleGroup; repeat_list?: string };
export type TableGrid = { columns: number; rows: GridRow[]; cols?: (GridColumn | null)[] };
export type TableWidth = "full" | "auto" | "percent" | "mm";
export type TableFormat = "fixed" | "rows" | "grouped" | "subtable" | "block" | "transposed";

export const TABLE_FORMATS: { value: TableFormat; label: string; hint: string }[] = [
  { value: "fixed", label: "Fixed grid", hint: "Boxes in fixed places, like a form. A cell can span the columns to its right." },
  { value: "rows", label: "Rows", hint: "One row for each item of a list, under a header row." },
  { value: "grouped", label: "Grouped columns", hint: "Two header rows; a top cell can span the columns it groups. A top cell with an empty cell under it fills both rows." },
  { value: "subtable", label: "Sub-table", hint: "A parent row for each item, then its sub-items under it." },
  { value: "block", label: "Row with a block", hint: "Each item is a row whose cells hold several label : value lines." },
  { value: "transposed", label: "Fields as rows, items as columns", hint: "Each row is a field; each item gets its own column." },
];

export type TableProps = {
  grid: TableGrid;
  format: TableFormat;
  header_rows: number;
  repeat_list: string;
  repeat_from: number;
  repeat_to: number;
  sub_list: string;
  sub_row: number;
  only_where: RuleGroup;
  sort_by: string;
  sort_dir: "asc" | "desc";
  group_by: string;
  if_none: string;
  hide_empty_lines: boolean;
  hide_empty_columns: boolean;
  repeat_header: boolean;
  widths: string;
  borders: "all" | "outer" | "rows" | "none";
  zebra: boolean;
  header_fill: string;
  end_text: string;
  top_text: string;
  // The words before the running total (carry_field); absent = Carried forward / Brought forward.
  carry_end_label?: string;
  carry_top_label?: string;
  // Printed in the group heading row; empty prints the Group by value.
  group_heading?: string;
  // A row outside the repeating rows printed after each group, with totals over that group's items only.
  group_total_row?: number;
  hide_empty_rows?: boolean;
  hide_empty_parents?: boolean;
  // Sub-table: the item's cells sit beside its sub-items, merged down over them.
  parent_beside?: boolean;
  max_first_page?: number;
  // A number field of the list; when the table runs onto the next page its running total prints as carried / brought forward.
  carry_field?: string;
  // A cell with nothing to print gives its width to its neighbour in the row.
  close_up_empty?: boolean;
  // Columns take the width their content needs (the minimum widths still apply), instead of fixed or relative widths.
  fit_columns?: boolean;
  // At a page break, at least this many rows stay together on each side (no single row left at the bottom or top).
  keep_rows?: number;
  // A long list prints a short note in place and the full table on annexure pages at the end.
  annexure?: TableAnnexure;
  // When columns set in mm are wider than the page: shrink the text and fit the columns to the page.
  wide?: TableWide;
  // Full width by default; a % of the space between the margins, a fixed mm width, or as wide as the content.
  width?: TableWidth;
  width_value?: number;
  align?: "left" | "center" | "right";
  style?: BlockStyle;
  rules?: Rules;
  // Set while rendering only (never saved): the columns from data of this print.
  _col?: ColumnExpansion;
};

// col: the column in the printed grid; edit: the column of the saved grid it comes from (they differ for columns from data).
type Cell = { text: string; colSpan: number; rowSpan: number; item?: CmsValues; th: boolean; empty?: boolean; col?: number; edit?: number; style?: CellStyle | null; scope?: CmsValues };
type Row = {
  key: string;
  // The grid row this row was made from (the canvas maps a clicked cell back to the grid).
  src?: number;
  cells: Cell[];
  kind: "header" | "body" | "group" | "none";
  repeat?: string;
  zebra?: boolean;
  height_mm?: number;
  total?: boolean;
  // Never end a page on this row (a group heading, or an item with sub-items merged beside it).
  keepNext?: boolean;
  // The first row of an item (the annexure keeps whole items in place).
  itemStart?: boolean;
  // What this row adds to the carried total (the item's, or the sub-item's, carry field).
  carry?: number;
  // The item's cells merged down beside its sub-items (removed from this row): a page starting here prints them again.
  merged?: { cell: Cell }[];
  mergedLeft?: number;
};

const BORDER: Record<BorderSide, string> = { none: "none", thin: "0.6pt solid #333", thick: "1.5pt solid #111" };

export function cellCss(style?: CellStyle | null): CSSProperties {
  const css: CSSProperties = {};
  if (!style) return css;
  if (style.bold) css.fontWeight = 600;
  if (style.italic) css.fontStyle = "italic";
  if (style.align) css.textAlign = style.align;
  if (style.valign) css.verticalAlign = style.valign;
  const fontSize = fontSizeCss(style.size, style.size_px);
  if (fontSize) css.fontSize = fontSize;
  if (style.color) css.color = style.color;
  if (style.fill) css.background = style.fill;
  const b = style.border || {};
  if (b.top) css.borderTop = BORDER[b.top];
  if (b.right) css.borderRight = BORDER[b.right];
  if (b.bottom) css.borderBottom = BORDER[b.bottom];
  if (b.left) css.borderLeft = BORDER[b.left];
  return css;
}

export const isRepeating = (p: TableProps) => p.format !== "fixed" && !!p.repeat_list;

// Each row of a repeating table can print its place in the list as {row.no} (1, 2, 3 …).
export const ROW_NO = "row.no";

// keep_first: the first max_items items print in place with the note under them; the rest go to the annexure.
// when: "more_than" N items, or "overflows" (the table doesn't fit in the space left on its page).
export type TableAnnexure = { when: "off" | "more_than" | "overflows"; max_items: number; note: string; heading: string; keep_first?: boolean };
// shrink: smaller text so mm columns fit; split: the columns that don't fit print as further parts on the next pages,
// each repeating the first repeat_columns columns (e.g. the description).
// max_columns: at most this many columns per part when splitting; otherwise the columns after it are not printed.
export type TableWide = { when_too_wide: "off" | "shrink" | "split"; min_text_pt: number; repeat_columns?: number; part_label?: string; max_columns?: number };
export const annexureDefaults = (): TableAnnexure => ({
  when: "more_than",
  max_items: 10,
  note: "As per Annexure {annexure} attached",
  heading: "Annexure {annexure}",
});
export const fillAnnex = (text: string, letter: string) => (text || "").replace(/\{annexure\}/g, letter);

// Tables the pager may move to an annexure when they don't fit the page.
export const annexWhenOverflowing = (p: TableProps, state: Pick<RenderState, "mode">) =>
  p.annexure?.when === "overflows" && state.mode === "values" && isRepeating(p);

// Whether the table goes to an annexure on this record: more items (after Only where) than allowed in place.
export function annexed(p: TableProps, state: RenderState): boolean {
  const a = p.annexure;
  if (!a || a.when !== "more_than" || state.mode !== "values" || !isRepeating(p)) return false;
  const items = listValue(state.values[p.repeat_list]).filter((item) => groupHolds(state, p.only_where, item));
  return items.length > Math.max(0, a.max_items || 0);
}

// Too-wide tables: mm columns wider than the page. Returns the text scale and the columns as shares of the page, or
// null when the table fits or shrinking is off. Columns without a mm width count as 15 mm.
export function shrinkPlan(p: TableProps, visible: number[], printable?: number, basePt?: number): { scale: number; widths: string[] } | null {
  if (p.wide?.when_too_wide !== "shrink" || !printable || !p.grid.cols?.some((c) => (c?.width_mm ?? 0) > 0)) return null;
  const mm = visible.map((c) => p.grid.cols?.[c]?.width_mm || 15);
  const total = mm.reduce((a, b) => a + b, 0);
  if (total <= printable) return null;
  const min = basePt ? Math.min(1, (p.wide.min_text_pt || 6.5) / basePt) : 0.7;
  return { scale: Math.max(printable / total, min), widths: mm.map((w) => `${(w / total) * 100}%`) };
}

// The table as it prints with this record: columns from data expanded (only with values; the canvas in "field
// names" mode shows each repeating column once, marked).
export function withDataColumns<T extends TableProps>(p: T, state: Pick<RenderState, "mode" | "values">): T {
  if (state.mode !== "values" || p.format === "transposed" || p._col) return p;
  const exp = expandColumns(p.grid, p.widths, (key) => listValue(state.values[key]));
  return exp ? { ...p, grid: exp.grid, widths: exp.widths, _col: exp } : p;
}

export const CARRY_LABELS = { end: "Carried forward", top: "Brought forward" };
const carryText = (label: string, total: string) => (label ? `${label}: ${total}` : total);

export function tableChunks(raw: TableProps, state: RenderState): number[][] {
  const p = withDataColumns(raw, state);
  if (p.wide?.when_too_wide !== "split") return [[]];
  const { hidden } = tableRows(p, state);
  return wideChunks(p, Array.from({ length: p.grid.columns }, (_, c) => c).filter((c) => !hidden.has(c)), state.printable_mm);
}

// "Close up empty cells": in a row, a cell with nothing to print gives its width to the cell before it (or after
// it when it is the first), so label : value boxes don't leave holes. Rows that are empty throughout stay as they are.
function closeUp(row: Row, state: RenderState): Row {
  if (row.kind !== "body" && row.kind !== "header") return row;
  const empty = row.cells.map((c) => cellIsEmpty(state, c.text, c.scope ?? state.values, c.item));
  if (!empty.some(Boolean) || empty.every(Boolean)) return row;
  const cells: Cell[] = [];
  let carry = 0;
  row.cells.forEach((c, i) => {
    if (empty[i]) {
      if (cells.length) cells[cells.length - 1] = { ...cells[cells.length - 1], colSpan: cells[cells.length - 1].colSpan + c.colSpan };
      else carry += c.colSpan;
      return;
    }
    cells.push({ ...c, colSpan: c.colSpan + carry });
    carry = 0;
  });
  return { ...row, cells };
}

// A field the user cannot see counts as filled, so a dropped row or column never tells that it is empty.
function cellIsEmpty(state: RenderState, text: string, values: CmsValues, item?: CmsValues): boolean {
  const parts = splitTokens(text);
  if (parts.some((p) => p.kind === "formula")) return false;
  const literal = parts.filter((p) => p.kind === "text").map((p) => (p as { text: string }).text).join("");
  if (literal.replace(/[\s:/,·-]/g, "")) return false;
  return parts.filter((p) => p.kind === "token").every((p) => {
    const key = (p as { key: string }).key;
    return canSee(state, key) && isEmpty(lookup(values, key, item));
  });
}

function templateRow(p: TableProps, r: number, rowKey: string, kind: Row["kind"], item?: CmsValues): Row {
  const row = p.grid.rows[r];
  const src = row?.cells || [];
  const th = kind === "header";
  const cells: Cell[] = spanCells(row || { cells: [] }, p.grid.columns).map(({ c, span }) => {
    const colItem = p._col?.items[c];
    return {
      text: src[c] ?? "",
      colSpan: span,
      rowSpan: 1,
      item: colItem ? { ...(item ?? {}), ...colItem } : item,
      th,
      col: c,
      edit: p._col ? p._col.src[c] : c,
      style: row?.styles?.[c],
    };
  });
  return { key: rowKey, cells, kind, height_mm: row?.height_mm, src: r };
}

// Grouped columns: a top header cell over one column with an empty cell under it fills both header rows.
function joinGroupedHeaders(p: TableProps, header: Row[]): Row[] {
  if (p.format !== "grouped" || header.length < 2) return header;
  const [top, second, ...rest] = header;
  const under = new Map(second.cells.map((c) => [c.col, c]));
  const joined = new Set<number>();
  const cells = top.cells.map((c) => {
    const below = c.col !== undefined ? under.get(c.col) : undefined;
    if (c.colSpan !== 1 || !below || below.colSpan !== 1 || (below.text || "").trim()) return c;
    joined.add(c.col!);
    return { ...c, rowSpan: 2 };
  });
  return [{ ...top, cells }, { ...second, cells: second.cells.filter((c) => c.col === undefined || !joined.has(c.col)) }, ...rest];
}

function sortItems(items: CmsValues[], key: string, dir: "asc" | "desc") {
  if (!key) return items;
  const sorted = [...items].sort((a, b) => {
    const x = a[key];
    const y = b[key];
    if (typeof x === "number" && typeof y === "number") return x - y;
    return String(x ?? "").localeCompare(String(y ?? ""), undefined, { numeric: true });
  });
  return dir === "desc" ? sorted.reverse() : sorted;
}

// The row printed after each group, if it is a real row outside the header and the repeating rows.
export function groupTotalRow(p: TableProps, headerCount: number, from: number, to: number): number | null {
  const r = p.group_total_row ?? -1;
  if (!p.group_by || !isRepeating(p) || p.format === "transposed") return null;
  return r >= headerCount && r < p.grid.rows.length && (r < from || r > to) ? r : null;
}

// Columns to drop: a column rule that fails, or a column empty on every body row (hide-if-empty, or the whole
// table's "hide empty columns").
function hiddenColumns(p: TableProps, state: RenderState, body: Row[]): Set<number> {
  const hidden = new Set<number>();
  if (state.mode !== "values" || p.format === "transposed") return hidden;
  for (let c = 0; c < p.grid.columns; c++) {
    const col = p.grid.cols?.[c];
    if (col?.show_when && (col.show_when.rules || []).some((r) => r.key) && !groupHolds(state, col.show_when)) {
      hidden.add(c);
      continue;
    }
    if (!(col?.hide_if_empty || p.hide_empty_columns)) continue;
    const covering = body
      .filter((r) => r.kind === "body")
      .map((row) => row.cells.find((cell) => cell.col !== undefined && cell.col <= c && c < cell.col + cell.colSpan))
      .filter(Boolean) as Cell[];
    // A cell spanning other columns keeps the column unless it is empty too.
    if (covering.length && covering.every((cell) => cellIsEmpty(state, cell.text, cell.scope ?? state.values, cell.item))) hidden.add(c);
  }
  // "Show at most N columns" without splitting: the columns after the first N shown are left out.
  const max = p.wide?.max_columns ?? 0;
  if (max > 0 && p.wide?.when_too_wide !== "split")
    Array.from({ length: p.grid.columns }, (_, c) => c)
      .filter((c) => !hidden.has(c))
      .slice(max)
      .forEach((c) => hidden.add(c));
  return hidden;
}

function dropColumns(row: Row, hidden: Set<number>): Row {
  if (!hidden.size || row.kind === "group" || row.kind === "none") return row;
  const cells = row.cells
    .map((cell) => {
      if (cell.col === undefined) return cell;
      let span = 0;
      for (let c = cell.col; c < cell.col + cell.colSpan; c++) if (!hidden.has(c)) span++;
      return span ? { ...cell, colSpan: span } : null;
    })
    .filter(Boolean) as Cell[];
  const merged = row.merged?.filter((m) => m.cell.col === undefined || !hidden.has(m.cell.col));
  return { ...row, cells, ...(merged ? { merged } : {}) };
}

// extraHidden: columns left out of this part of a too-wide table.
export function tableRows(p: TableProps, state: RenderState, extraHidden?: Set<number>): { header: Row[]; body: Row[]; hidden: Set<number> } {
  const { mode, values, index } = state;
  // The order and the groups would tell the values of a field the user cannot see.
  const sortBy = canSee(state, p.sort_by) ? p.sort_by : "";
  const groupBy = canSee(state, p.group_by) ? p.group_by : "";
  const rows = p.grid.rows;
  const headerCount = Math.min(p.format === "grouped" ? Math.max(2, p.header_rows) : p.header_rows, rows.length);
  const header = joinGroupedHeaders(p, Array.from({ length: headerCount }, (_, r) => templateRow(p, r, `h${r}`, "header")));
  const body: Row[] = [];
  const repeating = isRepeating(p);
  const from = Math.max(headerCount, Math.min(p.repeat_from, rows.length - 1));
  const to = Math.max(from, Math.min(p.repeat_to, rows.length - 1));
  const listLabel = index[p.repeat_list]?.label ?? p.repeat_list;
  const totalRow = groupTotalRow(p, headerCount, from, to);
  const subLabel = index[p.sub_list]?.label ?? p.sub_list;

  if (p.format === "transposed" && repeating) {
    const items: (CmsValues | undefined)[] =
      mode === "values"
        ? sortItems(listValue(values[p.repeat_list]).filter((item) => groupHolds(state, p.only_where, item)), sortBy, p.sort_dir).map((item, i) => ({ ...item, [ROW_NO]: i + 1 }))
        : [undefined];
    const all: Row[] = rows.map((row, r) => ({
      key: `t${r}`,
      kind: r < headerCount ? "header" : "body",
      height_mm: row.height_mm,
      cells: [
        { text: row.cells[0] ?? "", colSpan: 1, rowSpan: 1, th: true, style: row.styles?.[0] },
        ...items.map((item) => ({ text: row.cells[1] ?? "", colSpan: 1, rowSpan: 1, item, th: r < headerCount, style: row.styles?.[1] })),
      ],
    }));
    if (mode === "values" && p.hide_empty_lines) all.forEach((row) => row.cells.forEach((cell) => (cell.text = linesWithValues(state, cell.text, values, cell.item))));
    return { header: all.filter((r) => r.kind === "header"), body: all.filter((r) => r.kind !== "header"), hidden: new Set() };
  }

  // Sub-table with the item's cells beside its sub-items: the item row and the sub-item row must be next to each
  // other and have no spans, so each cell sits in its own column.
  const beside =
    p.format === "subtable" &&
    !!p.parent_beside &&
    !!p.sub_list &&
    from + 1 === p.sub_row &&
    to === p.sub_row &&
    !p.grid.rows.slice(from, to + 1).some((row) => row.spans?.some((s) => s !== 1));

  const carryInSub = !!p.carry_field && !!p.sub_list && index[p.carry_field]?.listKey === p.sub_list;
  const num = (v: unknown) => (typeof v === "number" ? v : Number(v) || 0);
  // The item's carry field counts once, on its first row; a sub-item's on each sub-item row.
  const itemRows = (item: CmsValues, i: number): Row[] => {
    const rows = itemRowsRaw(item, i);
    const cf = p.carry_field;
    if (cf && !carryInSub && rows[0]) rows[0] = { ...rows[0], carry: num(item[cf]) };
    if (rows[0]) rows[0] = { ...rows[0], itemStart: true };
    return rows;
  };
  const subCarry = (sub: CmsValues) => (p.carry_field && carryInSub ? num(sub[p.carry_field]) : undefined);
  const itemRowsRaw = (item: CmsValues, i: number): Row[] => {
    const out: Row[] = [];
    const subsAll = p.format === "subtable" && p.sub_list ? listValue(item[p.sub_list]) : [];
    // Empty sub-items go before the merge is built, or the merged cell would span rows that are no longer there.
    const subs =
      beside && mode === "values" && p.hide_empty_rows
        ? subsAll.filter((sub) => templateRow(p, p.sub_row, "", "body", { ...item, ...sub }).cells.some((c) => !cellIsEmpty(state, c.text, c.scope ?? values, c.item)))
        : subsAll;
    if (beside) {
      const parent = templateRow(p, from, `i${i}-p`, "body", item);
      if (!subs.length) return [{ ...parent, zebra: i % 2 === 1 }];
      const subRows: Row[] = subs.map((sub, j) => ({ ...templateRow(p, p.sub_row, `i${i}-s${j}`, "body", { ...item, ...sub }), zebra: i % 2 === 1, carry: subCarry(sub) }));
      parent.cells.forEach((cell) => {
        if (cell.col === undefined || !(cell.text || "").trim()) return;
        subRows.forEach((sr, j) => {
          const at = sr.cells.findIndex((c) => c.col === cell.col);
          if (at < 0) return;
          const merged = { ...cell, rowSpan: subs.length, style: cell.style ?? sr.cells[at].style };
          if (j === 0) sr.cells[at] = merged;
          else {
            sr.cells.splice(at, 1);
            sr.merged = [...(sr.merged ?? []), { cell: merged }];
            sr.mergedLeft = subs.length - j;
          }
        });
      });
      subRows.slice(0, -1).forEach((sr) => (sr.keepNext = true));
      return subRows;
    }
    for (let g = from; g <= to; g++) {
      if (p.format === "subtable" && g === p.sub_row && p.sub_list) {
        subs.forEach((sub, j) => out.push({ ...templateRow(p, g, `i${i}-${g}-${j}`, "body", { ...item, ...sub }), zebra: i % 2 === 1, carry: subCarry(sub) }));
        continue;
      }
      // An item's own rows stay with its first sub-item.
      out.push({ ...templateRow(p, g, `i${i}-${g}`, "body", item), zebra: i % 2 === 1, keepNext: p.format === "subtable" && g < p.sub_row && subs.length > 0 });
    }
    return out;
  };

  for (let r = headerCount; r < rows.length; r++) {
    const inGroup = repeating && r >= from && r <= to;
    if (r === totalRow) {
      if (mode === "names") body.push({ ...templateRow(p, r, `gt${r}`, "body"), repeat: "↻ After each group", total: true });
      continue;
    }
    if (!inGroup) {
      body.push(templateRow(p, r, `s${r}`, "body"));
      continue;
    }
    if (r !== from) continue;
    if (mode === "names") {
      if (p.group_by) body.push({ key: "gh", kind: "group", cells: [{ text: p.group_heading || `{${p.group_by}}`, colSpan: p.grid.columns, rowSpan: 1, th: false }], repeat: "↻ Group heading" });
      if (beside) {
        const parent = templateRow(p, from, "n-p", "body", undefined);
        const sub = templateRow(p, p.sub_row, "n-s", "body", undefined);
        sub.cells = sub.cells.map((c) => {
          const pc = parent.cells.find((x) => x.col === c.col);
          return pc && (pc.text || "").trim() ? pc : c;
        });
        body.push({ ...sub, repeat: `↻ For each ${listLabel} · each ${subLabel}` });
        continue;
      }
      for (let g = from; g <= to; g++) {
        const row = templateRow(p, g, `n${g}`, "body", undefined);
        row.repeat = g === from ? `↻ For each ${listLabel}` : p.format === "subtable" && g === p.sub_row ? `↻ For each ${subLabel}` : undefined;
        body.push(row);
      }
      continue;
    }
    let items = listValue(values[p.repeat_list]).filter((item) => groupHolds(state, p.only_where, item));
    if (p.format === "subtable" && p.sub_list && p.hide_empty_parents) items = items.filter((item) => listValue(item[p.sub_list]).length > 0);
    items = sortItems(items, sortBy, p.sort_dir);
    if (!items.length) {
      if (p.if_none) body.push({ key: "none", kind: "none", cells: [{ text: p.if_none, colSpan: p.grid.columns, rowSpan: 1, th: false }] });
      continue;
    }
    // Consecutive items with the same Group by value form one group (sort by the same field to gather them).
    const groups: { value: unknown; items: CmsValues[]; first: number }[] = [];
    items.forEach((item, i) => {
      const value = groupBy ? item[groupBy] : undefined;
      const last = groups[groups.length - 1];
      if (last && (!groupBy || last.value === value)) last.items.push(item);
      else groups.push({ value, items: [item], first: i });
    });
    groups.forEach((grp, gi) => {
      if (p.group_by) {
        const text = p.group_heading ? p.group_heading : !groupBy ? (p.rules?.if_cant_see === "blank" ? "" : "Ø") : String(grp.value ?? "—");
        body.push({ key: `g${gi}`, kind: "group", keepNext: true, cells: [{ text, item: grp.items[0], colSpan: p.grid.columns, rowSpan: 1, th: false }] });
      }
      grp.items.forEach((item, k) => body.push(...itemRows({ ...item, [ROW_NO]: grp.first + k + 1 }, grp.first + k)));
      if (totalRow !== null) {
        const scope = { ...values, [p.repeat_list]: grp.items };
        const row = templateRow(p, totalRow, `gt${gi}`, "body");
        // Plain fields read the group's first item (e.g. its job number); totals add up the group's items.
        body.push({ ...row, total: true, cells: row.cells.map((c) => ({ ...c, scope, item: grp.items[0] })) });
      }
    });
  }

  if (mode === "values" && (p.hide_empty_lines || p.format === "block")) {
    body.forEach((row) => row.cells.forEach((cell) => (cell.text = linesWithValues(state, cell.text, cell.scope ?? values, cell.item))));
  }
  let shown = body;
  if (mode === "values" && p.hide_empty_rows) {
    shown = body.filter((row) => row.kind !== "body" || row.total || row.cells.some((cell) => !cellIsEmpty(state, cell.text, cell.scope ?? values, cell.item)));
  }
  const hidden = hiddenColumns(p, state, shown);
  extraHidden?.forEach((c) => hidden.add(c));
  const tidy = (r: Row) => {
    const dropped = dropColumns(r, hidden);
    return mode === "values" && p.close_up_empty ? closeUp(dropped, state) : dropped;
  };
  return { header: header.map(tidy), body: shown.map(tidy), hidden };
}

// Column widths for the visible columns: mm where a column has one (the rest share what is left), otherwise the
// relative widths typed for the table, raised to each column's minimum width. Sized to content: only the minimums
// (a <col> width is a minimum in an auto-layout table).
function columnWidths(p: TableProps, hidden: Set<number>, printable?: number): (string | undefined)[] | null {
  const n = p.grid.columns;
  const visible = Array.from({ length: n }, (_, c) => c).filter((c) => !hidden.has(c));
  const mins = visible.map((c) => p.grid.cols?.[c]?.min_width_mm || undefined);
  if (p.fit_columns) return mins.some(Boolean) ? mins.map((m) => (m ? `${m}mm` : undefined)) : null;
  if (p.grid.cols?.some((col) => (col?.width_mm ?? 0) > 0)) {
    const fixed = visible.map((c) => p.grid.cols?.[c]?.width_mm || 0);
    const autos = fixed.filter((w) => !w).length;
    // The columns without mm share what is left; one below its minimum gets the minimum.
    const share = printable && autos ? (printable - fixed.reduce((a, b) => a + b, 0)) / autos : 0;
    return visible.map((_, i) => (fixed[i] ? `${fixed[i]}mm` : mins[i] && share < mins[i]! ? `${mins[i]}mm` : undefined));
  }
  const typed = (p.widths || "").split(",").map((w) => Number(w.trim()));
  const valid = typed.length === n && typed.every((w) => w > 0);
  if (!valid && !mins.some(Boolean)) return null;
  const rel = visible.map((c) => (valid ? typed[c] : 1));
  const pct = printable && mins.some(Boolean) ? applyMinWidths(rel, mins, printable) : rel.map((w) => (w / rel.reduce((a, b) => a + b, 0)) * 100);
  return pct.map((w) => `${w}%`);
}

// Saved once (Enter or clicking away), so a typing session is one undo step. initial: the draft when it differs from the
// saved text (keys typed before the box opened). multiline: Enter starts a new line and Ctrl / Cmd + Enter saves.
export function CellTyping({ text, initial, multiline, listKey, onDone }: { text: string; initial?: string; multiline?: boolean; listKey?: string; onDone: (text: string | null) => void }) {
  const canvas = useContext(CanvasContext);
  const { index } = useFields();
  const [draft, setDraft] = useState(initial ?? text);
  const draftRef = useRef(initial ?? text);
  draftRef.current = draft;
  // Where the search was opened: at a typed "{" (brace), or from the button over the selection (at..end).
  const [pop, setPop] = useState<{ at: number; end: number; brace: boolean } | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = area.current;
    if (el) el.setSelectionRange(el.value.length, el.value.length);
  }, []);
  const done = useRef(false);
  const finish = (value: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(value === text ? null : value);
  };
  const focusAt = (caret: number) =>
    setTimeout(() => {
      const el = area.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(caret, caret);
    });
  const pick = (key: string) => {
    if (!pop) return;
    const insert = index[key]?.type === "list" && !key.startsWith("=") ? `=count(${key})` : key;
    const end = pop.brace ? pop.at + 1 : pop.end;
    setDraft(`${draft.slice(0, pop.at)}{${insert}}${draft.slice(end)}`);
    setPop(null);
    focusAt(pop.at + insert.length + 2);
  };
  const leave = (how: FieldSearchExit) => {
    if (!pop) return;
    setPop(null);
    if (!pop.brace) focusAt(pop.at);
    else if (how === "remove_brace" && draft[pop.at] === "{") {
      setDraft(draft.slice(0, pop.at) + draft.slice(pop.at + 1));
      focusAt(pop.at);
    } else focusAt(pop.at + 1);
  };
  const wrap = useRef<HTMLSpanElement>(null);
  const finishRef = useRef(finish);
  finishRef.current = finish;
  // Clicking anywhere else saves, also where the canvas keeps focus from moving (so no blur happens).
  useEffect(() => {
    const doc = wrap.current?.ownerDocument;
    if (!doc) return;
    const away = (e: Event) => {
      const t = e.target as Element | null;
      if (wrap.current?.contains(t) || t?.closest?.(".cms-pop--floating")) return;
      finishRef.current(draftRef.current);
    };
    doc.addEventListener("pointerdown", away, true);
    return () => doc.removeEventListener("pointerdown", away, true);
  }, []);
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();
  return (
    <span ref={wrap} className="cms-celledit-wrap" onClick={stop} onDoubleClick={stop}>
      <textarea
        ref={area}
        className="cms-celledit"
        autoFocus
        rows={Math.max(1, draft.split("\n").length)}
        value={draft}
        onChange={(e) => {
          const next = e.target.value;
          const caret = e.target.selectionStart ?? next.length;
          const brace = typedBrace(draft, next, caret, (e.nativeEvent as InputEvent).inputType);
          if (brace !== null) setPop({ at: brace, end: brace + 1, brace: true });
          setDraft(next);
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Escape") finish(null);
          else if (e.key === "Enter" && (multiline ? e.metaKey || e.ctrlKey : !e.shiftKey)) {
            e.preventDefault();
            finish(draft);
          }
        }}
        // While the search is open, focus is in its box: that is not "clicking away".
        onBlur={() => !pop && finish(draft)}
      />
      <button
        type="button"
        className="cms-celledit__btn"
        title="Insert a field (or type {)"
        aria-label="Insert a field"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          if (pop) return leave("keep_brace");
          const el = area.current;
          const at = el?.selectionStart ?? draft.length;
          setPop({ at, end: el?.selectionEnd ?? at, brace: false });
        }}
      >
        {"{ }"}
      </button>
      {pop && (
        <FieldPopover
          listKey={listKey}
          anchor={area.current}
          attach={canvas?.attachHandle}
          onPick={pick}
          onExit={leave}
          onDismiss={() => {
            // The search lost focus to something else on the page: close it and save, as clicking away does.
            setPop(null);
            finish(draftRef.current);
          }}
        />
      )}
    </span>
  );
}

export function TableBlock(props: TableProps & { id: string; editing: boolean; usedKeys: string[] }): ReactElement {
  const state = useRenderState();
  const p = withDataColumns(props, state);
  const canvas = useContext(CanvasContext);
  const live = p.editing && !!canvas && !state.paginated;
  const focus = useSyncExternalStore(cellFocus.subscribe, cellFocus.get, cellFocus.get);
  const tableRef = useRef<HTMLTableElement>(null);
  useEffect(() => (live && tableRef.current ? canvas!.attach(tableRef.current) : undefined), [live, canvas]);
  // rk: the rendered row's key, so a template row repeated for each item opens one editor, not one per item.
  const [typing, setTyping] = useState<{ r: number; c: number; rk?: string } | null>(null);
  const cellAt = (target: EventTarget | null) => {
    const td = (target as HTMLElement | null)?.closest?.("[data-cell]") as HTMLElement | null;
    if (!td) return null;
    const [r, c] = (td.dataset.cell || "").split(":").map(Number);
    return { r, c, rk: td.dataset.rk };
  };
  const onCellDoubleClick = (e: { target: EventTarget | null }) => {
    const at = cellAt(e.target);
    if (at) setTyping(at);
  };
  const [menu, setMenu] = useState<MenuState | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const onCellMenu = (e: ReactMouseEvent) => {
    const at = cellAt(e.target);
    if (!at) return;
    e.preventDefault();
    cellFocus.set({ tableId: p.id, r: at.r, c: at.c });
    setTimeout(() => canvas?.select(p.id), 0);
    setMenu({ x: e.clientX, y: e.clientY, r: at.r, c: at.c, span: Math.max(1, p.grid.rows[at.r]?.spans?.[at.c] || 1), columns: p.grid.columns, rows: p.grid.rows.length });
  };
  const wrapRef = useRef<HTMLDivElement>(null);
  const onCellClick = (e: { target: EventTarget | null }) => {
    const td = (e.target as HTMLElement | null)?.closest?.("[data-cell]") as HTMLElement | null;
    if (!td) return;
    const [r, c] = (td.dataset.cell || "").split(":").map(Number);
    cellFocus.set({ tableId: p.id, r, c });
    // After Puck's own click handling, which would otherwise leave the table unselected.
    setTimeout(() => canvas?.select(p.id), 0);
  };
  const slice = state.slices?.[p.id];
  let { header, body, hidden } = tableRows(p, state);
  // A part of a too-wide table: the columns of the other parts are left out (the repeated ones stay).
  const chunks = slice?.chunk !== undefined ? wideChunks(p, Array.from({ length: p.grid.columns }, (_, c) => c).filter((c) => !hidden.has(c)), state.printable_mm) : null;
  if (chunks && chunks.length > 1 && slice?.chunk !== undefined) {
    const keep = new Set(chunks[slice.chunk]);
    const others = new Set(Array.from({ length: p.grid.columns }, (_, c) => c).filter((c) => !keep.has(c)));
    ({ header, body, hidden } = tableRows(p, state, others));
  }
  const shownBody = slice ? sliceRows(body, slice.from, slice.to) : body;
  const shownHeader = slice && slice.continued && !p.repeat_header ? [] : header;
  const visible = Array.from({ length: p.grid.columns }, (_, c) => c).filter((c) => !hidden.has(c));
  const shrink = p.format === "transposed" ? null : shrinkPlan(p, visible, state.printable_mm, state.base_pt);
  const widths = shrink ? shrink.widths : columnWidths(p, hidden, state.printable_mm);
  const resizable = live && !p._col && !p.fit_columns && p.format !== "transposed" && hidden.size === 0 && !shrink && !(chunks && chunks.length > 1) && p.grid.columns > 1;
  const commitWidths = (px: number[]) => {
    if (p.grid.cols?.some((col) => (col?.width_mm ?? 0) > 0))
      canvas!.patchProps(p.id, { grid: { ...p.grid, cols: px.map((w, i) => ({ ...(p.grid.cols?.[i] ?? {}), width_mm: Math.max(3, Math.round((w * 25.4) / 96)) })) } });
    else canvas!.patchProps(p.id, { widths: toPercents(px).join(", ") });
  };
  // Every column repeats for a list that is empty in this record: nothing to print but "If none".
  if (p._col && p.grid.columns === 0)
    return (
      <Block rules={p.rules} style={p.style} editing={p.editing} usedKeys={p.usedKeys}>
        {p.if_none ? <div className="cms-table__none">{p.if_none}</div> : null}
      </Block>
    );
  if (slice?.annex?.role === "note")
    return (
      <Block rules={p.rules} style={p.style} editing={p.editing} usedKeys={p.usedKeys}>
        <div className="cms-annex-note">
          <TokenText text={fillAnnex(p.annexure?.note ?? "", slice.annex.letter)} />
        </div>
      </Block>
    );
  const columns = p.format === "transposed" ? (header[0] || body.find((r) => r.kind === "body"))?.cells.length ?? 1 : p.grid.columns - hidden.size;
  const colSpanAll = Math.max(1, columns);
  const cls = `cms-table cms-table--${p.borders}${p.zebra ? " cms-table--zebra" : ""}`;
  const cell = (c: Cell, i: number, row: Row) => {
    const Tag = c.th ? "th" : "td";
    const css = { ...(c.th && p.header_fill ? { background: p.header_fill } : {}), ...cellCss(c.style) };
    return (
      <Tag
        key={i}
        colSpan={c.colSpan > 1 ? c.colSpan : undefined}
        rowSpan={c.rowSpan > 1 ? c.rowSpan : undefined}
        style={Object.keys(css).length ? css : undefined}
        data-cell={live && row.src !== undefined && c.edit !== undefined ? `${row.src}:${c.edit}` : undefined}
        data-rk={live && row.src !== undefined && c.edit !== undefined ? row.key : undefined}
        className={live && focus?.tableId === p.id && focus.r === row.src && focus.c === c.edit ? "cms-cell--focus" : undefined}
      >
        {row.repeat && i === 0 && <span className="cms-table__marker">{row.repeat}</span>}
        {state.mode !== "values" && row.key === "h0" && c.col !== undefined && p.grid.cols?.[c.col]?.repeat_list && (
          <span className="cms-table__marker">↻ Column for each {state.index[p.grid.cols[c.col]!.repeat_list!]?.label ?? p.grid.cols[c.col]!.repeat_list}</span>
        )}
        {live && typing && typing.r === row.src && typing.c === c.edit && (!typing.rk || typing.rk === row.key) && c.col === (p._col ? p._col.src.indexOf(c.edit) : c.edit) ? (
          <CellTyping
            // The saved cell's text: p.grid has the repeated columns expanded, so its indexes are not the saved ones.
            text={props.grid.rows[typing.r]?.cells[typing.c] ?? ""}
            listKey={(p.repeat_list && typing.r >= p.repeat_from && typing.r <= p.repeat_to ? p.repeat_list : undefined) || props.grid.cols?.[typing.c]?.repeat_list || undefined}
            onDone={(text) => {
              const at = typing;
              setTyping(null);
              if (text !== null && at) canvas!.editTable(p.id, { kind: "text", r: at.r, c: at.c, text });
            }}
          />
        ) : (
        <TokenText text={c.text} item={c.item} values={c.scope} mask={p.rules?.if_cant_see} format={c.style?.format} options={c.style?.format_options} />
        )}
      </Tag>
    );
  };
  const height = (row: Row) => (row.height_mm ? { height: `${row.height_mm}mm` } : undefined);
  // The running total of the carry field over the rows before row n, formatted like the field.
  const carried = (n: number): string | null => {
    if (!p.carry_field || state.mode !== "values") return null;
    if (!canSee(state, p.carry_field)) return p.rules?.if_cant_see === "blank" ? "" : "Ø";
    const sum = body.slice(0, n).reduce((acc, row) => acc + (row.carry ?? 0), 0);
    return formatValue(Math.round(sum * 100) / 100, state.index[p.carry_field], undefined, state.values) || "0";
  };
  const tableEl = (
    <table ref={tableRef} onClick={live ? onCellClick : undefined} onDoubleClick={live ? onCellDoubleClick : undefined} onContextMenu={live ? onCellMenu : undefined} className={cls} style={shrink ? { ...tableCss({ ...p, width: "full" }), fontSize: `${shrink.scale}em` } : p.fit_columns ? { ...tableCss(p), tableLayout: "auto" } : tableCss(p)}>
        {widths && widths.length === columns ? (
          <colgroup>
            {widths.map((w, i) => (
              <col key={i} style={w ? { width: w } : undefined} />
            ))}
          </colgroup>
        ) : (
          resizable && (
            <colgroup>
              {Array.from({ length: columns }, (_, i) => (
                <col key={i} />
              ))}
            </colgroup>
          )
        )}
        {shownHeader.length > 0 && (
          <thead>
            {shownHeader.map((row) => (
              <tr key={row.key} style={height(row)}>
                {row.cells.map((c, i) => cell(c, i, row))}
              </tr>
            ))}
          </thead>
        )}
        <tbody>
          {shownBody.map((row, i) => {
            const n = (slice?.from ?? 0) + i;
            const keep = row.keepNext ? "1" : undefined;
            if (row.kind === "group")
              return (
                <tr key={row.key} className={`cms-table__group${row.repeat ? " cms-table__repeat" : ""}`} data-row={n} data-keep={keep}>
                  <td colSpan={colSpanAll}>
                    {row.repeat && <span className="cms-table__marker">{row.repeat}</span>}
                    <TokenText text={row.cells[0].text} item={row.cells[0].item} mask={p.rules?.if_cant_see} />
                  </td>
                </tr>
              );
            if (row.kind === "none")
              return (
                <tr key={row.key} data-row={n}>
                  <td colSpan={colSpanAll} className="cms-table__none">
                    {row.cells[0].text}
                  </td>
                </tr>
              );
            const cls = [row.repeat ? "cms-table__repeat" : "", row.zebra ? "cms-table__odd" : "", row.total ? "cms-table__total" : ""].filter(Boolean).join(" ");
            return (
              <tr key={row.key} data-row={n} data-keep={keep} data-item={row.itemStart ? "1" : undefined} className={cls || undefined} style={height(row)}>
                {row.cells.map((c, j) => cell(c, j, row))}
              </tr>
            );
          })}
        </tbody>
    </table>
  );
  return (
    <Block rules={p.rules} style={p.style} editing={p.editing} usedKeys={p.usedKeys}>
      {slice?.continued && !(slice.annex?.role === "annex" && slice.annex.first) && (p.top_text || carried(slice.from) !== null) && (
        <div className="cms-table__cont">
          {[p.top_text, carried(slice.from) !== null ? carryText(p.carry_top_label ?? CARRY_LABELS.top, carried(slice.from)!) : ""].filter(Boolean).join(" · ")}
        </div>
      )}
      {slice?.annex?.role === "annex" && slice.annex.first && (
        <div className="cms-annex-heading">
          <TokenText text={fillAnnex(p.annexure?.heading ?? "", slice.annex.letter)} />
        </div>
      )}
      {chunks && chunks.length > 1 && slice?.chunk !== undefined && !slice.continued && (
        <div className="cms-table__cont cms-table__part">
          {(p.wide?.part_label || "Part {part} of {parts}").replace(/\{part\}/g, String(slice.chunk + 1)).replace(/\{parts\}/g, String(chunks.length))}
        </div>
      )}
      {live ? (
        <div ref={wrapRef} className="cms-resizable">
          {resizable && <ColumnResizer box={wrapRef} edges={() => edgesOf(wrapRef.current, Array.from(tableRef.current?.querySelectorAll(":scope > colgroup > col") ?? []))} onCommit={commitWidths} />}
          {focus?.tableId === p.id && <GridLabels box={wrapRef} table={tableRef} />}
          {tableEl}
        </div>
      ) : (
        tableEl
      )}
      {menu && tableRef.current && <CellMenu tableId={p.id} menu={menu} doc={tableRef.current.ownerDocument} onClose={closeMenu} />}
      {slice?.annex?.role === "in_place" && (
        <div className="cms-annex-note">
          <TokenText text={fillAnnex(p.annexure?.note ?? "", slice.annex.letter)} />
        </div>
      )}
      {slice?.continues && (p.end_text || carried(slice.to) !== null) && (
        <div className="cms-table__cont">
          {[p.end_text, carried(slice.to) !== null ? carryText(p.carry_end_label ?? CARRY_LABELS.end, carried(slice.to)!) : ""].filter(Boolean).join(" · ")}
        </div>
      )}
    </Block>
  );
}

// The table's own width and where it sits when narrower than the page.
export function tableCss(p: Pick<TableProps, "width" | "width_value" | "align">): CSSProperties | undefined {
  const v = p.width_value ?? 0;
  const css: CSSProperties = {};
  if (p.width === "percent" && v > 0) css.width = `${Math.min(100, v)}%`;
  else if (p.width === "mm" && v > 0) css.width = `${v}mm`;
  else if (p.width === "auto") Object.assign(css, { width: "auto", tableLayout: "auto" });
  else return undefined;
  if (p.align === "center") Object.assign(css, { marginLeft: "auto", marginRight: "auto" });
  else if (p.align === "right") css.marginLeft = "auto";
  return css;
}

export const tableDefaults = (): TableProps => ({
  grid: { columns: 3, rows: [{ cells: ["Column 1", "Column 2", "Column 3"] }, { cells: ["", "", ""] }] },
  format: "fixed",
  header_rows: 1,
  repeat_list: "",
  repeat_from: 1,
  repeat_to: 1,
  sub_list: "",
  sub_row: 2,
  only_where: { match: "all", rules: [] },
  sort_by: "",
  sort_dir: "asc",
  group_by: "",
  if_none: "",
  hide_empty_lines: false,
  hide_empty_columns: false,
  repeat_header: true,
  widths: "",
  width: "full",
  width_value: 0,
  align: "left",
  borders: "all",
  zebra: false,
  header_fill: "#f2f3f5",
  end_text: "Continued on next page",
  top_text: "Continued from previous page",
  style: {},
  rules: { print_on: "once" },
});
