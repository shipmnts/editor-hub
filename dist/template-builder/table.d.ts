import { type CSSProperties, type ReactElement } from "react";
import type { CmsValues } from "./types";
import { type Align, type BlockStyle, type RenderState, type Size } from "./render";
import { type RuleGroup, type Rules, type ValueFormat } from "./values";
import type { FormatOptions } from "./formats";
import { type ColumnExpansion } from "./grid";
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
    border?: {
        top?: BorderSide;
        right?: BorderSide;
        bottom?: BorderSide;
        left?: BorderSide;
    };
    format?: ValueFormat;
    format_options?: FormatOptions;
};
export type GridRow = {
    cells: string[];
    styles?: (CellStyle | null)[];
    height_mm?: number;
    spans?: number[];
};
export type GridColumn = {
    width_mm?: number;
    min_width_mm?: number;
    hide_if_empty?: boolean;
    show_when?: RuleGroup;
    repeat_list?: string;
};
export type TableGrid = {
    columns: number;
    rows: GridRow[];
    cols?: (GridColumn | null)[];
};
export type TableWidth = "full" | "auto" | "percent" | "mm";
export type TableFormat = "fixed" | "rows" | "grouped" | "subtable" | "block" | "transposed";
export declare const TABLE_FORMATS: {
    value: TableFormat;
    label: string;
    hint: string;
}[];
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
    carry_end_label?: string;
    carry_top_label?: string;
    group_heading?: string;
    group_total_row?: number;
    hide_empty_rows?: boolean;
    hide_empty_parents?: boolean;
    parent_beside?: boolean;
    max_first_page?: number;
    carry_field?: string;
    close_up_empty?: boolean;
    fit_columns?: boolean;
    keep_rows?: number;
    annexure?: TableAnnexure;
    wide?: TableWide;
    width?: TableWidth;
    width_value?: number;
    align?: "left" | "center" | "right";
    style?: BlockStyle;
    rules?: Rules;
    _col?: ColumnExpansion;
};
type Cell = {
    text: string;
    colSpan: number;
    rowSpan: number;
    item?: CmsValues;
    th: boolean;
    empty?: boolean;
    col?: number;
    edit?: number;
    style?: CellStyle | null;
    scope?: CmsValues;
};
type Row = {
    key: string;
    src?: number;
    cells: Cell[];
    kind: "header" | "body" | "group" | "none";
    repeat?: string;
    zebra?: boolean;
    height_mm?: number;
    total?: boolean;
    keepNext?: boolean;
    itemStart?: boolean;
    carry?: number;
    merged?: {
        cell: Cell;
    }[];
    mergedLeft?: number;
};
export declare function cellCss(style?: CellStyle | null): CSSProperties;
export declare const isRepeating: (p: TableProps) => boolean;
export declare const ROW_NO = "row.no";
export type TableAnnexure = {
    when: "off" | "more_than" | "overflows";
    max_items: number;
    note: string;
    heading: string;
    keep_first?: boolean;
};
export type TableWide = {
    when_too_wide: "off" | "shrink" | "split";
    min_text_pt: number;
    repeat_columns?: number;
    part_label?: string;
    max_columns?: number;
};
export declare const annexureDefaults: () => TableAnnexure;
export declare const fillAnnex: (text: string, letter: string) => string;
export declare const annexWhenOverflowing: (p: TableProps, state: Pick<RenderState, "mode">) => boolean;
export declare function annexed(p: TableProps, state: RenderState): boolean;
export declare function shrinkPlan(p: TableProps, visible: number[], printable?: number, basePt?: number): {
    scale: number;
    widths: string[];
} | null;
export declare function withDataColumns<T extends TableProps>(p: T, state: Pick<RenderState, "mode" | "values">): T;
export declare const CARRY_LABELS: {
    end: string;
    top: string;
};
export declare function tableChunks(raw: TableProps, state: RenderState): number[][];
export declare function groupTotalRow(p: TableProps, headerCount: number, from: number, to: number): number | null;
export declare function tableRows(p: TableProps, state: RenderState, extraHidden?: Set<number>): {
    header: Row[];
    body: Row[];
    hidden: Set<number>;
};
export declare function CellTyping({ text, initial, multiline, listKey, onDone }: {
    text: string;
    initial?: string;
    multiline?: boolean;
    listKey?: string;
    onDone: (text: string | null) => void;
}): import("react").JSX.Element;
export declare function TableBlock(props: TableProps & {
    id: string;
    editing: boolean;
    usedKeys: string[];
}): ReactElement;
export declare function tableCss(p: Pick<TableProps, "width" | "width_value" | "align">): CSSProperties | undefined;
export declare const tableDefaults: () => TableProps;
export {};
