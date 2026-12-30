import { type ComponentType } from "react";
import type { CmsButtonProps, CmsSelectProps, CmsUi } from "./types";
type UiState = {
    Button: ComponentType<CmsButtonProps>;
    Select: ComponentType<CmsSelectProps>;
    hostSelect: boolean;
};
export declare const uiState: (ui?: CmsUi) => UiState;
export declare const UiContext: import("react").Context<UiState>;
export declare const useUi: () => UiState;
export {};
