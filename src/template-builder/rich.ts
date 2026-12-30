// Formatting inside a Text block, kept as a small markup in the block's text so fields, "hide empty lines" and old
// templates keep working: **bold**, *italic*, __underline__, and at the start of a line "[center] ", "[right] ",
// "[justify] ", then "- " (bullet) or "1. " (numbered). A backslash keeps the next marker as typed. {fields} and
// {=formulas} are never split. Only blocks with `rich: true` read the markup; HTML is never parsed.

export type Mark = "b" | "i" | "u";
export type RichAlign = "left" | "center" | "right" | "justify";
// text keeps its {fields}; the renderer fills them in.
export type Inline = { text: string; marks: Mark[] };
export type RichLine = { align?: RichAlign; inlines: Inline[] };
export type RichBlock = ({ kind: "p" } & RichLine) | { kind: "ul" | "ol"; start?: number; items: RichLine[] };

const MARKERS: [string, Mark][] = [
  ["**", "b"],
  ["__", "u"],
  ["*", "i"],
];
const ESCAPABLE = "*_\\[-•0123456789";

function markerAt(line: string, i: number): [string, Mark] | null {
  for (const [m, mark] of MARKERS) if (line.startsWith(m, i)) return [m, mark];
  return null;
}

// Where marker m next appears in the line from `from`, skipping fields and escapes; -1 when it doesn't.
function findMarker(line: string, m: string, from: number): number {
  for (let j = from; j < line.length; ) {
    if (line[j] === "\\") {
      j += 2;
      continue;
    }
    if (line[j] === "{") {
      const end = line.indexOf("}", j);
      if (end > 0) {
        j = end + 1;
        continue;
      }
    }
    const at = markerAt(line, j);
    if (at) {
      if (at[0] === m) return j;
      j += at[0].length;
      continue;
    }
    j++;
  }
  return -1;
}

export function parseInline(line: string): Inline[] {
  const out: Inline[] = [];
  const open = new Set<Mark>();
  let buf = "";
  const push = () => {
    if (buf) out.push({ text: buf, marks: [...open] });
    buf = "";
  };
  for (let i = 0; i < line.length; ) {
    const ch = line[i];
    if (ch === "\\" && i + 1 < line.length && ESCAPABLE.includes(line[i + 1])) {
      buf += line[i + 1];
      i += 2;
      continue;
    }
    if (ch === "{") {
      const end = line.indexOf("}", i);
      if (end > 0) {
        // Earlier versions escaped inside tokens ({party.contact\_name}). Quoted text in a formula keeps its backslashes.
        buf += line.slice(i, end + 1).replace(/"[^"]*"|'[^']*'|\\([*_\\])/g, (m, c?: string) => c ?? m);
        i = end + 1;
        continue;
      }
    }
    const at = markerAt(line, i);
    if (at) {
      const [m, mark] = at;
      if (open.has(mark)) {
        push();
        open.delete(mark);
        i += m.length;
        continue;
      }
      // A marker opens only when a matching one closes it later in the line, so "5 * 3" stays as typed.
      if (findMarker(line, m, i + m.length) >= 0) {
        push();
        open.add(mark);
        i += m.length;
        continue;
      }
    }
    buf += ch;
    i++;
  }
  push();
  return out;
}

const ALIGN_RE = /^\[(center|right|justify|left)\] /;
const BULLET_RE = /^(- |• )/;
const NUMBER_RE = /^(\d+)\. /;

function lineParts(line: string): { align?: RichAlign; list?: "ul" | "ol"; number?: number; body: string } {
  let rest = line;
  let align: RichAlign | undefined;
  const a = rest.match(ALIGN_RE);
  if (a) {
    align = a[1] as RichAlign;
    rest = rest.slice(a[0].length);
  }
  const b = rest.match(BULLET_RE);
  if (b) return { align, list: "ul", body: rest.slice(b[0].length) };
  const n = rest.match(NUMBER_RE);
  if (n) return { align, list: "ol", number: Number(n[1]), body: rest.slice(n[0].length) };
  return { align, body: rest };
}

export function parseRich(text: string): RichBlock[] {
  const blocks: RichBlock[] = [];
  (text || "").split("\n").forEach((line) => {
    const { align, list, number, body } = lineParts(line);
    const rich: RichLine = { ...(align && align !== "left" ? { align } : {}), inlines: parseInline(body) };
    if (!list) return blocks.push({ kind: "p", ...rich });
    const last = blocks[blocks.length - 1];
    if (last && last.kind === list) last.items.push(rich);
    else blocks.push(list === "ol" ? { kind: "ol", start: number ?? 1, items: [rich] } : { kind: "ul", items: [rich] });
  });
  return blocks;
}

