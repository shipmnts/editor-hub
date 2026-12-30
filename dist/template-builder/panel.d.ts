import { type ReactNode } from "react";
import { type RootProps } from "./config";
import type { BlockStyle } from "./render";
import { type TableProps } from "./table";
import { type Rules } from "./values";
type Props = Record<string, any>;
type SetProps = (patch: Props) => void;
export declare const CONTENT: Record<string, (p: Props, set: SetProps) => ReactNode>;
export declare function StyleTab({ style, set, table }: {
    style?: BlockStyle;
    set: (s: BlockStyle) => void;
    table?: {
        p: TableProps;
        set: SetProps;
    };
}): import("react").JSX.Element;
export declare function RulesTab({ rules, set, type }: {
    rules?: Rules;
    set: (r: Rules) => void;
    type: string;
}): import("react").JSX.Element;
export declare function RootPanel({ root, set, guides, onGuides, }: {
    root: RootProps;
    set: (patch: Partial<RootProps>) => void;
    guides: boolean;
    onGuides: (on: boolean) => void;
}): import("react").JSX.Element;
export declare function PanelTabs({ tabs, value, onChange }: {
    tabs: {
        id: string;
        label: string;
    }[];
    value: string;
    onChange: (id: string) => void;
}): import("react").JSX.Element;
export {};
