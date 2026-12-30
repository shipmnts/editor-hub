import type { CmsPagePlan } from "./paginate";
import type { CmsAsset, CmsAssetSource } from "./assets";
import type { ComponentType, ReactNode } from "react";
export type CmsComponentData = {
    type: string;
    props: Record<string, unknown> & {
        id: string;
    };
};
export type CmsDesignContent = {
    root: {
        props?: Record<string, unknown>;
    };
    content: CmsComponentData[];
    zones?: Record<string, CmsComponentData[]>;
};
export type CmsDesign = {
    engine: "puck";
    engine_version: string;
    schema_version?: number;
    content: CmsDesignContent;
};
export type CmsVariableType = "text" | "multiline" | "html" | "number" | "amount" | "currency" | "percentage" | "date" | "datetime" | "boolean" | "image_url" | "list";
export type CmsVariable = {
    key: string;
    label: string;
    type: CmsVariableType;
    group?: string;
    aliases?: string[];
    example?: unknown;
    currency_key?: string;
    unit_key?: string;
    status?: "always" | "sometimes" | "not_applicable";
    fill_rate?: number;
    origin?: "record" | "print_form" | "calculated" | "external";
    permission?: string;
    applies_to?: Record<string, string[]>;
    fields?: CmsVariable[];
};
export type CmsVariableGroup = {
    id: string;
    label: string;
    variables: CmsVariable[];
    hidden_count?: number;
};
export type CmsSampleRecord = {
    id: string;
    label: string;
    sublabel?: string;
};
export type CmsValues = Record<string, unknown>;
export type CmsExample = {
    id: string;
    label: string;
    design: CmsDesign;
};
export type CmsPreviewUser = {
    id: string;
    name: string;
    permissions: string[];
};
export type CmsPagePart = {
    id: string;
    label: string;
    content: CmsComponentData[];
    height_mm: number;
};
export type CmsLetterheadPreset = {
    logo_key?: string;
    name: string;
    address: string;
    tax?: string;
    phone?: string;
    show?: Partial<Record<"name" | "address" | "tax" | "phone", boolean>>;
};
export type CmsPrintOptionType = "yes_no" | "text" | "select" | "record_picker" | "type_quantity" | "table_input" | "letter_head" | "landscape";
export type CmsPrintOption = {
    id: string;
    label: string;
    type: CmsPrintOptionType;
    default?: unknown;
    options?: string[];
    source?: string;
    columns?: string[];
    required?: boolean;
    multiline?: boolean;
    group?: string;
    help?: string;
};
export type CmsVariablesUsedMeta = {
    variablesUsed: string[];
    assetIds: string[];
};
export type CmsBuilderMode = "template" | "header" | "footer";
export type CmsButtonProps = {
    children?: ReactNode;
    onClick?: () => void;
    disabled?: boolean;
    kind?: "default" | "primary" | "link" | "text";
    size?: "small" | "middle";
    active?: boolean;
    danger?: boolean;
    title?: string;
    "aria-label"?: string;
    className?: string;
};
export type CmsSelectOption = {
    value: string;
    label: string;
};
export type CmsSelectOptionGroup = {
    label: string;
    options: CmsSelectOption[];
};
export type CmsSelectProps = {
    value: string;
    options: (CmsSelectOption | CmsSelectOptionGroup)[];
    onChange: (value: string) => void;
    disabled?: boolean;
    placeholder?: string;
    searchable?: boolean;
    width?: number | string;
    className?: string;
    "aria-label"?: string;
};
export type CmsUi = {
    Button?: ComponentType<CmsButtonProps>;
    Select?: ComponentType<CmsSelectProps>;
};
export type CmsTemplateBuilderProps = {
    value: CmsDesign;
    onChange: (next: CmsDesign, meta: CmsVariablesUsedMeta) => void;
    variables: CmsVariableGroup[];
    systemVariables?: CmsVariable[];
    sampleRecords?: (query: string) => Promise<CmsSampleRecord[]>;
    assets?: CmsAssetSource;
    recordValues?: (recordId: string, paths: string[], printOptions: Record<string, unknown>) => Promise<CmsValues>;
    previewUsers?: CmsPreviewUser[];
    pageParts?: {
        headers: CmsPagePart[];
        footers: CmsPagePart[];
    };
    letterheads?: {
        company?: CmsLetterheadPreset;
        branch?: CmsLetterheadPreset;
    };
    mode?: CmsBuilderMode;
    examples?: CmsExample[];
    onTestRender?: (format: "pdf" | "word") => void;
    readOnly?: boolean;
    invalidVariables?: string[];
    filterFacts?: Record<string, string[]>;
    currencies?: string[];
    height?: string;
    ui?: CmsUi;
};
export type CmsTemplatePreviewProps = {
    value: CmsDesign;
    assets?: CmsAsset[];
    values?: CmsValues;
    variables?: CmsVariableGroup[];
    printOptions?: Record<string, unknown>;
    pageParts?: {
        headers: CmsPagePart[];
        footers: CmsPagePart[];
    };
    user?: CmsPreviewUser;
    onPlan?: (plan: CmsPagePlan) => void;
};
