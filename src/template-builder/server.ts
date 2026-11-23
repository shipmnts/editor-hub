// Server entry (Node, no DOM): renders a saved design with a record's values to HTML, for docgen-render to print
// with Chrome. It uses the same blocks as the builder, so the output matches the builder's preview.
//
// Pages: the builder's preview measures pages in the browser. Without a browser this returns one flowing document with
// @page size and margins; Chrome breaks the pages, the table header row repeats on each page, and Header / Footer
// print once (top and bottom). For exact pages (repeating bands, carried totals, annexure pages) pass `plan`: the page
// plan a browser measured for the same design and values (CmsTemplatePreview's onPlan). Each planned page is then
// printed as one sheet.
import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BAND_TYPES, Bands, builderConfig, PinnedLayer, PINNED_TYPES, pageSize, rootDefaults, StaticBlock, themeVars, type RootProps } from "./config";
import { normalizeDesign } from "./grid";
import { EMPTY_PARTS, RenderContext, type RenderState } from "./render";
import { fromPagePlan, PlanPages, type CmsPagePlan } from "./paginate";
import type { CmsAsset } from "./assets";
import type { CmsComponentData, CmsDesign, CmsPagePart, CmsPreviewUser, CmsValues, CmsVariableGroup } from "./types";
import { applyPrintOptions, buildIndex, optionDefaults, type Rules } from "./values";

export type RenderHtmlOptions = {
  variables?: CmsVariableGroup[];
  printOptions?: Record<string, unknown>;
  pageParts?: { headers: CmsPagePart[]; footers: CmsPagePart[] };
  user?: CmsPreviewUser;
  assets?: CmsAsset[];
  // The builder's CSS (dist/template-builder/style.css); read from next to this file when not given.
  css?: string;
  title?: string;
  // Only the document's body markup, without <html>, <head> or the CSS.
  fragment?: boolean;
  // The pages measured in a browser for this design and these values; without it the pages flow (see above).
  plan?: CmsPagePlan;
};

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

function defaultCss(): string {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const fs = require("fs") as typeof import("fs");
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const path = require("path") as typeof import("path");
    return fs.readFileSync(path.join(__dirname, "style.css"), "utf8");
  } catch {
    return "";
  }
}

// Designs saved with older table formats (merged cells) are converted first.
export function migrateDesign(design: CmsDesign): CmsDesign {
  return { ...design, content: normalizeDesign(design.content) };
}

export function renderHtml(design: CmsDesign, values: CmsValues, options: RenderHtmlOptions = {}): string {
  const { content: data } = migrateDesign(design);
  const root = { ...rootDefaults(), ...(data.root?.props as Partial<RootProps>) } as RootProps;
  const content = (data.content || []) as CmsComponentData[];
  const index = buildIndex(options.variables ?? [], [], root.print_options);
  const opts = { ...optionDefaults(root.print_options), ...options.printOptions };
  // Print options as option.<id>; a record picker prints only the items picked, as in the builder's preview.
  const withOptions = applyPrintOptions(values, root.print_options ?? [], opts);
  const { width, height } = pageSize(root);
  const state: RenderState = {
    mode: "values",
    values: withOptions,
    index,
    invalid: [],
    user: options.user,
    parts: options.pageParts ?? EMPTY_PARTS,
    assets: Object.fromEntries((options.assets ?? []).map((a) => [a.id, a.url])),
    content,
    page: { number: 1, total: 1 },
    printable_mm: width - root.margin_mm * 2,
    base_pt: root.base_pt,
  };
  const printOn = (c: CmsComponentData) => ((c.props.rules || {}) as Rules).print_on ?? "once";
  const flow = content.filter((c) => !BAND_TYPES.includes(c.type) && !PINNED_TYPES.includes(c.type));
  // "Every page" and "page 2 onwards" blocks print once here; "last page" blocks print at the end.
  const body = flow.filter((c) => printOn(c) !== "last" && printOn(c) !== "not_first");
  const last = flow.filter((c) => printOn(c) === "last");
  const page = createElement(
    "div",
    {
      className: "cms-page cms-page--server",
      style: { width: `${width - root.margin_mm * 2}mm`, position: "relative", fontSize: `${root.base_pt}pt`, fontFamily: root.font || undefined, ...themeVars(root) },
    },
    createElement(PinnedLayer, { content: content.filter((c) => PINNED_TYPES.includes(c.type)), page: 1, total: 1 }),
    createElement(Bands, { content, kind: "Header", page: 1, total: 1 }),
    createElement("div", { className: "cms-page__body" }, ...body.map((c) => createElement(StaticBlock, { key: c.props.id, component: c }))),
    ...last.map((c) => createElement(StaticBlock, { key: c.props.id, component: c })),
    createElement("div", { className: "cms-page__foot" }, createElement(Bands, { content, kind: "Footer", page: 1, total: 1 }))
  );
  const planned = options.plan?.pages?.length ? fromPagePlan(options.plan, content) : null;
  const tree = planned
    ? createElement("div", { className: "cms-pages cms-pages--server" }, createElement(PlanPages, { content, root, plan: planned }))
    : createElement(Fragment, null, page);
  // The page setup travels with the markup (a data attribute, not a script) for the Word script (docx-page.js).
  const setup = JSON.stringify({ paper: root.paper, orientation: root.orientation, margin_mm: root.margin_mm, font: root.font, base_pt: root.base_pt });
  const markup = renderToStaticMarkup(createElement("div", { className: "cms-doc", "data-cms-page": setup }, createElement(RenderContext.Provider, { value: state }, tree)));
  if (options.fragment) return markup;
  const css = options.css ?? defaultCss();
  const pageCss = planned
    ? `@page{size:${width}mm ${height}mm;margin:0}` +
      `html,body{margin:0;padding:0}.cms-pages--server{display:block;padding:0;gap:0;background:none}` +
      `.cms-pages--server>.cms-page{box-shadow:none;margin:0;break-after:page;overflow:hidden;box-sizing:border-box}` +
      `.cms-pages--server>.cms-page:last-child{break-after:auto}`
    : `@page{size:${width}mm ${height}mm;margin:${root.margin_mm}mm}` +
      `html,body{margin:0;padding:0}.cms-page--server{box-shadow:none;margin:0;padding:0;min-height:0}` +
      `thead{display:table-header-group}tr{break-inside:avoid}`;
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(options.title ?? "Document")}</title><style>${css}\n${pageCss}</style></head><body>${markup}</body></html>`;
}

export { PUCK_VERSION } from "./version";
export { variablesUsed } from "./values";
// The rule evaluator and value formatting the builder uses, for a service that decides visibility before rendering.
export { evaluateCondition, evaluateGroup, formatValue, applyPrintOptions } from "./values";
export { planPages } from "./pager";

// The component types and the props a new block of each type starts with (for tests and for building designs).
export const COMPONENT_TYPES = Object.keys(builderConfig.components);
export function componentDefaults(type: string): Record<string, unknown> {
  const c = (builderConfig.components as Record<string, { defaultProps?: Record<string, unknown> }>)[type];
  return JSON.parse(JSON.stringify(c?.defaultProps ?? {}));
}
export { evaluateFormula, amountInWords } from "./formula";
export { assetsUsed } from "./assets";
export type { CmsPagePlan } from "./paginate";
