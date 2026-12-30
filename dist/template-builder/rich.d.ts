export type Mark = "b" | "i" | "u";
export type RichAlign = "left" | "center" | "right" | "justify";
export type Inline = {
    text: string;
    marks: Mark[];
};
export type RichLine = {
    align?: RichAlign;
    inlines: Inline[];
};
export type RichBlock = ({
    kind: "p";
} & RichLine) | {
    kind: "ul" | "ol";
    start?: number;
    items: RichLine[];
};
export declare function parseInline(line: string): Inline[];
export declare function parseRich(text: string): RichBlock[];
export type Edit = {
    text: string;
    start: number;
    end: number;
};
export declare function toggleMark(text: string, start: number, end: number, mark: Mark): Edit;
export declare function setList(text: string, start: number, end: number, kind: "bullet" | "number"): Edit;
export declare function setAlign(text: string, start: number, end: number, align: RichAlign): Edit;
export declare function lineFormat(text: string, caret: number): {
    list?: "bullet" | "number";
    align: RichAlign;
};
export declare function richToPlain(text: string): string;
export declare function plainToRich(text: string): string;
