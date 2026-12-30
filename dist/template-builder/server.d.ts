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
export { SCHEMA_VERSION } from "./version";
export { applyPrintOptions, evaluateCondition, evaluateGroup, formatValue, variablesUsed } from "./values";
export declare const COMPONENT_TYPES: string[];
export declare function componentDefaults(type: string): Record<string, unknown>;
