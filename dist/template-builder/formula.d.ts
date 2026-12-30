import type { CmsValues } from "./types";
type Node = {
    k: "num";
    v: number;
} | {
    k: "str";
    v: string;
} | {
    k: "ref";
    path: string;
} | {
    k: "neg";
    a: Node;
} | {
    k: "bin";
    op: string;
    a: Node;
    b: Node;
} | {
    k: "call";
    fn: string;
    args: Node[];
};
export type FormulaScope = {
    values: CmsValues;
    item?: CmsValues;
    listOf: (key: string) => string | undefined;
    convert?: (amount: number, from: string, to: string) => number | null;
    grouping?: NumberGrouping;
};
export declare const FORMULA_FUNCTIONS: readonly ["sum", "sum_by", "count", "min", "max", "avg", "round", "if", "days_between", "words", "words_intl", "upper", "convert", "lookup"];
export declare function parseFormula(src: string): Node;
export type NumberGrouping = "indian" | "international";
export declare const groupingLocale: (grouping?: NumberGrouping) => "en-US" | "en-IN";
export declare const hasOwn: (o: object, k: string) => boolean;
export declare const listValue: (v: unknown) => CmsValues[];
export declare function evaluateFormula(src: string, scope: FormulaScope): {
    value: unknown;
    error?: string;
};
export declare function fieldLabels(src: string, labelOf: (key: string) => string | undefined): string;
export declare function formulaRefs(src: string): string[];
export declare function formulaFunctions(src: string): string[];
export declare function amountInWords(amount: number): string;
export declare function amountInWordsIntl(amount: number, currency?: string): string;
export {};
