export declare const COLUMN_SLOTS: readonly ["col1", "col2", "col3", "col4", "col5", "col6"];
export type ColumnSlot = (typeof COLUMN_SLOTS)[number];
export declare const MAX_COLUMNS: 6;
export type ColumnsLayout = "1" | "2" | "3" | "4" | "5" | "6" | "3/7" | "7/3" | "1/2" | "2/1" | "custom";
export type ColumnStyle = {
    fill?: string;
    padding_mm?: number;
    valign?: "top" | "middle" | "bottom";
    border?: "box";
};
export type ColumnsProps = {
    layout: ColumnsLayout;
    widths: string;
    gap_mm: number;
    valign: "top" | "middle" | "bottom";
    lines: "none" | "between" | "all";
    word_stack?: boolean;
    col_styles?: (ColumnStyle | null)[];
} & Partial<Record<ColumnSlot, unknown>>;
export declare const COLUMN_PRESETS: {
    value: ColumnsLayout;
    label: string;
    widths: number[];
}[];
export declare const COLUMN_TYPES: Record<string, {
    layout: ColumnsLayout;
    tile: string;
}>;
export declare const isColumns: (type: string) => boolean;
export declare const columnsDefaults: (layout: ColumnsLayout) => ColumnsProps;
export declare function parseWidths(text: string): number[] | null;
export declare function columnPercents(p: Pick<ColumnsProps, "layout" | "widths">): number[];
export declare function keepColumns<T extends Partial<Record<ColumnSlot, unknown>>>(p: T, count: number): Partial<Record<ColumnSlot, unknown[]>>;
type Editable = Pick<ColumnsProps, "layout" | "widths" | "col_styles"> & Partial<Record<ColumnSlot, unknown>>;
type Patch = Partial<ColumnsProps> & Partial<Record<ColumnSlot, unknown[]>>;
export declare function insertColumn(p: Editable, at: number): Patch | null;
export declare function removeColumn(p: Editable, at: number): Patch | null;
export declare function equalWidths(p: Editable): Patch;
export declare function setColumnStyle(p: Editable, at: number, patch: Partial<ColumnStyle>): Patch;
export declare function rowLike<T extends ColumnsProps>(p: T): ColumnsProps;
export {};
