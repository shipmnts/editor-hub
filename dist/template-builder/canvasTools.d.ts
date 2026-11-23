import { type ReactElement, type RefObject } from "react";
export declare function ColumnResizer({ box, edges, onCommit }: {
    box: RefObject<HTMLElement | null>;
    edges: () => number[] | null;
    onCommit: (widths: number[]) => void;
}): ReactElement | null;
export declare function edgesOf(box: HTMLElement | null, cells: Element[]): number[] | null;
type MenuState = {
    x: number;
    y: number;
    r: number;
    c: number;
    span: number;
    columns: number;
    rows: number;
};
export declare function CellMenu({ tableId, menu, doc, onClose }: {
    tableId: string;
    menu: MenuState;
    doc: Document;
    onClose: () => void;
}): ReactElement | null;
export type { MenuState };
export type MenuItem = {
    label: string;
    run: () => void;
    disabled?: boolean;
};
export declare function ActionMenu({ at, doc, items, onClose }: {
    at: {
        x: number;
        y: number;
    };
    doc: Document;
    items: MenuItem[];
    onClose: () => void;
}): ReactElement | null;
export declare function GridLabels({ box, table, cells, rows }: {
    box: RefObject<HTMLElement | null>;
    table: RefObject<HTMLTableElement | null>;
    cells?: string;
    rows?: boolean;
}): ReactElement | null;
