import type { CellStyle, GridColumn, GridRow, TableFormat, TableGrid, TableProps } from "./table";
export type GridRange = {
    r1: number;
    r2: number;
    c1: number;
    c2: number;
};
export type GridRowIndexes = {
    header_rows: number;
    repeat_from: number;
    repeat_to: number;
    sub_row?: number;
    group_total_row?: number;
};
type Cells = TableGrid["rows"];
export declare const parseClipboardTable: (text: string) => string[][];
export declare function shiftRowIndexes(ix: GridRowIndexes, at: number, delta: 1 | -1): GridRowIndexes;
export declare function insertRow(rows: Cells, columns: number, at: number): Cells;
export declare function deleteRow(rows: Cells, at: number): Cells;
export declare function spanCells(row: GridRow, columns: number): {
    c: number;
    span: number;
}[];
export declare function setSpan(row: GridRow, columns: number, c: number, n: number): GridRow;
export declare function insertColumn(rows: Cells, at: number): Cells;
export declare function deleteColumn(rows: Cells, at: number): Cells;
export declare function shiftWidths(widths: string | undefined, columns: number, at: number, delta: 1 | -1): string | undefined;
export declare function shiftColumns(cols: (GridColumn | null)[] | undefined, at: number, delta: 1 | -1): (GridColumn | null)[] | undefined;
export declare function styleRange<T extends object>(rows: {
    cells: string[];
    styles?: (T | null)[];
}[], range: GridRange, patch: (old: T | null) => T | null): {
    cells: string[];
    styles?: (T | null)[] | undefined;
}[];
export declare function cellPreview(text: string, label: (key: string) => string | undefined): string;
type BoxRow = GridRow & {
    split?: number[];
};
export declare function fixedLayout(rows: BoxRow[]): {
    widths: number[];
    spans: number[][];
};
export declare function boxesToColumns(rows: BoxRow[]): {
    columns: number;
    rows: Cells;
    widths: number[];
};
type LegacyMerge = {
    r: number;
    c: number;
    rs: number;
    cs: number;
};
type TableLike = {
    grid: TableGrid & {
        merges?: LegacyMerge[];
    };
    format: TableFormat;
    header_rows?: number;
    widths?: string;
    width?: string;
    width_value?: number;
};
export declare function normalizeTable<T extends TableLike>(p: T): T;
export declare function normalizeDesign<D>(design: D): D;
export type TableEdit = {
    kind: "addRow" | "removeRow" | "addCol" | "removeCol";
    at: number;
} | {
    kind: "bold" | "align";
    r: number;
    c: number;
} | {
    kind: "span";
    r: number;
    c: number;
    n: number;
} | {
    kind: "text";
    r: number;
    c: number;
    text: string;
} | {
    kind: "style";
    r: number;
    c: number;
    patch: Partial<CellStyle>;
} | {
    kind: "height";
    r: number;
    mm: number;
} | {
    kind: "repeat";
    r: number;
    list: string;
};
type EditableTable = GridRowIndexes & {
    grid: TableGrid;
    format?: string;
    widths?: string;
};
export declare function applyTableEdit(p: EditableTable, e: TableEdit): (Partial<GridRowIndexes> & {
    grid: TableGrid;
    repeat_list?: string;
    format?: string;
    widths?: string;
}) | null;
export declare function wideChunks(p: Pick<TableProps, "wide" | "format" | "grid">, visible: number[], printable?: number): number[][];
export declare function resizeWidths(widths: number[], index: number, delta: number, min?: number): number[];
export declare function toPercents(widths: number[]): number[];
export declare function applyMinWidths(rel: number[], minMm: (number | undefined)[], printableMm: number): number[];
export type ColumnExpansion = {
    grid: TableGrid;
    widths: string;
    src: number[];
    items: (Record<string, unknown> | undefined)[];
};
export declare function expandColumns(grid: TableGrid, widths: string, listItems: (key: string) => Record<string, unknown>[]): ColumnExpansion | null;
export {};
