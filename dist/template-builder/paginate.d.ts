import { type ReactElement } from "react";
import { type RootProps } from "./config";
import { type RenderState, type TableSlice } from "./render";
import type { CmsComponentData } from "./types";
type Placed = {
    c: CmsComponentData;
    slice?: TableSlice;
};
type Page = {
    items: Placed[];
    designPage?: number;
};
type Plan = {
    pages: Page[];
    bodyEnd: number;
};
export type CmsPagePlan = {
    pages: {
        items: {
            id: string;
            slice?: TableSlice;
        }[];
        designPage?: number;
    }[];
    bodyEnd: number;
};
export declare const toPagePlan: (plan: Plan) => CmsPagePlan;
export declare function fromPagePlan(plan: CmsPagePlan, content: CmsComponentData[]): Plan;
export declare function PagedView({ content, root, onReady, onPlan, requestId, }: {
    content: CmsComponentData[];
    root: RootProps;
    onReady?: (el: HTMLDivElement) => void;
    requestId?: number;
    onPlan?: (plan: CmsPagePlan) => void;
}): ReactElement;
export declare function measureSettled(el: HTMLElement): boolean;
export declare function PlanPages({ content, root, plan }: {
    content: CmsComponentData[];
    root: RootProps;
    plan: Plan;
}): ReactElement;
export type { RenderState };
