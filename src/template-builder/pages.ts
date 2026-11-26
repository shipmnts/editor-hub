// Pages a user adds and deletes. A design is one column of blocks; its pages are the stretches between Page break
// blocks (page 1 is everything before the first break). Long content still runs onto more printed pages; those printed
// pages belong to the page they continue. Header, Footer, Letterhead and other blocks set to print on every page belong
// to all pages; "Apply to all pages" off limits one of them to the pages listed in rules.pages.
//
// Pure functions, no DOM and no React, so the toolbar, the pager and the tests share them.
import type { CmsComponentData } from "./types";
import type { Rules } from "./values";

export const PAGE_BREAK = "PageBreak";
const SHARED_TYPES = ["Header", "Footer", "Watermark", "Stamp", "MarginText"];

const rulesOf = (c: CmsComponentData) => (c.props.rules || {}) as Rules;

// A block that prints on every page (or on a set of pages) instead of in the flow of one page.
export const isShared = (c: CmsComponentData) =>
  SHARED_TYPES.includes(c.type) || ["every", "not_first", "last"].includes(rulesOf(c).print_on ?? "");

// How many pages the design has.
export const pageCount = (content: CmsComponentData[]) => content.filter((c) => c.type === PAGE_BREAK).length + 1;

// The page (1-based) of each root block, in order. A Page break belongs to the page it starts.
export function pageNumbers(content: CmsComponentData[]): number[] {
  let page = 1;
  return content.map((c) => {
    if (c.type === PAGE_BREAK) page += 1;
    return page;
  });
}

// Whether a block limited with "Apply to all pages" off prints on this page. No list = every page.
export const onDesignPage = (rules: Rules | undefined, page: number) => !rules?.pages || rules.pages.includes(page);

const isBlock = (node: unknown): node is CmsComponentData =>
  !!node && typeof node === "object" && "type" in node && "props" in node && typeof (node as CmsComponentData).props === "object";

// Every block, nested ones too (inside a Header, Footer or columns), in order.
function eachBlock(node: unknown, fn: (c: CmsComponentData) => void) {
  if (Array.isArray(node)) node.forEach((n) => eachBlock(n, fn));
  else if (node && typeof node === "object") {
    if (isBlock(node)) fn(node);
    Object.values(node).forEach((v) => typeof v === "object" && eachBlock(v, fn));
  }
}

// The page lists of all blocks that have one, nested ones (e.g. a letterhead inside the Header) included: id → pages.
export function pageLists(content: CmsComponentData[]): Record<string, number[]> {
  const out: Record<string, number[]> = {};
  eachBlock(content, (c) => {
    const list = rulesOf(c).pages;
    if (list) out[String(c.props.id)] = list;
  });
  return out;
}

// Whether any block, nested ones included, uses a page list, so the pages need measuring one by one.
export const usesPageLists = (content: CmsComponentData[]) => Object.keys(pageLists(content)).length > 0;

// A copy with every page list (nested ones too) dropping `page` and moving later pages up one.
function withoutPage(node: unknown, page: number): unknown {
  if (Array.isArray(node)) return node.map((n) => withoutPage(n, page));
  if (!node || typeof node !== "object") return node;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(node)) out[k] = withoutPage(v, page);
  if (isBlock(out)) {
    const list = rulesOf(out).pages;
    if (list) out.props = { ...out.props, rules: { ...rulesOf(out), pages: list.filter((p) => p !== page).map((p) => (p > page ? p - 1 : p)) } };
  }
  return out;
}

// Adds an empty page at the end: a Page break after the last block.
export function addPage(content: CmsComponentData[], id: string): CmsComponentData[] {
  return [...content, { type: PAGE_BREAK, props: { id, style: {}, rules: {} } } as unknown as CmsComponentData];
}

// Deletes page `page`: its own blocks and the Page break that starts it (for page 1, the first break). Shared blocks
// (header, footer, letterhead, every-page blocks) stay; their page lists drop the page and later pages move up one.
export function deletePage(content: CmsComponentData[], page: number): CmsComponentData[] {
  const total = pageCount(content);
  if (total < 2 || page < 1 || page > total) return content;
  const numbers = pageNumbers(content);
  // The break that goes away: the one starting this page, or for page 1 the one starting page 2.
  const breakIndex = content.findIndex((c, i) => c.type === PAGE_BREAK && numbers[i] === (page === 1 ? 2 : page));
  const kept = content.filter((c, i) => i !== breakIndex && (isShared(c) || c.type === PAGE_BREAK || numbers[i] !== page));
  return withoutPage(kept, page) as CmsComponentData[];
}

// Where the block with this id sits, for the breadcrumb: its page, or "all" for a header, footer or other shared block
// (and anything inside one). Blocks inside columns or bands count as their root block. null = not found.
export function pageOfBlock(content: CmsComponentData[], id: string | undefined): number | "all" | null {
  if (!id) return null;
  const has = (node: unknown): boolean => {
    if (!node || typeof node !== "object") return false;
    if (Array.isArray(node)) return node.some(has);
    const o = node as { props?: { id?: unknown } };
    if (o.props?.id === id) return true;
    return Object.values(node).some((v) => typeof v === "object" && has(v));
  };
  const numbers = pageNumbers(content);
  const i = content.findIndex(has);
  if (i < 0) return null;
  return isShared(content[i]) ? "all" : numbers[i];
}

// The label under a canvas sheet. When every sheet is its own page it is "Page 2 of 3"; when a page runs long, the
// sheets say which page (Add page) they belong to, as the toolbar, Delete page and the breadcrumb count pages.
export function sheetLabel(sheetPages: number[], i: number): string {
  const total = sheetPages.length;
  if (sheetPages.every((d, n) => d === n + 1)) return `Page ${i + 1} of ${total}`;
  const page = sheetPages[i] ?? i + 1;
  return `Page ${page}${i > 0 && sheetPages[i - 1] === page ? " (continued)" : ""} · sheet ${i + 1} of ${total}`;
}
