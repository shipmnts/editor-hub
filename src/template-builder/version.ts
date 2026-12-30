import type { CmsDesign } from "./types";

export const PUCK_VERSION = "0.23.0";

// Raise it when a design can hold something an older renderer would leave out or print wrongly (a new block, a new
// setting that changes the print). The builder and the print service install this package separately.
export const SCHEMA_VERSION = 1;

// Designs saved before schema_version existed are version 1.
const schemaOf = (design: Pick<CmsDesign, "schema_version"> | null | undefined) => Number(design?.schema_version) || 1;

// The version to save with a design: an older builder never marks a newer design as its own.
export const schemaToSave = (opened: Pick<CmsDesign, "schema_version"> | null | undefined) => Math.max(SCHEMA_VERSION, schemaOf(opened));

export function assertRenderable(design: CmsDesign): void {
  const schema = schemaOf(design);
  if (schema > SCHEMA_VERSION) throw new Error(`This template was made with a newer builder (design version ${schema}) than this renderer supports (${SCHEMA_VERSION}); update editor-hub where it prints`);
}
