// A design is JSON a user can edit, and many of its props end up in inline CSS. React writes a style value as it is,
// so a colour such as "red;background:url(http://…)" would add a declaration that makes the browser fetch a URL. Every
// design is cleaned here before it renders: colours must look like colours, sizes must be numbers, and the few words
// that reach CSS must be ones the builder offers. Anything else is dropped, and the block falls back to its default.

export const SAFE_COLOR = /^(#[0-9a-f]{3,8}|[a-z]{3,30}|(?:rgb|hsl)a?\([\d\s.,%/]+\))$/i;

export const safeColor = (v: unknown): string | undefined => {
  if (typeof v !== "string") return undefined;
  const s = v.trim();
  return SAFE_COLOR.test(s) ? s : undefined;
};

const NUMBER_KEY = /(_mm|_pt|_pct|_px)$|^(rotate|opacity)$/;
const COLOR_KEY = /^(color|fill|accent)$|_(color|fill)$/;
const WORDS: Record<string, readonly string[]> = {
  align: ["left", "center", "right", "justify"],
  valign: ["top", "middle", "bottom"],
  fit: ["contain", "cover", "fill"],
  line: ["solid", "dashed", "dotted", "double"],
  side: ["left", "right"],
  position: ["top", "middle", "bottom"],
};

// These keys only ever hold a number, a colour or one word. React writes an array as its items joined, so
// fill: ["url(…)"] would reach CSS as url(…): anything but the plain value is dropped.
function cleanValue(key: string, value: unknown): { keep: boolean; value?: unknown } {
  if (value === null || value === undefined || value === "") return { keep: true, value };
  if (NUMBER_KEY.test(key)) {
    const n = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : NaN;
    return Number.isFinite(n) ? { keep: true, value: n } : { keep: false };
  }
  if (COLOR_KEY.test(key)) {
    const c = safeColor(value);
    return c ? { keep: true, value: c } : { keep: false };
  }
  if (Object.prototype.hasOwnProperty.call(WORDS, key)) {
    return typeof value === "string" && WORDS[key].includes(value) ? { keep: true, value } : { keep: false };
  }
  return { keep: true, value: cleanDesign(value) };
}

// A copy of any part of a design (content, root props, page parts) with unsafe style values removed.
export function cleanDesign<T>(node: T): T {
  if (Array.isArray(node)) return node.map((v) => cleanDesign(v)) as unknown as T;
  if (!node || typeof node !== "object") return node;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    const cleaned = cleanValue(key, value);
    if (cleaned.keep) out[key] = cleaned.value;
  }
  return out as T;
}
