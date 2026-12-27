/// <reference types="react" />
import type { FormatOptions } from "./formats";
import { type Align, type BlockStyle, type RenderState } from "./render";
import type { CmsValues } from "./types";
import { type Condition, type RuleGroup, type Rules, type ValueFormat } from "./values";
type Common = {
    style?: BlockStyle;
    rules?: Rules;
};
type Editing = {
    editing: boolean;
    usedKeys: string[];
};
export declare function resolveText(text: string, state: RenderState, item?: CmsValues): string;
export type TextProps = Common & {
    text: string;
    hide_empty_lines: boolean;
    rich?: boolean;
};
export declare function TextBlock(p: TextProps & Editing): import("react").JSX.Element;
export type FieldValue = {
    key: string;
    prefix?: string;
    suffix?: string;
};
export type LabelRule = {
    when: Condition;
    label: string;
};
export type FieldProps = Common & {
    box_no: string;
    label: string;
    label_position: "top" | "left" | "none";
    label_rules: LabelRule[];
    values: FieldValue[];
    format_options?: FormatOptions;
    join: "comma" | "space" | "newline" | "slash";
    format: ValueFormat;
    if_empty: "hide" | "hide_value" | "dash";
};
export declare function FieldBlock(p: FieldProps & Editing): import("react").JSX.Element | null;
export type ImageProps = Common & {
    source: "upload" | "url" | "field";
    url: string;
    image_key: string;
    asset_id?: string;
    width_mm: number;
    height_mm?: number;
    fit?: "contain" | "cover" | "fill";
    border?: boolean;
    if_missing?: "nothing" | "text";
    missing_text?: string;
};
export declare function ImageBlock(p: ImageProps & Editing): import("react").JSX.Element;
export type SignatureProps = Common & {
    label: string;
    above: string;
    below: string;
    space_mm: number;
    image_key: string;
};
export declare function SignatureBlock(p: SignatureProps & Editing): import("react").JSX.Element;
export type DividerProps = Common & {
    line: "solid" | "dashed" | "dotted" | "double";
    thickness_pt: number;
    length_pct?: number;
    space_above_mm?: number;
};
export declare function DividerBlock(p: DividerProps & Editing): import("react").JSX.Element;
export type CheckboxProps = Common & {
    label: string;
    ticked_when: RuleGroup;
    layout: "box_first" | "label_first";
};
export declare function CheckboxBlock(p: CheckboxProps & Editing): import("react").JSX.Element;
export type TermsProps = Common & {
    heading: string;
    source: "text" | "field" | "clauses";
    text?: string;
    clause_ids?: string[];
    text_key: string;
    numbered: boolean;
    columns?: 1 | 2;
};
export declare function TermsBlock(p: TermsProps & Editing): import("react").JSX.Element;
export type PageNoProps = Common & {
    text: string;
    date_format: ValueFormat;
    start_at?: number;
};
export declare function PageNoBlock(p: PageNoProps & Editing): import("react").JSX.Element;
export type QrProps = Common & {
    kind: "qr" | "barcode";
    content: string;
    size_mm: number;
    caption: string;
};
export declare function QrBlock(p: QrProps & Editing): import("react").JSX.Element;
export type RouteProps = Common & {
    stops_list: string;
    stop_text: string;
    date_text: string;
    wrap_after: number;
};
export declare function RouteBlock(p: RouteProps & Editing): import("react").JSX.Element;
export type StampProps = Common & {
    source: "text" | "image" | "upload";
    text: string;
    url: string;
    opacity_pct?: number;
    asset_id?: string;
    size_mm: number;
    right_mm: number;
    bottom_mm: number;
    rotate: number;
    color: string;
};
export declare function StampVisual(p: StampProps): import("react").JSX.Element;
export type WatermarkProps = Common & {
    text: string;
    opacity: number;
    size_pt: number;
    rotate: number;
};
export declare function WatermarkVisual(p: WatermarkProps): import("react").JSX.Element;
export declare function PinnedMarker({ label, rules, editing, usedKeys }: {
    label: string;
    rules?: Rules;
    editing: boolean;
    usedKeys: string[];
}): import("react").JSX.Element | null;
export declare const align: (a?: Align) => BlockStyle;
export type BadgeItem = {
    label: string;
    when?: Condition;
};
export type BadgesProps = Common & {
    items: BadgeItem[];
    look: "pill" | "box";
};
export declare function BadgesBlock(p: BadgesProps & Editing): import("react").JSX.Element | null;
export type MarginTextProps = Common & {
    text: string;
    side: "left" | "right";
    direction: "up" | "down";
    position: "top" | "middle" | "bottom";
    offset_mm: number;
    inset_mm: number;
    size_pt: number;
    bold: boolean;
    color: string;
};
export declare const pageTokens: (text: string, page: number, total: number) => string;
export declare function MarginTextVisual(p: MarginTextProps): import("react").JSX.Element;
export {};
