import { type RootProps } from "./config";
export declare function printPages(win: Window, pages: HTMLElement, root: Partial<RootProps>): void;
export declare function downloadWord(pages: HTMLElement, root: Partial<RootProps>, fileName: string): Promise<void>;
