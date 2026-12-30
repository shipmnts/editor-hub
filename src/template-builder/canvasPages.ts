// Page view for the editing canvas: the canvas is one long editable column (Puck has a single drop zone), so instead of
// splitting it, this lays it out as A4 (or A3, Letter, Legal) sheets. It measures the canvas's own blocks, decides where
// each page ends with the same rules as the preview (header and footer space on every page, Page break, long tables
// split between rows, "keep on one page"), then pushes the first block or table row of each page down to the top of
// its sheet. Sheets and the gaps between them are drawn by the page element's background.
//
// The canvas also shows editing labels ("Only when …", "↻ For each …", markers for stamps), so it can run a little
// longer than the printout; the Preview, which measures without them, has the exact pages.
//
// Everything runs in the browser after the canvas has rendered; importing this module touches no DOM.
import { onDesignPage } from "./pages";
import { cssString } from "./selectors";

export const SHEET_GAP_MM = 8;
const PX_PER_MM = 96 / 25.4;
const STYLE_ID = "cms-canvas-pages";
// Puck marks its canvas entry element while a block or palette item is being dragged.
const DRAGGING = "[data-puck-dragging]";

export type CanvasPagesInput = {
  page: HTMLElement; // .cms-page on the canvas
  body: HTMLElement; // .cms-page__body
  sheetHeightMm: number;
  marginMm: number;
  minLeftMm?: number;
  // Component types by id, and which ones keep together, for the blocks of the root zone.
  types: Record<string, string>;
  keepTogether: Set<string>;
  // Block ids → the pages they are limited to ("Apply to all pages" off), for the Header and Footer and the blocks
  // inside them (pages.ts pageLists); absent = every page.
  bandPages?: Record<string, number[] | undefined>;
};

type Boundary = { page: number; selector: string; kind: "block" | "row" };


function styleFor(doc: Document): HTMLStyleElement {
  let el = doc.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!el) {
    el = doc.createElement("style");
    el.id = STYLE_ID;
    doc.head.appendChild(el);
  }
  return el;
}

// The blocks of the page in order: Puck's wrappers in the root drop zone (not the ones inside bands or columns).
function rootBlocks(body: HTMLElement): HTMLElement[] {
  const all = Array.from(body.querySelectorAll<HTMLElement>("[data-puck-component]"));
  return all.filter((el) => !el.parentElement?.closest("[data-puck-component]"));
}

// Space kept for the header and footer on each sheet; 0 where the band's own block is drawn on that sheet.
export type SheetBands = { headerMm: number; footerMm: number };
// sheetPages: the user's page (Add page) each sheet belongs to; a page that runs long fills several sheets.
export type CanvasPages = { sheets: number; bands: SheetBands[]; sheetPages: number[] };

