export declare const safeSrc: (s: unknown) => string;
export type CmsAsset = {
    id: string;
    url: string;
    name: string;
    bytes: number;
};
export declare const assetMap: (assets?: CmsAsset[] | null) => Record<string, string>;
export type CmsAssetSource = {
    list: () => Promise<CmsAsset[]>;
    upload: (file: File) => Promise<CmsAsset>;
};
export declare const IMAGE_TYPES: string[];
export declare const MAX_IMAGE_BYTES: number;
export declare function checkImageFile(file: {
    type: string;
    size: number;
}, maxBytes?: number): string | null;
export declare function assetsUsed(design: unknown): string[];
