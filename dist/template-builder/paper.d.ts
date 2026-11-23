export type Paper = "A4" | "A3" | "Letter" | "Legal";
export declare const PAPER_MM: Record<Paper, [number, number]>;
export type PageSetup = {
    paper?: Paper;
    orientation?: "portrait" | "landscape";
    margin_mm?: number;
    font?: string;
    base_pt?: number;
};
export declare function pageSize(root: PageSetup): {
    width: number;
    height: number;
};
