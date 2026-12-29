import type { CmsDesign } from "./types";
export declare const PUCK_VERSION = "0.23.0";
export declare const SCHEMA_VERSION = 1;
export declare const schemaToSave: (opened: Pick<CmsDesign, "schema_version"> | null | undefined) => number;
export declare function assertRenderable(design: CmsDesign): void;
