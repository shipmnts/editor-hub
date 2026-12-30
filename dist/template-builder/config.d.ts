import { type ReactNode } from "react";
import { PAPER_MM, pageSize, type Paper } from "./paper";
import type { Config } from "@puckeditor/core";
import { type MarginTextProps, type BadgesProps, type CheckboxProps, type DividerProps, type FieldProps, type ImageProps, type PageNoProps, type QrProps, type RouteProps, type SignatureProps, type StampProps, type TermsProps, type TextProps, type WatermarkProps } from "./blocks";
import { type BlockStyle } from "./render";
import { type TableProps } from "./table";
import { type ColumnsProps } from "./columns";
import type { CmsComponentData, CmsPrintOption } from "./types";
import { type NumberGrouping, type Rules } from "./values";
export type SpacerProps = {
    height_mm: number;
    collapse_if_next_hidden?: boolean;
    rules?: Rules;
    style?: BlockStyle;
};
export type PageBreakProps = {
    rules?: Rules;
    style?: BlockStyle;
};
export type LetterheadLine = "name" | "address" | "tax" | "phone";
export type LetterheadProps = {
    source: "company" | "branch" | "library";
    part_id: string;
    layout: "left" | "center" | "right";
    logo: "field" | "url" | "upload" | "none";
    logo_asset_id?: string;
    logo_key: string;
    logo_url: string;
    logo_mm: number;
    name: string;
    address: string;
    tax: string;
    phone: string;
    show: Record<LetterheadLine, boolean>;
    height_mm: number;
    divider: "none" | "thin" | "thick";
    rules?: Rules;
    style?: BlockStyle;
};
export type BandProps = {
    items: CmsComponentData[];
    divider: "none" | "thin" | "thick";
    rules?: Rules;
    style?: BlockStyle;
};
export type RootProps = {
    title?: string;
    paper: Paper;
    orientation: "portrait" | "landscape";
    margin_mm: number;
    base_pt: number;
    font: string;
    min_left_mm: number;
    print_options: CmsPrintOption[];
    required_keys?: string[];
    accent: string;
    box_border: "thin" | "normal" | "thick" | "none";
    height_mm?: number;
    number_grouping?: NumberGrouping;
};
export { PAPER_MM, pageSize };
export declare const COMPONENT_LABELS: Record<string, string>;
export declare const PINNED_TYPES: string[];
export declare const BAND_TYPES: string[];
export declare const letterheadDefaults: () => Omit<LetterheadProps, "rules" | "style">;
export declare const rootDefaults: () => RootProps;
export declare function resolveRoot(props: Partial<RootProps> | undefined): RootProps;
export declare function themeVars(root: Partial<RootProps>): Record<string, string>;
export declare function SpacerBlock({ id, height_mm, collapse_if_next_hidden, rules, style, editing: isEditing }: SpacerProps & {
    id?: string;
    editing: boolean;
}): import("react").JSX.Element;
export declare const builderConfig: Config<{
    components: {
        Header: BandProps;
        Footer: BandProps;
        Table: TableProps;
        Letterhead: LetterheadProps;
        Badges: BadgesProps;
        Text: TextProps;
        Field: FieldProps;
        Image: ImageProps;
        Signature: SignatureProps;
        Stamp: StampProps;
        Watermark: WatermarkProps;
        Terms: TermsProps;
        Checkbox: CheckboxProps;
        Qr: QrProps;
        Route: RouteProps;
        PageNo: PageNoProps;
        Divider: DividerProps;
        Spacer: SpacerProps;
        PageBreak: PageBreakProps;
        MarginText: MarginTextProps;
        Columns1: ColumnsBlockProps;
        Columns2: ColumnsBlockProps;
        Columns3: ColumnsBlockProps;
        Columns37: ColumnsBlockProps;
    };
    root: RootProps;
}>;
export declare function StaticBlock({ component }: {
    component: CmsComponentData;
}): import("react").JSX.Element | null;
export declare function PinnedLayer({ content, page, total }: {
    content: CmsComponentData[];
    page: number;
    total: number;
}): import("react").JSX.Element;
export declare function PartView({ id, kind }: {
    id: string;
    kind: "headers" | "footers";
}): import("react").JSX.Element | null;
export type ColumnsBlockProps = ColumnsProps & {
    style: BlockStyle;
    rules: Rules;
};
export declare function Bands({ content, kind, page, total, designPage }: {
    content: CmsComponentData[];
    kind: "Header" | "Footer";
    page: number;
    total: number;
    designPage?: number;
}): import("react").JSX.Element;
export declare function PageFrame({ root, children, sheets: asSheets }: {
    root: RootProps;
    children: ReactNode;
    sheets?: boolean;
}): import("react").JSX.Element;