// ---- Toolbar edits. Each returns the new text and selection.

export type Edit = { text: string; start: number; end: number };
const MARK_TEXT: Record<Mark, string> = { b: "**", i: "*", u: "__" };

// Wraps the selection in the marker, or unwraps it when it is already wrapped; an empty selection gets **|**.
export function toggleMark(text: string, start: number, end: number, mark: Mark): Edit {
  const m = MARK_TEXT[mark];
  if (text.slice(start - m.length, start) === m && text.slice(end, end + m.length) === m && start !== end)
    return { text: text.slice(0, start - m.length) + text.slice(start, end) + text.slice(end + m.length), start: start - m.length, end: end - m.length };
  const sel = text.slice(start, end);
  if (sel.startsWith(m) && sel.endsWith(m) && sel.length >= 2 * m.length)
    return { text: text.slice(0, start) + sel.slice(m.length, sel.length - m.length) + text.slice(end), start, end: end - 2 * m.length };
  return { text: text.slice(0, start) + m + sel + m + text.slice(end), start: start + m.length, end: end + m.length };
}

// The lines the selection touches.
function touched(text: string, start: number, end: number) {
  const from = text.lastIndexOf("\n", start - 1) + 1;
  const nl = text.indexOf("\n", Math.max(end - (end > start && text[end - 1] === "\n" ? 1 : 0), start));
  const to = nl < 0 ? text.length : nl;
  return { from, to, lines: text.slice(from, to).split("\n") };
}

function rebuild(text: string, from: number, to: number, lines: string[]): Edit {
  const body = lines.join("\n");
  return { text: text.slice(0, from) + body + text.slice(to), start: from, end: from + body.length };
}

// Bullets or numbers on the touched lines; pressing it again on a list that already has them removes them.
export function setList(text: string, start: number, end: number, kind: "bullet" | "number"): Edit {
  const { from, to, lines } = touched(text, start, end);
  const parts = lines.map(lineParts);
  const already = parts.every((p) => p.list === (kind === "bullet" ? "ul" : "ol"));
  let n = 0;
  const next = parts.map((p) => {
    const align = p.align && p.align !== "left" ? `[${p.align}] ` : "";
    if (already) return align + p.body;
    n += 1;
    return align + (kind === "bullet" ? "- " : `${n}. `) + p.body;
  });
  return rebuild(text, from, to, next);
}

export function setAlign(text: string, start: number, end: number, align: RichAlign): Edit {
  const { from, to, lines } = touched(text, start, end);
  const next = lines.map((line) => {
    const rest = line.replace(ALIGN_RE, "");
    return align === "left" ? rest : `[${align}] ${rest}`;
  });
  return rebuild(text, from, to, next);
}

// The formatting of the line the caret is on, for the toolbar's pressed buttons.
export function lineFormat(text: string, caret: number): { list?: "bullet" | "number"; align: RichAlign } {
  const from = text.lastIndexOf("\n", caret - 1) + 1;
  const to = text.indexOf("\n", caret);
  const p = lineParts(text.slice(from, to < 0 ? text.length : to));
  return { list: p.list === "ul" ? "bullet" : p.list === "ol" ? "number" : undefined, align: p.align ?? "left" };
}

// The text without the markup (lists become "• " / "1. "), for turning formatting off.
export function richToPlain(text: string): string {
  return parseRich(text)
    .flatMap((b) =>
      b.kind === "p"
        ? [b.inlines.map((x) => x.text).join("")]
        : b.items.map((it, i) => `${b.kind === "ul" ? "• " : `${(b.start ?? 1) + i}. `}${it.inlines.map((x) => x.text).join("")}`)
    )
    .join("\n");
}

// Plain text made safe to read as markup (markers already in it stay as typed). {field} and {=formula} tokens are
// read as they are, so only the text around them is escaped.
export function plainToRich(text: string): string {
  return (text || "")
    .split("\n")
    .map((line) =>
      line
        .split(/(\{[^{}]*\})/)
        .map((part, i) => (i % 2 ? part : part.replace(/([*_\\])/g, "\\$1")))
        .join("")
        .replace(/^(\[|- |• |\d+\. )/, "\\$1")
    )
    .join("\n");
}
