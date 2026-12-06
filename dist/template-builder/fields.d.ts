import { type ReactNode } from "react";
import type { CmsLetterheadPreset, CmsPagePart, CmsPreviewUser, CmsPrintOption, CmsVariable, CmsVariableGroup } from "./types";
import { type FieldSearchExit } from "./fieldSearch";
import { type GridRowIndexes } from "./grid";
import type { CellStyle, TableGrid } from "./table";
import { type RuleGroup, type Rules, type ValueFormat, type VariableIndex } from "./values";
import { type FormatOptions } from "./formats";
import { type CmsAsset } from "./assets";
import { type Size } from "./render";
export type FieldsState = {
    groups: CmsVariableGroup[];
    system: CmsVariable[];
    index: VariableIndex;
    readOnly: boolean;
    users: CmsPreviewUser[];
    parts: {
        headers: CmsPagePart[];
        footers: CmsPagePart[];
    };
    letterheads: {
        company?: CmsLetterheadPreset;
        branch?: CmsLetterheadPreset;
    };
    hidden?: CmsVariableGroup[];
    naUsed?: string[];
    assets?: CmsAsset[];
    upload?: (file: File) => Promise<CmsAsset>;
    basePt?: number;
};
export declare const FieldsContext: import("react").Context<FieldsState>;
export declare const useFields: () => FieldsState;
type Filter = (v: CmsVariable) => boolean;
export declare function Row({ label, hint, children }: {
    label: string;
    hint?: string;
    children: ReactNode;
}): import("react").JSX.Element;
export declare function Seg<T extends string | number | boolean>({ value, options, onChange }: {
    value: T;
    options: {
        value: T;
        label: string;
    }[];
    onChange: (v: T) => void;
}): import("react").JSX.Element;
export declare function Toggle({ checked, onChange, label }: {
    checked: boolean;
    onChange: (v: boolean) => void;
    label: string;
}): import("react").JSX.Element;
export declare function TextInput({ value, onChange, placeholder }: {
    value: string;
    onChange: (v: string) => void;
    placeholder?: string;
}): import("react").JSX.Element;
export declare const parseList: (text: string) => string[];
export declare function ListInput({ value, onChange }: {
    value: string[];
    onChange: (v: string[]) => void;
}): import("react").JSX.Element;
export declare const PX_PER: {
    readonly mm: number;
    readonly pt: number;
};
export type StoredUnit = keyof typeof PX_PER;
export declare const toPx: (value: number, unit: StoredUnit) => number;
export declare const fromPx: (px: number, unit: StoredUnit) => number;
export declare function PxRange({ value, unit, min, max, label, onChange }: {
    value: number;
    unit: StoredUnit;
    min: number;
    max: number;
    label?: string;
    onChange: (v: number) => void;
}): import("react").JSX.Element;
export declare const TEXT_PX: {
    readonly min: 6;
    readonly max: 72;
};
export declare function TextSizeRange({ size, sizePx, onChange }: {
    size?: Size;
    sizePx?: number;
    onChange: (patch: {
        size?: Size;
        size_px?: number;
    }) => void;
}): import("react").JSX.Element;
export declare function NumberInput({ value, onChange, min, max, step }: {
    value: number;
    onChange: (v: number) => void;
    min?: number;
    max?: number;
    step?: number;
}): import("react").JSX.Element;
export declare function Select<T extends string | number>({ value, options, onChange }: {
    value: T;
    options: {
        value: T;
        label: string;
    }[];
    onChange: (v: T) => void;
}): import("react").JSX.Element;
export declare function VariableSelect({ value, onChange, filter, listKey, placeholder, allowNone, itemsOnly, }: {
    value: string;
    onChange: (key: string) => void;
    filter?: Filter;
    listKey?: string;
    placeholder?: string;
    allowNone?: boolean;
    itemsOnly?: boolean;
}): import("react").JSX.Element;
export declare function FieldPopover({ listKey, onPick, onExit, onDismiss, anchor, attach, }: {
    listKey?: string;
    onPick: (key: string) => void;
    onExit: (how: FieldSearchExit) => void;
    onDismiss: () => void;
    anchor?: HTMLElement | null;
    attach?: (el: HTMLElement) => (() => void) | undefined;
}): import("react").JSX.Element;
export declare function TextWithVariables({ value, onChange, multiline, listKey, rows, rich, }: {
    value: string;
    onChange: (v: string) => void;
    multiline?: boolean;
    listKey?: string;
    rows?: number;
    rich?: boolean;
}): import("react").JSX.Element;
export declare function RuleGroupEditor({ value, onChange, listKey, emptyText }: {
    value?: RuleGroup;
    onChange: (g: RuleGroup) => void;
    listKey?: string;
    emptyText?: string;
}): import("react").JSX.Element;
export declare function RulesEditor({ value, onChange, pinned }: {
    value?: Rules;
    onChange: (r: Rules) => void;
    pinned?: boolean;
}): import("react").JSX.Element;
export declare function TableGridEditor({ grid, tableId, onChange, headerRows, repeatList, repeatFrom, repeatTo, subList, subRow, groupTotalRow, }: {
    grid: TableGrid;
    tableId?: string;
    onChange: (g: TableGrid, rowIndexes?: GridRowIndexes) => void;
    headerRows: number;
    repeatList: string;
    repeatFrom: number;
    repeatTo: number;
    subList?: string;
    subRow?: number;
    groupTotalRow?: number;
}): import("react").JSX.Element;
export declare function AssetPicker({ value, onChange }: {
    value?: string;
    onChange: (id: string) => void;
}): import("react").JSX.Element;
export declare function FormatEditor({ format, options, onChange, amounts, }: {
    format: ValueFormat;
    options?: FormatOptions;
    onChange: (format: ValueFormat, options: FormatOptions | undefined) => void;
    amounts: boolean;
}): import("react").JSX.Element;
export declare const BORDER_PRESETS: {
    value: string;
    label: string;
    border?: CellStyle["border"];
}[];
export declare function PrintOptionsEditor({ options, onChange, usage, }: {
    options: CmsPrintOption[];
    onChange: (o: CmsPrintOption[]) => void;
    usage: (id: string) => number;
}): import("react").JSX.Element;
export {};
