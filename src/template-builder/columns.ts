// Layout rows of columns (like GrapesJS's "1 Column", "2 Columns", "3 Columns", "2 Columns 3/7"): any block can be
// dropped into a column. Each palette tile is its own component type so dragging it in brings its layout; they share
// one renderer and one panel, and the layout can be changed afterwards.

export const COLUMN_SLOTS = ["col1", "col2", "col3", "col4", "col5", "col6"] as const;
export type ColumnSlot = (typeof COLUMN_SLOTS)[number];
export const MAX_COLUMNS = COLUMN_SLOTS.length;

export type ColumnsLayout = "1" | "2" | "3" | "4" | "5" | "6" | "3/7" | "7/3" | "1/2" | "2/1" | "custom";

// One column's own look; anything left out follows the row.
export type ColumnStyle = {
  fill?: string;
  padding_mm?: number;
  valign?: "top" | "middle" | "bottom";
  border?: "box";
};

export type ColumnsProps = {
  layout: ColumnsLayout;
  // Custom relative widths, e.g. "28,72" (used when layout is custom).
  widths: string;
  gap_mm: number;
  valign: "top" | "middle" | "bottom";
  lines: "none" | "between" | "all";
  // In the Word file the columns print one under the other (for content too wide to sit side by side in Word).
  word_stack?: boolean;
  // By column position; null or missing = the row's look.
  col_styles?: (ColumnStyle | null)[];
} & Partial<Record<ColumnSlot, unknown>>;

export const COLUMN_PRESETS: { value: ColumnsLayout; label: string; widths: number[] }[] = [
  { value: "1", label: "1 column", widths: [1] },
  { value: "2", label: "2 columns", widths: [1, 1] },
  { value: "3", label: "3 columns", widths: [1, 1, 1] },
  { value: "4", label: "4 columns", widths: [1, 1, 1, 1] },
  { value: "5", label: "5 columns", widths: [1, 1, 1, 1, 1] },
  { value: "6", label: "6 columns", widths: [1, 1, 1, 1, 1, 1] },
  { value: "3/7", label: "2 columns (30 / 70)", widths: [3, 7] },
  { value: "7/3", label: "2 columns (70 / 30)", widths: [7, 3] },
  { value: "1/2", label: "2 columns (33 / 67)", widths: [1, 2] },
  { value: "2/1", label: "2 columns (67 / 33)", widths: [2, 1] },
];

// The palette tiles: component type → the layout it starts with and the tile's name.
export const COLUMN_TYPES: Record<string, { layout: ColumnsLayout; tile: string }> = {
  Columns1: { layout: "1", tile: "1 Column" },
  Columns2: { layout: "2", tile: "2 Columns" },
  Columns3: { layout: "3", tile: "3 Columns" },
  Columns37: { layout: "3/7", tile: "2 Columns 3/7" },
};
export const isColumns = (type: string) => type in COLUMN_TYPES;

export const columnsDefaults = (layout: ColumnsLayout): ColumnsProps => ({
  layout,
  widths: "",
  gap_mm: 3,
  valign: "top",
  lines: "none",
  col1: [],
  col2: [],
  col3: [],
  col4: [],
  col5: [],
  col6: [],
});

// "28, 72" → [28, 72]; null unless 1–6 positive numbers.
export function parseWidths(text: string): number[] | null {
  const parts = (text || "").split(/[,/]/).map((t) => Number(t.trim()));
  const total = parts.reduce((a, b) => a + b, 0);
  return parts.length <= MAX_COLUMNS && Number.isFinite(total) && parts.every((w) => w > 0) ? parts : null;
}

// The columns' widths in %, from the preset or the custom widths (an invalid custom value falls back to 2 equal).
export function columnPercents(p: Pick<ColumnsProps, "layout" | "widths">): number[] {
  const rel = p.layout === "custom" ? parseWidths(p.widths) ?? [1, 1] : COLUMN_PRESETS.find((x) => x.value === p.layout)?.widths ?? [1];
  const total = rel.reduce((a, b) => a + b, 0);
  return rel.map((w) => Math.round((w / total) * 10000) / 100);
}

// Fewer columns: the blocks of the columns that go away move to the end of the last column kept, so nothing is lost.
export function keepColumns<T extends Partial<Record<ColumnSlot, unknown>>>(p: T, count: number): Partial<Record<ColumnSlot, unknown[]>> {
  const lists = COLUMN_SLOTS.map((s) => (Array.isArray(p[s]) ? (p[s] as unknown[]) : []));
  const n = Math.max(1, Math.min(MAX_COLUMNS, count));
  const moved = lists.slice(n).flat();
  if (!moved.length) return {};
  const out: Partial<Record<ColumnSlot, unknown[]>> = {};
  out[COLUMN_SLOTS[n - 1]] = [...lists[n - 1], ...moved];
  COLUMN_SLOTS.slice(n).forEach((s) => (out[s] = []));
  return out;
}

