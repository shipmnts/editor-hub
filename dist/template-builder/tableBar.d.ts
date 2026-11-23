import { type ReactElement } from "react";
import type { TableEdit } from "./grid";
import type { TableProps } from "./table";
type Cell = {
    r: number;
    c: number;
};
type Props = {
    table: TableProps & {
        id: string;
    };
    cell: Cell | null;
    run: (e: TableEdit) => void;
};
export declare function TableBarExtras({ table, cell, run }: Props): ReactElement;
export {};
