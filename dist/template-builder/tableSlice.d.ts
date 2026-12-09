export type SliceCell = {
    rowSpan: number;
    col?: number;
    colSpan?: number;
};
export type SliceRow<C extends SliceCell> = {
    cells: C[];
    merged?: {
        cell: C;
    }[];
    mergedLeft?: number;
};
export declare function sliceRows<C extends SliceCell, R extends SliceRow<C>>(body: R[], from: number, to: number): R[];