// ---- Edits from the canvas and the panel. Each returns the props to change (one undo step), or null when it can't.

type Editable = Pick<ColumnsProps, "layout" | "widths" | "col_styles"> & Partial<Record<ColumnSlot, unknown>>;
type Patch = Partial<ColumnsProps> & Partial<Record<ColumnSlot, unknown[]>>;

const listsOf = (p: Editable) => COLUMN_SLOTS.map((s) => (Array.isArray(p[s]) ? (p[s] as unknown[]) : []));
const round = (w: number) => Math.round(w * 100) / 100;

// Widths are kept as custom shares, so the other columns keep their size when one is added or removed.
function withWidths(widths: number[], lists: unknown[][], styles: (ColumnStyle | null)[]): Patch {
  const out: Patch = { layout: "custom", widths: widths.map(round).join(", ") };
  COLUMN_SLOTS.forEach((s, i) => (out[s] = lists[i] ?? []));
  out.col_styles = styles.slice(0, widths.length).some(Boolean) ? styles.slice(0, widths.length) : undefined;
  return out;
}

// A new, empty column at position `at` (0 = first). It takes an equal share; the others shrink in proportion.
export function insertColumn(p: Editable, at: number): Patch | null {
  const widths = columnPercents(p);
  if (widths.length >= MAX_COLUMNS) return null;
  const i = Math.max(0, Math.min(at, widths.length));
  const share = 100 / (widths.length + 1);
  const scaled = widths.map((w) => (w * (100 - share)) / 100);
  const lists = listsOf(p).slice(0, widths.length);
  const styles = Array.from({ length: widths.length }, (_, k) => p.col_styles?.[k] ?? null);
  return withWidths([...scaled.slice(0, i), share, ...scaled.slice(i)], [...lists.slice(0, i), [], ...lists.slice(i)], [...styles.slice(0, i), null, ...styles.slice(i)]);
}

// Removes column `at`. Its blocks move to the column before it (or after it, for the first), so nothing is lost; its
// width goes to that same neighbour.
export function removeColumn(p: Editable, at: number): Patch | null {
  const widths = columnPercents(p);
  if (widths.length <= 1 || at < 0 || at >= widths.length) return null;
  const into = at === 0 ? 1 : at - 1;
  const lists = listsOf(p).slice(0, widths.length);
  const merged = into < at ? [...lists[into], ...lists[at]] : [...lists[at], ...lists[into]];
  const nextWidths = widths.map((w, k) => (k === into ? w + widths[at] : w));
  const styles = Array.from({ length: widths.length }, (_, k) => p.col_styles?.[k] ?? null);
  const keep = (k: number) => k !== at;
  return withWidths(
    nextWidths.filter((_, k) => keep(k)),
    lists.map((l, k) => (k === into ? merged : l)).filter((_, k) => keep(k)),
    styles.filter((_, k) => keep(k))
  );
}

// All columns the same width, as the matching preset when there is one.
export function equalWidths(p: Editable): Patch {
  const n = columnPercents(p).length;
  const preset = COLUMN_PRESETS.find((x) => x.widths.length === n && x.widths.every((w) => w === 1));
  return preset ? { layout: preset.value, widths: "" } : { layout: "custom", widths: Array(n).fill(1).join(", ") };
}

// One column's look; an empty look is dropped, so the column follows the row again.
export function setColumnStyle(p: Editable, at: number, patch: Partial<ColumnStyle>): Patch {
  const n = columnPercents(p).length;
  const styles = Array.from({ length: n }, (_, k) => p.col_styles?.[k] ?? null);
  const merged: ColumnStyle = { ...(styles[at] ?? {}), ...patch };
  (Object.keys(merged) as (keyof ColumnStyle)[]).forEach((k) => (merged[k] === undefined || merged[k] === "" ? delete merged[k] : undefined));
  styles[at] = Object.keys(merged).length ? merged : null;
  return { col_styles: styles.some(Boolean) ? styles : undefined };
}

// The props for a new row of columns below this one: the same widths, gap, lines and column looks, no blocks, so the
// two rows line up like rows of a table.
export function rowLike<T extends ColumnsProps>(p: T): ColumnsProps {
  const { col_styles, layout, widths, gap_mm, valign, lines, word_stack } = p;
  return {
    ...columnsDefaults(layout),
    widths,
    gap_mm,
    valign,
    lines,
    ...(word_stack ? { word_stack } : {}),
    ...(col_styles ? { col_styles: structuredClone(col_styles) } : {}),
  };
}
