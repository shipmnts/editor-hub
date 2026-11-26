export declare const SHEET_GAP_MM = 8;
export type CanvasPagesInput = {
    page: HTMLElement;
    body: HTMLElement;
    sheetHeightMm: number;
    marginMm: number;
    minLeftMm?: number;
    types: Record<string, string>;
    keepTogether: Set<string>;
    bandPages?: Record<string, number[] | undefined>;
};
export type SheetBands = {
    headerMm: number;
    footerMm: number;
};
export type CanvasPages = {
    sheets: number;
    bands: SheetBands[];
    sheetPages: number[];
};
export declare function layoutCanvasPages(input: CanvasPagesInput): CanvasPages;
export declare function clearCanvasPages(doc: Document): void;
