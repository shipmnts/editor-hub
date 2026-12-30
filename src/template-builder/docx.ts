// Word (.docx) from the paginated pages: the same pages Preview and Test PDF show, so PDF and Word agree.
//
// Each page becomes its own Word section (the page size and margins of the template), with that page's Header bands
// as the section header and its Footer bands as the section footer, so "Page 2 of 3" and every-page blocks stay
// exact. Tables become real Word tables: column widths from the rendered cells, column and row spans, repeating
// header rows, borders, shading and minimum row heights. Text keeps bold, italic, underline, colour, size and
// alignment; logos, uploaded images, QR codes and barcodes are embedded as PNG. Pinned items (watermark, stamp,
// margin text) become pictures anchored to the page at the same spot and angle (the watermark behind the text).
// A row of columns marked "stack in Word" prints its columns one under the other instead of side by side.
//
// Browser only: it reads the rendered layout (getComputedStyle, getBoundingClientRect). On a server it runs in the
// same pages inside headless Chrome.
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeightRule,
  HorizontalPositionRelativeFrom,
  ImageRun,
  LineRuleType,
  Packer,
  PageOrientation,
  Paragraph,
  SectionType,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  TextWrappingType,
  VerticalAlign,
  VerticalPositionRelativeFrom,
  WidthType,
  type IBorderOptions,
  type ISectionOptions,
  type ParagraphChild,
  PageNumber,
} from "docx";
import { pageSize, type PageSetup } from "./paper";
import { stripXmlControl } from "./xmlText";

type Block = Paragraph | Table;

const TWIP_PER_MM = 1440 / 25.4;
const TWIP_PER_PX = 15; // 1 CSS px = 1/96 in = 15 twips
const mmTwip = (mm: number) => Math.round(mm * TWIP_PER_MM);
const pxTwip = (px: number) => Math.round(px * TWIP_PER_PX);

// Left out of Word: measuring boxes, watermarks, margin text, and the builder's own markers.
const SKIP = ".cms-measure, .cms-watermark, .cms-margin, .cms-stamp, .cms-table__marker, .cms-sheet-label, .cms-sheet-reserve";

function hex(color: string): string | undefined {
  const m = color.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+([\d.]+))?/);
  if (!m) return undefined;
  if (m[4] !== undefined && Number(m[4]) === 0) return undefined;
  return [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, "0")).join("").toUpperCase();
}

const ALIGN: Record<string, (typeof AlignmentType)[keyof typeof AlignmentType]> = {
  center: AlignmentType.CENTER,
  right: AlignmentType.RIGHT,
  end: AlignmentType.RIGHT,
  justify: AlignmentType.JUSTIFIED,
};

const BLOCK_DISPLAY = /^(block|flex|grid|list-item|table|flow-root)$/;
const isBlock = (el: Element) => BLOCK_DISPLAY.test(getComputedStyle(el).display) || ["DIV", "P", "UL", "OL", "LI", "TABLE", "H1", "H2", "H3"].includes(el.tagName);
const hidden = (el: Element) => {
  const cs = getComputedStyle(el);
  return cs.display === "none" || cs.visibility === "hidden" || el.matches(SKIP);
};

// ---- Images

function dataUrlBytes(url: string): Uint8Array {
  const base64 = url.split(",")[1] ?? "";
  const bin = atob(base64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// A server that never answers must not hold up the whole file: the picture is left out after this long.
const IMAGE_TIMEOUT_MS = 10_000;

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    const done = (result: HTMLImageElement | null) => {
      clearTimeout(timer);
      resolve(result);
    };
    const timer = setTimeout(() => done(null), IMAGE_TIMEOUT_MS);
    img.crossOrigin = "anonymous";
    img.onload = () => done(img);
    img.onerror = () => done(null);
    img.src = src;
  });
}

// Any image the browser can draw becomes a PNG at twice the displayed size (sharp in Word, small file).
async function pngOf(src: string, width: number, height: number): Promise<Uint8Array | null> {
  if (/^data:image\/png;base64,/.test(src)) return dataUrlBytes(src);
  const img = await loadImage(src);
  if (!img || !width || !height) return null;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * 2));
  canvas.height = Math.max(1, Math.round(height * 2));
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  try {
    return dataUrlBytes(canvas.toDataURL("image/png"));
  } catch {
    // A cross-origin image without CORS headers cannot be read back.
    return null;
  }
}

