import type { TableSlice } from "./render";
export type PagerRow = {
    h: number;
    item?: boolean;
    keep?: boolean;
    group?: boolean;
};
export type PagerTable = {
    head: number;
    rows: PagerRow[];
};
export type PagerMeasures = {
    height: (key: string) => number;
    parts: (id: string) => number;
    table: (key: string) => PagerTable | null;
};
export type PagerTableOptions = {
    annexed: boolean;
    annexWhenOverflowing: boolean;
    keepFirst?: boolean;
    maxItems?: number;
    maxFirstPage?: number;
    keepTogether?: boolean;
    repeatHeader?: boolean;
    repeating: boolean;
    keepRows?: number;
};
export type PagerBlock = {
    id: string;
    type: string;
    printOn: string;
    pages?: number[];
    table?: PagerTableOptions;
};
export type PagerInput = {
    usable: number;
    minLeft: number;
    contText: number;
    blocks: PagerBlock[];
    pagedBands?: boolean;
};
export type PagerItem = {
    index: number;
    slice?: TableSlice;
};
export type PagerPlan = {
    pages: {
        items: PagerItem[];
        designPage: number;
    }[];
    bodyEnd: number;
};
export declare const annexLetter: (i: number) => string;
export declare function planPages(input: PagerInput, m: PagerMeasures): PagerPlan;
