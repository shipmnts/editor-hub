export type FieldSearchExit = "keep_brace" | "remove_brace";
export declare function exitOnQueryChange(prev: string, next: string): FieldSearchExit | null;
export declare function exitOnKey(key: string, query: string): FieldSearchExit | null;
export declare function typedBrace(prev: string, next: string, caret: number, inputType?: string): number | null;