async function imageRun(el: Element): Promise<ImageRun | null> {
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return null;
  let src = "";
  if (el.tagName === "IMG") src = (el as HTMLImageElement).currentSrc || (el as HTMLImageElement).src;
  else if (el.tagName.toLowerCase() === "svg") {
    const copy = el.cloneNode(true) as SVGElement;
    copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    if (!copy.getAttribute("width")) copy.setAttribute("width", String(r.width));
    if (!copy.getAttribute("height")) copy.setAttribute("height", String(r.height));
    src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
  }
  if (!src) return null;
  const data = await pngOf(src, r.width, r.height);
  if (!data) return null;
  return new ImageRun({ type: "png", data, transformation: { width: Math.round(r.width), height: Math.round(r.height) } });
}

// ---- Text

function runStyle(el: Element) {
  const cs = getComputedStyle(el);
  const size = parseFloat(cs.fontSize);
  // The first family the page asked for ("Arial", not the generic fallback), so Word shows the same font.
  const font = cs.fontFamily.split(",")[0]?.trim().replace(/^["']|["']$/g, "");
  return {
    ...(font && !/^(serif|sans-serif|monospace|system-ui)$/.test(font) ? { font } : {}),
    bold: Number(cs.fontWeight) >= 600 || cs.fontWeight === "bold",
    italics: cs.fontStyle === "italic",
    underline: /underline/.test(cs.textDecorationLine || cs.textDecoration) ? {} : undefined,
    color: hex(cs.color),
    size: size ? Math.round(size * 0.75 * 2) : undefined, // half-points
  };
}

// Text as runs. Where the page keeps line breaks (white-space: pre-wrap, as in "label : value" cells), each
// newline becomes a Word line break; elsewhere spaces collapse as they do in HTML.
function pushText(unclean: string, el: Element, out: ParagraphChild[]) {
  const raw = stripXmlControl(unclean);
  const keep = /^pre/.test(getComputedStyle(el).whiteSpace);
  const style = runStyle(el);
  if (!keep) {
    const text = raw.replace(/\s+/g, " ");
    if (text.trim() || (text === " " && out.length)) out.push(new TextRun({ text, ...style }));
    return;
  }
  raw.split("\n").forEach((line, i) => {
    if (i > 0) out.push(new TextRun({ text: "", break: 1, ...style }));
    if (line) out.push(new TextRun({ text: line, ...style }));
  });
}

// The inline content of an element as runs (text keeps its own styles; images and QR / barcodes become pictures).
async function inlineRuns(el: Element, out: ParagraphChild[]) {
  for (const node of Array.from(el.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) {
      pushText(node.textContent || "", el, out);
      continue;
    }
    if (!(node instanceof Element) || hidden(node)) continue;
    if (node.tagName === "BR") out.push(new TextRun({ text: "", break: 1 }));
    else if (node.getAttribute("data-cms-field") === "page") out.push(new TextRun({ children: [PageNumber.CURRENT], ...runStyle(node) }));
    else if (node.getAttribute("data-cms-field") === "pages") out.push(new TextRun({ children: [PageNumber.TOTAL_PAGES], ...runStyle(node) }));
    else if (node.tagName === "IMG" || node.tagName.toLowerCase() === "svg") {
      const img = await imageRun(node);
      if (img) out.push(img);
    } else await inlineRuns(node, out);
  }
}

function paragraphOptions(el: Element) {
  const cs = getComputedStyle(el);
  return {
    alignment: ALIGN[cs.textAlign],
    spacing: { after: pxTwip(parseFloat(cs.marginBottom) || 0), before: pxTwip(parseFloat(cs.marginTop) || 0) },
  };
}

async function paragraphOf(el: Element, prefix = ""): Promise<Paragraph | null> {
  const runs: ParagraphChild[] = [];
  if (prefix) runs.push(new TextRun({ text: prefix, ...runStyle(el) }));
  await inlineRuns(el, runs);
  if (!runs.length) return null;
  const cs = getComputedStyle(el);
  // A table cell's borders and fill belong to the Word cell, not to the paragraph inside it.
  const inCell = el.tagName === "TD" || el.tagName === "TH";
  const fill = inCell ? undefined : hex(cs.backgroundColor);
  const border = inCell ? {} : cssBorders(el);
  return new Paragraph({
    ...paragraphOptions(el),
    children: runs,
    ...(fill ? { shading: { type: ShadingType.CLEAR, fill, color: "auto" } } : {}),
    ...(Object.keys(border).length ? { border } : {}),
  });
}

// ---- Borders

function side(el: Element, which: "Top" | "Right" | "Bottom" | "Left"): IBorderOptions | undefined {
  const cs = getComputedStyle(el);
  const width = parseFloat(cs.getPropertyValue(`border-${which.toLowerCase()}-width`));
  const style = cs.getPropertyValue(`border-${which.toLowerCase()}-style`);
  if (!width || style === "none" || style === "hidden") return undefined;
  const color = hex(cs.getPropertyValue(`border-${which.toLowerCase()}-color`));
  if (!color) return undefined;
  return {
    style: style === "dashed" ? BorderStyle.DASHED : style === "dotted" ? BorderStyle.DOTTED : style === "double" ? BorderStyle.DOUBLE : BorderStyle.SINGLE,
    size: Math.max(2, Math.round(width * 0.75 * 8)), // eighths of a point
    color,
  };
}

function cssBorders(el: Element) {
  const out: Record<string, IBorderOptions> = {};
  (["Top", "Right", "Bottom", "Left"] as const).forEach((w) => {
    const s = side(el, w);
    if (s) out[w.toLowerCase()] = s;
  });
  return out;
}

const NONE: IBorderOptions = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };

// ---- Lines and empty space

// The Word cells (table cells, side-by-side columns) being filled, innermost last: a paragraph's indents are measured
// from the cell it sits in, or else from the page's content.
const boxes: Element[] = [];

function contentEdges(el: Element): { left: number; right: number } {
  const box = boxes[boxes.length - 1];
  let ref: Element = el;
  if (box) ref = box;
  else while (ref.parentElement && !ref.parentElement.matches(".cms-page--paged, .cms-page")) ref = ref.parentElement;
  const r = ref.getBoundingClientRect();
  const cs = getComputedStyle(ref);
  return { left: r.left + (parseFloat(cs.paddingLeft) || 0), right: r.right - (parseFloat(cs.paddingRight) || 0) };
}

const spacer = (px: number) =>
  new Paragraph({ spacing: { before: 0, after: 0, line: Math.max(20, pxTwip(px)), lineRule: LineRuleType.EXACT }, children: [] });

// A line drawn by one border of an element (a divider, a signature line, the rule under a letterhead): an empty
// paragraph carrying that border, indented to the element's own width and place. This is how Word draws a horizontal
// rule itself (macOS Quick Look shows no paragraph borders; Word, Google Docs and LibreOffice do).
function ruleParagraph(el: Element, which: "Top" | "Bottom", beforePx = 0, afterPx = 0): Paragraph | null {
  const border = side(el, which);
  if (!border) return null;
  const r = el.getBoundingClientRect();
  const { left, right } = contentEdges(el);
  return new Paragraph({
    spacing: { before: pxTwip(beforePx), after: pxTwip(afterPx), line: 20, lineRule: LineRuleType.EXACT },
    indent: { left: pxTwip(Math.max(0, r.left - left)), right: pxTwip(Math.max(0, right - r.right)) },
    border: which === "Top" ? { top: border } : { bottom: border },
    children: [],
  });
}

// An element with no text: its border lines (a divider, a signature line) or the empty space it takes (a spacer, the
// room left for a signature). Without this both were left out of Word.
function emptyBlocks(el: Element): Block[] {
  // An empty table cell: its borders, fill and height belong to the Word cell and row.
  if (el.tagName === "TD" || el.tagName === "TH") return [];
  const cs = getComputedStyle(el);
  const height = el.getBoundingClientRect().height;
  const borders = (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
  const top = ruleParagraph(el, "Top", parseFloat(cs.marginTop) || 0);
  const bottom = ruleParagraph(el, "Bottom", 0, parseFloat(cs.marginBottom) || 0);
  // Without rules the space below the block goes into the spacer, as a paragraph carries it in its own spacing.
  if (!top && !bottom) return height >= 1 ? [spacer(height + (parseFloat(cs.marginBottom) || 0))] : [];
  const inner = height - borders;
  return [top, inner >= 1 ? spacer(inner) : null, bottom].filter((b): b is Paragraph => !!b);
}

// The top and bottom border of a group of blocks (the rule under a letterhead, the line above a footer text) as lines
// before and after its content, at its padding's distance.
function withRules(el: Element, blocks: Block[]): Block[] {
  if (!blocks.length) return blocks;
  const cs = getComputedStyle(el);
  const top = ruleParagraph(el, "Top", 0, parseFloat(cs.paddingTop) || 0);
  const bottom = ruleParagraph(el, "Bottom", parseFloat(cs.paddingBottom) || 0, 0);
  return [...(top ? [top] : []), ...blocks, ...(bottom ? [bottom] : [])];
}

// ---- Tables

async function cellBlocks(el: Element): Promise<Paragraph[] | Block[]> {
  boxes.push(el);
  try {
    const blocks = await blocksOf(el);
    return blocks.length ? blocks : [new Paragraph({ children: [] })];
  } finally {
    boxes.pop();
  }
}

async function tableOf(table: HTMLTableElement): Promise<Table | null> {
  const rows = Array.from(table.rows).filter((r) => !hidden(r));
  if (!rows.length) return null;
  const box = table.getBoundingClientRect();
  // Column edges from where the cells actually start and end, so spans map onto whole Word columns.
  const edges = new Set<number>([0, Math.round(box.width)]);
  rows.forEach((r) =>
    Array.from(r.cells).forEach((c) => {
      const cr = c.getBoundingClientRect();
      edges.add(Math.round(cr.left - box.left));
      edges.add(Math.round(cr.right - box.left));
    })
  );
  const sorted = [...edges].filter((e) => e >= 0 && e <= Math.round(box.width)).sort((a, b) => a - b);
  // Edges closer than 2 px are the same edge (borders, rounding).
  const grid = sorted.filter((e, i) => i === 0 || e - sorted[i - 1] > 2);
  const colWidths = grid.slice(1).map((e, i) => pxTwip(e - grid[i]));
  const at = (x: number) => grid.reduce((best, e, i) => (Math.abs(e - x) < Math.abs(grid[best] - x) ? i : best), 0);

  const outRows: TableRow[] = [];
  for (const r of rows) {
    const cells: TableCell[] = [];
    for (const c of Array.from(r.cells)) {
      const cr = c.getBoundingClientRect();
      const from = at(cr.left - box.left);
      const to = at(cr.right - box.left);
      const span = Math.max(1, to - from);
      const cs = getComputedStyle(c);
      const fill = hex(cs.backgroundColor);
      const borders = cssBorders(c);
      cells.push(
        new TableCell({
          children: await cellBlocks(c),
          columnSpan: span > 1 ? span : undefined,
          rowSpan: c.rowSpan > 1 ? c.rowSpan : undefined,
          width: { size: colWidths.slice(from, from + span).reduce((a, b) => a + b, 0), type: WidthType.DXA },
          verticalAlign: cs.verticalAlign === "middle" ? VerticalAlign.CENTER : cs.verticalAlign === "bottom" ? VerticalAlign.BOTTOM : VerticalAlign.TOP,
          margins: {
            top: pxTwip(parseFloat(cs.paddingTop) || 0),
            bottom: pxTwip(parseFloat(cs.paddingBottom) || 0),
            left: pxTwip(parseFloat(cs.paddingLeft) || 0),
            right: pxTwip(parseFloat(cs.paddingRight) || 0),
          },
          borders: { top: borders.top ?? NONE, right: borders.right ?? NONE, bottom: borders.bottom ?? NONE, left: borders.left ?? NONE },
          ...(fill ? { shading: { type: ShadingType.CLEAR, fill, color: "auto" } } : {}),
        })
      );
    }
    const minHeight = (r as HTMLElement).style.height ? r.getBoundingClientRect().height : 0;
    outRows.push(
      new TableRow({
        children: cells,
        tableHeader: r.parentElement?.tagName === "THEAD",
        cantSplit: true,
        ...(minHeight ? { height: { value: pxTwip(minHeight), rule: HeightRule.ATLEAST } } : {}),
      })
    );
  }
  const indent = table.getBoundingClientRect().left - (table.parentElement?.getBoundingClientRect().left ?? box.left);
  return new Table({
    rows: outRows,
    columnWidths: colWidths,
    layout: TableLayoutType.FIXED,
    width: { size: pxTwip(box.width), type: WidthType.DXA },
    ...(indent > 1 ? { indent: { size: pxTwip(indent), type: WidthType.DXA } } : {}),
  });
}

// A row of blocks side by side (letterhead logo and text, badges) becomes a borderless one-row table.
async function flexRowOf(el: Element): Promise<Table | null> {
  const kids = Array.from(el.children).filter((k) => !hidden(k));
  const box = el.getBoundingClientRect();
  const widths = kids.map((k) => pxTwip(k.getBoundingClientRect().width));
  const cells: TableCell[] = [];
  for (let i = 0; i < kids.length; i++)
    cells.push(
      new TableCell({
        children: await cellBlocks(kids[i]),
        width: { size: widths[i], type: WidthType.DXA },
        borders: { top: NONE, right: NONE, bottom: NONE, left: NONE },
        verticalAlign: VerticalAlign.CENTER,
      })
    );
  if (!cells.length) return null;
  return new Table({
    rows: [new TableRow({ children: cells, cantSplit: true })],
    columnWidths: widths,
    layout: TableLayoutType.FIXED,
    width: { size: pxTwip(box.width), type: WidthType.DXA },
    borders: { top: NONE, bottom: NONE, left: NONE, right: NONE, insideHorizontal: NONE, insideVertical: NONE },
  });
}

// ---- Blocks

const hasBlockChild = (el: Element) => Array.from(el.children).some((k) => !hidden(k) && isBlock(k) && k.tagName !== "BR");

// The Word blocks for an element's content: tables, rows of side-by-side blocks, lists and paragraphs.
async function blocksOf(el: Element): Promise<Block[]> {
  // An image on its own (a letterhead logo beside the company text) is a paragraph holding the picture.
  if (el.tagName === "IMG" || el.tagName.toLowerCase() === "svg") {
    const img = await imageRun(el);
    return img ? [new Paragraph({ ...paragraphOptions(el.parentElement ?? el), children: [img] })] : [];
  }
  const out: Block[] = [];
  // Text and inline elements between blocks become one paragraph with the parent's alignment.
  const flushInline = async (group: Node[]) => {
    if (!group.length) return;
    const runs: ParagraphChild[] = [];
    for (const n of group) {
      if (n.nodeType === Node.TEXT_NODE) pushText(n.textContent || "", el, runs);
      else if (n instanceof Element) {
        if (n.tagName === "IMG" || n.tagName.toLowerCase() === "svg") {
          const img = await imageRun(n);
          if (img) runs.push(img);
        } else await inlineRuns(n, runs);
      }
    }
    if (runs.length) out.push(new Paragraph({ ...paragraphOptions(el), children: runs }));
  };
  if (!hasBlockChild(el)) {
    const p = await paragraphOf(el, el.tagName === "LI" ? listPrefix(el) : "");
    return p ? [p] : emptyBlocks(el);
  }
  let group: Node[] = [];
  for (const node of Array.from(el.childNodes)) {
    if (node instanceof Element && hidden(node)) continue;
    if (node instanceof Element && isBlock(node)) {
      await flushInline(group);
      group = [];
      out.push(...(await blockOf(node)));
    } else group.push(node);
  }
  await flushInline(group);
  return out;
}

function listPrefix(li: Element): string {
  const list = li.parentElement;
  if (!list) return "";
  if (list.tagName === "OL") {
    const start = Number((list as HTMLOListElement).start || 1);
    return `${start + Array.from(list.children).indexOf(li)}. `;
  }
  return list.tagName === "UL" ? "• " : "";
}

async function blockOf(el: Element): Promise<Block[]> {
  if (hidden(el)) return [];
  if (el.tagName === "TABLE" && el.matches(".cms-cols__table[data-word-stack]")) {
    const out: Block[] = [];
    for (const td of Array.from((el as HTMLTableElement).rows[0]?.cells ?? [])) out.push(...(await blocksOf(td)));
    return out;
  }
  if (el.tagName === "TABLE") {
    const t = await tableOf(el as HTMLTableElement);
    return t ? [t] : [];
  }
  const cs = getComputedStyle(el);
  const kids = Array.from(el.children).filter((k) => !hidden(k));
  if (/flex|grid/.test(cs.display) && !cs.flexDirection.startsWith("column") && kids.length > 1 && kids.every(isBlock)) {
    const t = await flexRowOf(el);
    return withRules(el, t ? [t] : []);
  }
  // A paragraph of its own carries its borders and the space below it itself; a group of blocks gets its top /
  // bottom border as a line and the space below it (2 mm between blocks on the page) as a spacer.
  const group = hasBlockChild(el);
  const blocks = group ? withRules(el, await blocksOf(el)) : await blocksOf(el);
  const after = parseFloat(cs.marginBottom) || 0;
  if (group && after && blocks.length) blocks.push(new Paragraph({ spacing: { before: 0, after: 0, line: Math.max(20, pxTwip(after)), lineRule: LineRuleType.EXACT }, children: [] }));
  return blocks;
}

// ---- Pinned items: drawn into a picture (with their angle and opacity) and anchored to the page in Word

const EMU_PER_PX = 9525;
const SCALE = 3;

// The rotation of an element's CSS transform, in radians.
function angleOf(el: Element): number {
  const t = getComputedStyle(el).transform;
  const m = t && t !== "none" ? t.match(/matrix\(([^)]+)\)/) : null;
  if (!m) return 0;
  const [a, b] = m[1].split(",").map(Number);
  return Math.atan2(b, a);
}

const fontOf = (cs: CSSStyleDeclaration) => `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;

// Draws el into a PNG the size of its on-page box; draw() gets the context centred on the box, rotated to el's angle.
async function pinnedPng(box: DOMRect, angle: number, opacity: number, draw: (ctx: CanvasRenderingContext2D) => Promise<void> | void): Promise<Uint8Array | null> {
  if (!box.width || !box.height) return null;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(box.width * SCALE);
  canvas.height = Math.ceil(box.height * SCALE);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.scale(SCALE, SCALE);
  ctx.translate(box.width / 2, box.height / 2);
  ctx.rotate(angle);
  ctx.globalAlpha = opacity;
  await draw(ctx);
  try {
    return dataUrlBytes(canvas.toDataURL("image/png"));
  } catch {
    return null;
  }
}

function drawLines(ctx: CanvasRenderingContext2D, lines: string[], cs: CSSStyleDeclaration) {
  ctx.font = fontOf(cs);
  ctx.fillStyle = cs.color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const size = parseFloat(cs.fontSize) || 12;
  const lh = size * 1.2;
  lines.forEach((line, i) => ctx.fillText(line, 0, (i - (lines.length - 1) / 2) * lh));
}

const textLines = (el: Element) => ((el as HTMLElement).innerText || el.textContent || "").split("\n").map((l) => l.trim()).filter(Boolean);

async function pinnedPicture(el: HTMLElement): Promise<{ data: Uint8Array; box: DOMRect; behind: boolean } | null> {
  const box = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  const opacity = Number(cs.opacity) || 1;
  if (el.matches(".cms-watermark")) {
    const data = await pinnedPng(box, angleOf(el), opacity, (ctx) => drawLines(ctx, textLines(el), cs));
    return data ? { data, box, behind: true } : null;
  }
  if (el.matches(".cms-margin")) {
    const span = el.querySelector("span") as HTMLElement | null;
    if (!span || !textLines(span).length) return null;
    const sbox = span.getBoundingClientRect();
    // Vertical text: drawn horizontally and turned a quarter (down) or three quarters (up).
    const up = Math.abs(angleOf(span)) > 1;
    const data = await pinnedPng(sbox, up ? -Math.PI / 2 : Math.PI / 2, opacity, (ctx) => drawLines(ctx, textLines(span), getComputedStyle(span)));
    return data ? { data, box: sbox, behind: false } : null;
  }
  // Stamp: an uploaded image, or text in a round seal.
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const img = el.querySelector("img");
  const data = await pinnedPng(box, angleOf(el), opacity, async (ctx) => {
    if (img) {
      const loaded = await loadImage(img.currentSrc || img.src);
      if (loaded) ctx.drawImage(loaded, -w / 2 + img.offsetLeft, -h / 2 + img.offsetTop, img.offsetWidth, img.offsetHeight);
      return;
    }
    const bw = parseFloat(cs.borderTopWidth) || 0;
    if (bw) {
      ctx.strokeStyle = cs.borderTopColor;
      ctx.lineWidth = bw;
      ctx.beginPath();
      if (cs.borderTopLeftRadius.startsWith("50")) ctx.ellipse(0, 0, w / 2 - bw / 2, h / 2 - bw / 2, 0, 0, Math.PI * 2);
      else ctx.rect(-w / 2 + bw / 2, -h / 2 + bw / 2, w - bw, h - bw);
      ctx.stroke();
    }
    const text = el.querySelector(".cms-stamp__text") ?? el;
    drawLines(ctx, textLines(text), getComputedStyle(text));
  });
  return data ? { data, box, behind: false } : null;
}

// One empty paragraph holding the page's pinned pictures, each anchored to the page where it sits on screen.
async function pinnedOf(page: HTMLElement): Promise<Block[]> {
  const origin = page.getBoundingClientRect();
  const runs: ImageRun[] = [];
  for (const el of Array.from(page.querySelectorAll<HTMLElement>(".cms-watermark, .cms-margin, .cms-stamp"))) {
    // Not hidden(): that skips pinned items, which the flow leaves out.
    if (getComputedStyle(el).display === "none" || el.closest(".cms-measure")) continue;
    const pic = await pinnedPicture(el);
    if (!pic) continue;
    runs.push(
      new ImageRun({
        type: "png",
        data: pic.data,
        transformation: { width: Math.round(pic.box.width), height: Math.round(pic.box.height) },
        floating: {
          horizontalPosition: { relative: HorizontalPositionRelativeFrom.PAGE, offset: Math.round((pic.box.left - origin.left) * EMU_PER_PX) },
          verticalPosition: { relative: VerticalPositionRelativeFrom.PAGE, offset: Math.round((pic.box.top - origin.top) * EMU_PER_PX) },
          allowOverlap: true,
          behindDocument: pic.behind,
          wrap: { type: TextWrappingType.NONE },
        },
      })
    );
  }
  return runs.length ? [new Paragraph({ spacing: { before: 0, after: 0, line: 20, lineRule: LineRuleType.EXACT }, children: runs })] : [];
}

async function sectionOf(page: HTMLElement, root: PageSetup): Promise<ISectionOptions> {
  const { width, height } = pageSize(root);
  const margin = root.margin_mm ?? 12;
  const header: Block[] = [];
  const footer: Block[] = [];
  const body: Block[] = [];
  for (const child of Array.from(page.children)) {
    if (hidden(child) || getComputedStyle(child).position === "absolute") continue;
    if (child.matches(".cms-band--header")) header.push(...(await blockOf(child)));
    else if (child.matches(".cms-page__foot")) footer.push(...(await blockOf(child)));
    else body.push(...(await blockOf(child)));
  }
  body.unshift(...(await pinnedOf(page)));
  return {
    properties: {
      type: SectionType.NEXT_PAGE,
      page: {
        // docx swaps width and height itself for a landscape page, so it gets the portrait sizes and the flag.
        size: width > height ? { width: mmTwip(height), height: mmTwip(width), orientation: PageOrientation.LANDSCAPE } : { width: mmTwip(width), height: mmTwip(height), orientation: PageOrientation.PORTRAIT },
        margin: { top: mmTwip(margin), bottom: mmTwip(margin), left: mmTwip(margin), right: mmTwip(margin), header: mmTwip(margin / 2), footer: mmTwip(margin / 2) },
      },
    },
    // Every page is a section of its own, and in Word a section without a header or footer inherits the previous
    // one's; an empty part (the smallest empty paragraph) stops that.
    headers: { default: new Header({ children: header.length ? header : [spacer(0)] }) },
    footers: { default: new Footer({ children: footer.length ? footer : [spacer(0)] }) },
    children: body.length ? body : [new Paragraph({ children: [] })],
  };
}

// The .docx of the paginated pages (the element that holds the `.cms-page--paged` pages).
// One document at a time: the cell stack (boxes) is shared across the awaits while a document is built.
let queue: Promise<unknown> = Promise.resolve();
export function renderDocxBlob(pages: HTMLElement, root: PageSetup, title = "Document"): Promise<Blob> {
  const run = queue.then(() => buildDocx(pages, root, title));
  queue = run.catch(() => undefined);
  return run;
}

async function buildDocx(pages: HTMLElement, root: PageSetup, title: string): Promise<Blob> {
  const sheets = Array.from(pages.querySelectorAll<HTMLElement>(".cms-page--paged, .cms-page")).filter((p) => !p.closest(".cms-measure"));
  const sections: ISectionOptions[] = [];
  for (const page of sheets) sections.push(await sectionOf(page, root));
  const doc = new Document({
    title: stripXmlControl(title),
    styles: { default: { document: { run: { font: root.font || "Arial", size: Math.round((root.base_pt ?? 9) * 2) } } } },
    sections,
  });
  return Packer.toBlob(doc);
}
