import { type CmsPagePlan } from "./paginate";
import { type CmsAsset } from "./assets";
import type { CmsDesign, CmsPagePart, CmsPreviewUser, CmsValues, CmsVariableGroup } from "./types";
export type RenderHtmlOptions = {
    variables?: CmsVariableGroup[];
    printOptions?: Record<string, unknown>;
    pageParts?: {
        headers: CmsPagePart[];
        footers: CmsPagePart[];
    };
    user?: CmsPreviewUser;
    assets?: CmsAsset[];
    css?: string;
    title?: string;
    fragment?: boolean;
    plan?: CmsPagePlan;
};
export declare function migrateDesign(design: CmsDesign): CmsDesign;
export declare function renderHtml(design: CmsDesign, values: CmsValues, options?: RenderHtmlOptions): string;
export { PUCK_VERSION, SCHEMA_VERSION } from "./version";
export { variablesUsed } from "./values";
export { evaluateCondition, evaluateGroup, formatValue, applyPrintOptions } from "./values";
export { planPages } from "./pager";
export declare const COMPONENT_TYPES: string[];
export declare function componentDefaults(type: string): Record<string, unknown>;
export { evaluateFormula, amountInWords } from "./formula";
export { assetsUsed } from "./assets";
export type { CmsPagePlan } from "./paginate";
