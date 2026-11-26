import { type ReactElement } from "react";
import type { Rules } from "./values";
export declare const PageCountContext: import("react").Context<number>;
export declare function PagesPicker({ rules, set }: {
    rules?: Rules;
    set: (rules: Rules) => void;
}): ReactElement;
