export type SliceCell = {
    rowSpan: number;
};
export type SliceRow<C extends SliceCell> = {
    cells: C[];
    merged?: {
        at: number;
        cell: C;
    }[];
    mergedLeft?: number;
};
export declare function sliceRows<C extends SliceCell, R extends SliceRow<C>>(body: R[], from: number, to: number): R[];
