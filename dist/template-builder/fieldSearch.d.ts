import type { VariableIndex } from "./values";
export declare const insertKey: (key: string, index: VariableIndex) => string;
export type SearchSpot = {
    at: number;
    end: number;
    brace: boolean;
};
export declare function insertField(text: string, spot: SearchSpot, key: string): {
    text: string;
    caret: number;
};
export declare function leaveSearch(text: string, spot: SearchSpot, how: FieldSearchExit): {
    text: string;
    caret: number;
};
export type FieldSearchExit = "keep_brace" | "remove_brace";
export declare function exitOnQueryChange(prev: string, next: string): FieldSearchExit | null;
export declare function exitOnKey(key: string, query: string): FieldSearchExit | null;
export declare function typedBrace(prev: string, next: string, caret: number, inputType?: string): number | null;
