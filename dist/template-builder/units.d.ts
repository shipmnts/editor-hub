export declare const PX_PER: {
    readonly mm: number;
    readonly pt: number;
};
export type StoredUnit = keyof typeof PX_PER;
export declare const toPx: (value: number, unit: StoredUnit) => number;
export declare function fromPx(px: number, unit: StoredUnit): number;
