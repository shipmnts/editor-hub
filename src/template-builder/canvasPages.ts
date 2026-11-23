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

export const SHEET_GAP_MM = 8;
const PX_PER_MM = 96 / 25.4;
const STYLE_ID = "cms-canvas-pages";

export type CanvasPagesInput = {
  page: HTMLElement; // .cms-page on the canvas
  body: HTMLElement; // .cms-page__body
  sheetHeightMm: number;
  marginMm: number;
  minLeftMm?: number;
  // Component types by id, and which ones keep together, for the blocks of the root zone.
  types: Record<string, string>;
  keepTogether: Set<string>;
};

type Boundary = { page: number; selector: string; kind: "block" | "row" };

const cssId = (id: string) => id.replace(/["\\]/g, "\\$&");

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

export type CanvasPages = { sheets: number; headerMm: number; footerMm: number };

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
  const headerH = blocks.reduce((s, el, i) => s + (types[el.dataset.puckComponent || ""] === "Header" ? heights[i] : 0), 0);
  const footerH = blocks.reduce((s, el, i) => s + (types[el.dataset.puckComponent || ""] === "Footer" ? heights[i] : 0), 0);

  const boundaries: Boundary[] = [];
  let pageNo = 0;
  // Page 1's header is part of the flow; later pages keep its space free at the top (the header prints there).
  const capacity = () => usable - footerH - (pageNo ? headerH : 0);
  let left = capacity();
  const fresh = () => left >= capacity() - 1;
  const newPage = (selector: string, kind: Boundary["kind"]) => {
    pageNo += 1;
    boundaries.push({ page: pageNo, selector, kind });
    left = capacity();
  };
  let breakPending = false;
  blocks.forEach((el, i) => {
    if (isBand(el)) return;
    const id = el.dataset.puckComponent || "";
    const type = types[id];
    if (type === "PageBreak") {
      // Everything after the break starts on the next sheet.
      breakPending = true;
      return;
    }
    const h = heights[i];
    const sel = `[data-puck-component="${cssId(id)}"]`;
    if (breakPending) {
      breakPending = false;
      if (!fresh()) newPage(sel, "block");
    }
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
  const reserve = (n: number) => (n > 0 ? headerH : 0);
  for (const b of boundaries) {
    style.textContent = css;
    const el = doc.querySelector(b.selector) as HTMLElement | null;
    if (!el) continue;
    const want = b.page * (sheet + gap) + margin + reserve(b.page);
    const space = Math.max(0, Math.round(want - top(el)));
    css +=
      b.kind === "block"
        ? `${b.selector}{margin-top:${space}px !important}\n`
        : `${b.selector}>td,${b.selector}>th{border-top:${space}px solid transparent !important}\n`;
  }
  const sheets = pageNo + 1;
  css += `.cms-page--sheets{min-height:${sheets * sheet + (sheets - 1) * gap}px !important}\n`;
  // Leave the CSS as it was when nothing moved, so watching the size cannot loop.
  style.textContent = css === previous ? previous : css;
  return { sheets, headerMm: headerH / PX_PER_MM, footerMm: footerH / PX_PER_MM };
}

export function clearCanvasPages(doc: Document) {
  const el = doc.getElementById(STYLE_ID);
  if (el) el.textContent = "";
}
