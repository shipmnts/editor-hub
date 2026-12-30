import type { TableEdit } from "./grid";
import type { FormatOptions } from "./formats";
import { type CSSProperties, type ReactNode } from "react";
import type { CmsComponentData, CmsPagePart, CmsPreviewUser, CmsValues } from "./types";
import { type Condition, type NumberGrouping, type RenderMode, type RuleGroup, type Rules, type ValueFormat, type VariableIndex } from "./values";
export type TableSlice = {
    from: number;
    to: number;
    continued: boolean;
    continues: boolean;
    annex?: {
        letter: string;
        role: "note" | "in_place" | "annex";
        first?: boolean;
    };
    chunk?: number;
};
export type RenderState = {
    mode: RenderMode;
    values: CmsValues;
    index: VariableIndex;
    invalid: string[];
    user?: CmsPreviewUser;
    unrestricted?: boolean;
    parts: {
        headers: CmsPagePart[];
        footers: CmsPagePart[];
    };
    page?: {
        number: number;
        total: number;
        design?: number;
    };
    slices?: Record<string, TableSlice>;
    paginated?: boolean;
    content?: CmsComponentData[];
    guides?: boolean;
    letterHead?: string;
    printable_mm?: number;
    base_pt?: number;
    assets?: Record<string, string>;
    grouping?: NumberGrouping;
    required?: string[];
};
export type CanvasApi = {
    attach: (el: HTMLElement) => (() => void) | undefined;
    attachHandle: (el: HTMLElement) => (() => void) | undefined;
    select: (id: string) => void;
    editTable: (tableId: string, edit: TableEdit) => void;
    patchProps: (id: string, patch: Record<string, unknown>) => void;
    editProps: (id: string, edit: (props: Record<string, unknown>) => Record<string, unknown> | null) => void;
    insertIn: (ownerId: string, slot: string, index: number, type: string, props?: Record<string, unknown>) => string | undefined;
    insertAfter: (id: string, type: string, props?: Record<string, unknown>) => string | undefined;
};
export declare const CanvasContext: import("react").Context<CanvasApi | null>;
export declare const EMPTY_PARTS: {
    headers: CmsPagePart[];
    footers: CmsPagePart[];
};
export declare const RenderContext: import("react").Context<RenderState>;
export declare const useRenderState: () => RenderState;
export type Size = "S" | "M" | "L" | "XL";
export type Align = "left" | "center" | "right";
export type BlockStyle = {
    size?: Size;
    size_px?: number;
    bold?: boolean;
    align?: Align;
    color?: string;
    fill?: string;
    border?: "none" | "box" | "top" | "bottom";
    padding_mm?: number;
    space_after_mm?: number;
    keep_together?: boolean;
};
export declare const SIZE_EM: Record<Size, number>;
export declare function fontSizeCss(size?: Size, sizePx?: number): string | undefined;
export declare function styleCss(style?: BlockStyle): CSSProperties;
export declare const holds: (state: RenderState, permission?: string) => boolean;
export declare function canSee(state: RenderState, key: string | undefined): boolean;
export declare function formatVisible(state: RenderState, raw: unknown, key: string | undefined, format?: ValueFormat, values?: CmsValues, item?: CmsValues, options?: FormatOptions): string;
export declare const canSeeFormula: (state: RenderState, expr: string) => boolean;
export declare const groupHolds: (state: RenderState, group?: RuleGroup, item?: CmsValues) => boolean;
export declare const conditionHolds: (state: RenderState, cond: Condition) => boolean;
export declare function blockShows(state: RenderState, rules: Rules | undefined, usedKeys: string[]): {
    ruleOk: boolean;
    visible: boolean;
    otherwise: string | undefined;
};
export declare function Chip({ k }: {
    k: string;
}): import("react").JSX.Element;
export declare function listOf(index: VariableIndex): (key: string) => string | undefined;
export declare function FormulaChip({ expr }: {
    expr: string;
}): import("react").JSX.Element;
export declare function TokenText({ text, item, format, options, mask, values: scope, }: {
    text: string;
    item?: CmsValues;
    format?: ValueFormat;
    options?: FormatOptions;
    mask?: Rules["if_cant_see"];
    values?: CmsValues;
}): import("react").JSX.Element;
export declare function linesWithValues(state: RenderState, text: string, values?: CmsValues, item?: CmsValues): string;
export declare function Block({ rules, style, editing, usedKeys, children, className, as, }: {
    rules?: Rules;
    style?: BlockStyle;
    editing: boolean;
    usedKeys?: string[];
    children: ReactNode;
    className?: string;
    as?: "div" | "span";
}): import("react").JSX.Element | null;
