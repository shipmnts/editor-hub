import { type NumberGrouping } from "./formula";
import { BASE_CURRENCY_KEY, RATES_KEY, type DateStyle, type FormatOptions } from "./formats";
import type { CmsComponentData, CmsDesignContent, CmsPrintOption, CmsValues, CmsVariable, CmsVariableGroup } from "./types";
export type VariableEntry = CmsVariable & {
    groupLabel: string;
    listKey?: string;
};
export type VariableIndex = Record<string, VariableEntry>;
export type RenderMode = "names" | "values";
export type ConditionOp = "is" | "is_not" | "in" | "is_empty" | "is_not_empty" | "greater_than" | "less_than" | "is_true" | "is_false";
export type Condition = {
    key: string;
    op: ConditionOp;
    value?: string;
};
export type RuleGroup = {
    match: "all" | "any";
    rules: Condition[];
};
export type PrintOn = "once" | "every" | "first" | "not_first" | "last";
export type Rules = {
    show_when?: RuleGroup;
    print_on?: PrintOn;
    pages?: number[];
    permission?: string;
    if_cant_see?: "hide" | "mask" | "blank";
    otherwise?: string;
};
export declare const CONDITION_OPS: {
    value: ConditionOp;
    label: string;
    needsValue: boolean;
}[];
export declare const PRINT_ON: {
    value: PrintOn;
    label: string;
}[];
export declare const OPTION_PREFIX = "option.";
export declare const TYPE_QUANTITY: string[];
export declare function buildIndex(groups: CmsVariableGroup[], system?: CmsVariable[], printOptions?: CmsPrintOption[]): VariableIndex;
export declare function optionVariables(options: CmsPrintOption[]): CmsVariable[];
export declare function optionDefaults(options: CmsPrintOption[]): Record<string, unknown>;
export declare function exampleValues(index: VariableIndex): CmsValues;
export declare const variableLabel: (index: VariableIndex, key: string) => string;
export declare const isEmpty: (v: unknown) => boolean;
export declare function lookup(values: CmsValues, key: string, item?: CmsValues): unknown;
export type ValueFormat = "auto" | DateStyle | "number" | "number_intl" | "number_plain" | "amount" | "amount_intl" | "amount_no_code" | "amount_intl_no_code" | "words" | "words_intl" | "upper" | "lower" | "title";
export declare const VALUE_FORMATS: {
    value: ValueFormat;
    label: string;
}[];
export declare const PRINTED_ON_KEY = "document.printed_on";
export { BASE_CURRENCY_KEY, RATES_KEY };
export declare const ratesOf: (values: CmsValues) => import("./formats").Rates;
export declare const converterFor: (values: CmsValues) => (amount: number, from: string, to: string) => number | null;
export declare function formatValue(raw: unknown, variable: VariableEntry | undefined, format?: ValueFormat, values?: CmsValues, item?: CmsValues, opts?: FormatOptions): string;
export type { NumberGrouping };
export declare function formatFormulaResult(value: unknown, grouping?: NumberGrouping): string;
export type TextPart = {
    kind: "text";
    text: string;
} | {
    kind: "token";
    key: string;
} | {
    kind: "formula";
    expr: string;
};
export declare function splitTokens(text: string): TextPart[];
type CanRead = (key: string) => boolean;
export declare function evaluateCondition(cond: Condition, values: CmsValues, item?: CmsValues, canRead?: CanRead): boolean;
export declare function evaluateGroup(group: RuleGroup | undefined, values: CmsValues, item?: CmsValues, canRead?: CanRead): boolean;
export declare const hasConditions: (group?: RuleGroup) => boolean;
export declare function describeGroup(group: RuleGroup, index: VariableIndex): string;
export declare const formulaKeys: (expr: string) => string[];
export declare function componentVariables(component: CmsComponentData): string[];
export declare function variablesUsed(content: CmsDesignContent): string[];
export declare function isNotApplicable(v: CmsVariable, facts?: Record<string, string[]>): boolean;
export declare function splitApplicable(groups: CmsVariableGroup[], facts?: Record<string, string[]>): {
    usable: {
        variables: CmsVariable[];
        id: string;
        label: string;
        hidden_count?: number | undefined;
    }[];
    hidden: CmsVariableGroup[];
    keys: string[];
};
export declare function withDependencies(keys: string[], index: VariableIndex): string[];
export declare function optionUsage(content: CmsDesignContent, optionId: string): string[];
export declare function applyPrintOptions(base: CmsValues, options: CmsPrintOption[], chosen: Record<string, unknown>): CmsValues;