// Lays the canvas out as sheets and writes the spacing as CSS in the canvas document. Returns the number of sheets and
// the space kept for the header and footer on each sheet (drawn as labelled boxes by the page).
export function layoutCanvasPages(input: CanvasPagesInput): CanvasPages {
  const { page, body, sheetHeightMm, marginMm, types, keepTogether } = input;
  const doc = page.ownerDocument;
  const style = styleFor(doc);
  const previous = style.textContent || "";
  // Measure the natural layout first.
  style.textContent = "";
  const sheet = sheetHeightMm * PX_PER_MM;
  const gap = SHEET_GAP_MM * PX_PER_MM;
  const margin = marginMm * PX_PER_MM;
  const usable = sheet - margin * 2;
  const minLeft = (input.minLeftMm || 0) * PX_PER_MM;
  const blocks = rootBlocks(body);
  const pageTop = page.getBoundingClientRect().top;
  const top = (el: Element) => el.getBoundingClientRect().top - pageTop;
  const bodyBottom = body.getBoundingClientRect().bottom - pageTop;
  const isBand = (el: HTMLElement) => ["Header", "Footer"].includes(types[el.dataset.puckComponent || ""]);
  // Each block's height includes the gap after it (up to the next block).
  const heights = blocks.map((el, i) => (i + 1 < blocks.length ? top(blocks[i + 1]) : bodyBottom) - top(el));
  // Band height on one of the user's pages: only the headers / footers that print on it, less the blocks inside them
  // that do not (e.g. a letterhead limited to page 1).
  const onPageOf = (id: string | undefined, design: number) => onDesignPage({ pages: input.bandPages?.[id || ""] }, design);
  const bandH = (kind: string, design: number) =>
    blocks.reduce((s, el, i) => {
      const id = el.dataset.puckComponent || "";
      if (types[id] !== kind || !onPageOf(id, design)) return s;
      const hidden = Array.from(el.querySelectorAll<HTMLElement>("[data-puck-component]")).filter((item) => !onPageOf(item.dataset.puckComponent, design));
      const outer = hidden.filter((item) => !hidden.some((o) => o !== item && o.contains(item)));
      return s + Math.max(0, heights[i] - outer.reduce((t, item) => t + item.getBoundingClientRect().height, 0));
    }, 0);

  const boundaries: Boundary[] = [];
  let pageNo = 0;
  let design = 1;
  // The design page (Add page) each sheet belongs to; a long page runs onto more sheets of the same one.
  const sheetDesign = [1];
  // Page 1's header is part of the flow; later pages keep its space free at the top (the header prints there).
  const capacity = () => usable - bandH("Footer", design) - (pageNo ? bandH("Header", design) : 0);
  let left = capacity();
  // The room the sheet started with, so a header above the first block does not count as a block placed on it.
  let room = left;
  // The first block after a Page break starts its sheet even though the break's marker sits above it, so a block
  // taller than a page stays on its own page's sheet instead of leaving that sheet empty.
  let afterBreak = false;
  let opensSheet = false;
  const fresh = () => opensSheet || left >= room - 1;
  const newPage = (selector: string, kind: Boundary["kind"]) => {
    pageNo += 1;
    sheetDesign[pageNo] = design;
    boundaries.push({ page: pageNo, selector, kind });
    left = capacity();
    room = left;
    opensSheet = false;
  };
  // Sheets where a Footer block sits in the flow: the block itself shows there, so no "Footer prints here" box.
  const footerSheets = new Set<number>();
  blocks.forEach((el, i) => {
    const id = el.dataset.puckComponent || "";
    const type = types[id];
    if (isBand(el)) {
      if (type === "Footer") footerSheets.add(pageNo);
      // Page 1's header sits in the flow, so it takes its room on the first sheet (capacity() leaves it out there).
      if (type === "Header" && pageNo === 0) {
        left -= heights[i];
        room -= heights[i];
      }
      return;
    }
    const h = heights[i];
    const sel = `[data-puck-component="${cssString(id)}"]`;
    if (type === "PageBreak") {
      // The break opens the next sheet and stays at its top, so the page it starts (Add page) is there to drop
      // blocks onto even while it is empty; everything after it follows on that sheet.
      design += 1;
      newPage(sel, "block");
      left -= h;
      afterBreak = true;
      return;
    }
    opensSheet = afterBreak;
    afterBreak = false;
    if (!fresh() && minLeft && left < minLeft) newPage(sel, "block");
    if (h <= left) {
      left -= h;
      return;
    }
    const rows = type === "Table" && !keepTogether.has(id) ? Array.from(el.querySelectorAll<HTMLElement>("tbody > tr[data-row]")) : [];
    if (!rows.length) {
      // A block that does not fit moves whole to the next sheet (unless it already starts one).
      if (!fresh()) newPage(sel, "block");
      left -= h;
      return;
    }
    // A long table splits between rows: the rows that fit stay, the next row starts the next sheet.
    const end = top(el) + h;
    const rowH = rows.map((row, r) => (r + 1 < rows.length ? top(rows[r + 1]) : end) - top(row));
    const before = top(rows[0]) - top(el);
    if (before + rowH[0] > left && !fresh()) newPage(sel, "block");
    left -= before;
    // As in the preview, a group heading (or a row kept with the next) never ends a sheet: it moves down too.
    const keep = (row: HTMLElement) => row.classList.contains("cms-table__group") || row.dataset.keep === "1";
    rows.forEach((_, r) => {
      if (rowH[r] > left && r > 0) {
        let b = r;
        while (b - 1 > 0 && keep(rows[b - 1])) b--;
        newPage(`${sel} tr[data-row="${rows[b].dataset.row}"]`, "row");
        for (let k = b; k < r; k++) left -= rowH[k];
      }
      left -= rowH[r];
    });
  });

  // Push each page's first block or row to the top of its sheet, one at a time (each push moves what follows).
  let css = "";
  // While something is dragged, the pushed space is padding instead of margin: the rest of a sheet then belongs to its
  // last block and the top of the next sheet to its first one. Puck only places a drop next to a block the dragged
  // item overlaps; over a bare margin it falls back to the end of the zone, i.e. the last page.
  let dragCss = "";
  const reserve = (n: number) => (n > 0 ? bandH("Header", sheetDesign[n] ?? design) : 0);
  for (const b of boundaries) {
    style.textContent = css;
    const el = doc.querySelector(b.selector) as HTMLElement | null;
    if (!el) continue;
    const want = b.page * (sheet + gap) + margin + reserve(b.page);
    const space = Math.max(0, Math.round(want - top(el)));
    if (b.kind === "row") {
      css += `${b.selector}>td,${b.selector}>th{border-top:${space}px solid transparent !important}\n`;
      continue;
    }
    css += `${b.selector}{margin-top:${space}px !important}\n`;
    let prev = el.previousElementSibling as HTMLElement | null;
    while (prev && !prev.dataset.puckComponent) prev = prev.previousElementSibling as HTMLElement | null;
    const sheetEnd = (b.page - 1) * (sheet + gap) + sheet;
    // The empty rest of a sheet below a Page break's marker belongs to the page that break starts, so it goes to the
    // next block (a drop in its upper part lands before it, i.e. on that page) rather than to the break, where a drop
    // in the upper half would land before the break, on the previous page.
    const prevIsBreak = !!prev && types[prev.dataset.puckComponent || ""] === "PageBreak";
    const tail = prev && !prevIsBreak ? Math.max(0, Math.min(space, Math.round(sheetEnd - (prev.getBoundingClientRect().bottom - pageTop)))) : 0;
    if (prev && tail) dragCss += `${DRAGGING} [data-puck-component="${cssString(prev.dataset.puckComponent || "")}"]{padding-bottom:${tail}px !important}\n`;
    dragCss += `${DRAGGING} ${b.selector}{margin-top:0 !important;padding-top:${space - tail}px !important}\n`;
  }
  css += dragCss;
  const sheets = pageNo + 1;
  const total = sheets * sheet + (sheets - 1) * gap;
  css += `.cms-page--sheets{min-height:${total}px !important}\n`;
  // Puck's root drop zone ends after the last block; stretch it to the bottom of the last sheet so a drop anywhere on
  // an empty page (or below the last block) lands at the end instead of missing the zone.
  const zone = body.firstElementChild as HTMLElement | null;
  if (zone?.dataset.puckDropzone) css += `.cms-page__body>[data-puck-dropzone]{min-height:${Math.max(0, Math.round(total - margin - top(zone)))}px !important}\n`;
  // Leave the CSS as it was when nothing moved, so watching the size cannot loop.
  style.textContent = css === previous ? previous : css;
  const bands = Array.from({ length: sheets }, (_, n) => ({
    headerMm: bandH("Header", sheetDesign[n] ?? design) / PX_PER_MM,
    footerMm: footerSheets.has(n) ? 0 : bandH("Footer", sheetDesign[n] ?? design) / PX_PER_MM,
  }));
  return { sheets, bands, sheetPages: Array.from({ length: sheets }, (_, n) => sheetDesign[n] ?? design) };
}
