export type CellFocus = {
    tableId: string;
    r: number;
    c: number;
} | null;
export declare const cellFocus: {
    get: () => CellFocus;
    set(next: CellFocus): void;
    subscribe(listener: () => void): () => void;
};
export type ColumnFocus = {
    id: string;
    c: number;
} | null;
export declare const columnFocus: {
    get: () => ColumnFocus;
    set(next: ColumnFocus): void;
    subscribe(listener: () => void): () => void;
};
export type TextEditing = {
    id: string;
    start?: string;
    row?: string;
    open?: boolean;
} | null;
export declare const textEditing: {
    get: () => TextEditing;
    set(next: TextEditing): void;
    subscribe(listener: () => void): () => void;
};
export declare const canvasSheets: {
    get: () => number;
    set(next: number): void;
    subscribe(listener: () => void): () => void;
};
