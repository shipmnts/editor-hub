// Value formatting that needs no other module, so Node's test runner can load it directly.

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const SUFFIX: Record<number, string> = { 1: "st", 2: "nd", 3: "rd" };
export const ordinal = (d: number) => (d % 100 >= 11 && d % 100 <= 13 ? `${d}th` : `${d}${SUFFIX[d % 10] ?? "th"}`);

export type DateStyle = "date" | "date_ordinal" | "date_numeric" | "datetime" | "date_slash" | "date_long" | "date_us" | "date_iso" | "time";
export const DATE_STYLES: DateStyle[] = ["date", "date_ordinal", "date_numeric", "datetime", "date_slash", "date_long", "date_us", "date_iso", "time"];

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/;

// Values arrive already in the tenant's time zone, so an ISO date or date-time prints the calendar date and clock time it
// holds, whatever the zone of the machine that prints it. Other shapes go through Date.
function dateParts(raw: unknown): { y: number; mo: number; d: number; h: number; mi: number } | null {
  const m = ISO_DATE.exec(String(raw).trim());
  if (m) {
    const [y, mo, d, h, mi] = [+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0)];
    if (mo < 12 && d >= 1 && d <= 31 && h < 24 && mi < 60) return { y, mo, d, h, mi };
  }
  const date = new Date(String(raw));
  return Number.isNaN(date.getTime()) ? null : { y: date.getFullYear(), mo: date.getMonth(), d: date.getDate(), h: date.getHours(), mi: date.getMinutes() };
}

export function formatDate(raw: unknown, style: DateStyle): string {
  const p = dateParts(raw);
  if (!p) return String(raw);
  const pad = (n: number) => String(n).padStart(2, "0");
  const dd = pad(p.d);
  const mm = pad(p.mo + 1);
  const yyyy = p.y;
  const time = `${pad(p.h)}:${pad(p.mi)}`;
  switch (style) {
    case "date_ordinal":
      return `${ordinal(p.d)} ${MONTHS[p.mo]}, ${yyyy}`;
    case "date_numeric":
      return `${dd}-${mm}-${yyyy}`;
    case "date_slash":
      return `${dd}/${mm}/${yyyy}`;
    case "date_long":
      return `${dd} ${MONTHS_LONG[p.mo]} ${yyyy}`;
    case "date_us":
      return `${MONTHS[p.mo]} ${dd}, ${yyyy}`;
    case "date_iso":
      return `${yyyy}-${mm}-${dd}`;
    case "time":
      return time;
    case "datetime":
      return `${dd}-${MONTHS[p.mo]}-${yyyy} ${time}`;
    default:
      return `${dd}-${MONTHS[p.mo]}-${yyyy}`;
  }
}

export function formatNumber(raw: unknown, minDecimals: number, maxDecimals: number, locale: string, grouping = true): string {
  const n = Number(raw);
  if (Number.isNaN(n)) return String(raw);
  return n.toLocaleString(locale, { minimumFractionDigits: minDecimals, maximumFractionDigits: maxDecimals, useGrouping: grouping });
}

// Rounds half away from zero (1.005 → 1.01, -2.5 → -3), once, at the end.
export function roundMoney(n: number, decimals = 2): number {
  const f = 10 ** decimals;
  return (Math.sign(n) * Math.round(Math.abs(n) * f + 1e-9)) / f;
}

export type TextCase = "upper" | "lower" | "title";
export function applyCase(text: string, c?: TextCase): string {
  if (c === "upper") return text.toUpperCase();
  if (c === "lower") return text.toLowerCase();
  if (c === "title") return text.toLowerCase().replace(/(^|[\s(/-])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase());
  return text;
}

// Rates: how many units of the company's base currency one unit of a currency is worth. The base is always 1.
export type Rates = Record<string, number>;

// An amount in currency `from`, in currency `to`, through the base currency. null when a rate is missing.
export function convertAmount(amount: number, from: string, to: string, rates: Rates, fromRate?: number): number | null {
  if (!from || !to) return null;
  if (from === to) return amount;
  const rf = fromRate && fromRate > 0 ? fromRate : rates[from];
  const rt = rates[to];
  if (!(rf > 0) || !(rt > 0)) return null;
  return (amount * rf) / rt;
}

// Builds the rates from a list of { currency, to_base } items in the record (plus the base at 1).
export function ratesFrom(list: unknown, base?: unknown, currencyKey = "rate.currency", rateKey = "rate.to_base"): Rates {
  const rates: Rates = {};
  if (Array.isArray(list))
    list.forEach((r) => {
      const code = String((r as Record<string, unknown>)?.[currencyKey] ?? "");
      const rate = Number((r as Record<string, unknown>)?.[rateKey]);
      if (code && rate > 0) rates[code] = rate;
    });
  if (base) rates[String(base)] = 1;
  return rates;
}

// Where the record keeps the company's exchange rates and its base currency.
export const RATES_KEY = "company.exchange_rates";
export const BASE_CURRENCY_KEY = "company.default_currency";

// Options set on a value, applied after the format: decimals, how zero prints, case, and converting the currency.
export type CurrencyConvert = { to?: string; to_key?: string; show_original?: boolean };
// unit_to: print a weight or volume in another unit (kg / lb / mt, cbm / cft) when the value's unit is another one;
// unit_to_key: take that unit from a field or print option instead (its value e.g. "KGS", "LBS", "MTS").
// list_*: a value that is a list prints its first list_max items, then list_more ("and {n} more").
// as_text: print the value exactly as stored (no number grouping, date or amount format).
// empty_text: printed when the value is empty. new_line_after: a line break after the value when it prints.
export type FormatOptions = {
  decimals?: number;
  zero?: "show" | "empty" | "dash";
  case?: TextCase;
  convert?: CurrencyConvert;
  unit_to?: UnitTo;
  unit_to_key?: string;
  list_max?: number;
  list_more?: string;
  list_join?: ListJoin;
  as_text?: boolean;
  empty_text?: string;
  new_line_after?: boolean;
};

export type ListJoin = "comma" | "newline" | "slash" | "and";
const LIST_SEP: Record<ListJoin, string> = { comma: ", ", newline: "\n", slash: " / ", and: ", " };
export const DEFAULT_LIST_MORE = "and {n} more";

// Joins list items, keeping only the first `max` and then "and N more". "and" joins the last two with " and ".
export function joinList(items: string[], opts: Pick<FormatOptions, "list_max" | "list_more" | "list_join"> = {}): string {
  const shown = items.filter((x) => x !== "");
  const max = opts.list_max && opts.list_max > 0 ? opts.list_max : shown.length;
  const head = shown.slice(0, max);
  const rest = shown.length - head.length;
  const sep = LIST_SEP[opts.list_join ?? "comma"];
  let text = opts.list_join === "and" && !rest && head.length > 1 ? `${head.slice(0, -1).join(sep)} and ${head[head.length - 1]}` : head.join(sep);
  if (rest > 0) text += `${opts.list_join === "newline" ? "\n" : " "}${(opts.list_more || DEFAULT_LIST_MORE).replace(/\{n\}/g, String(rest))}`;
  return text;
}

export type UnitTo = "kg" | "lb" | "mt" | "cbm" | "cft";
const UNIT_OF: Record<string, UnitTo> = {
  KG: "kg", KGS: "kg", KILOGRAM: "kg", KILOGRAMS: "kg",
  LB: "lb", LBS: "lb", POUND: "lb", POUNDS: "lb",
  MT: "mt", MTS: "mt", TONNE: "mt", TONNES: "mt", MTON: "mt",
  CBM: "cbm", M3: "cbm", "M³": "cbm",
  CFT: "cft", FT3: "cft", "FT³": "cft",
};
const UNIT_LABEL: Record<UnitTo, string> = { kg: "KGS", lb: "LBS", mt: "MTS", cbm: "CBM", cft: "CFT" };
// Each unit in its base unit (kg for weight, cbm for volume).
const IN_BASE: Record<UnitTo, { kind: "weight" | "volume"; f: number }> = {
  kg: { kind: "weight", f: 1 },
  lb: { kind: "weight", f: 0.45359237 },
  mt: { kind: "weight", f: 1000 },
  cbm: { kind: "volume", f: 1 },
  cft: { kind: "volume", f: 0.028316846592 },
};

// "KGS", "lbs", "MT" … → the unit, or undefined.
export const unitOf = (text: unknown): UnitTo | undefined => UNIT_OF[String(text ?? "").trim().toUpperCase()] ?? ((["kg", "lb", "mt", "cbm", "cft"] as string[]).includes(String(text)) ? (text as UnitTo) : undefined);

// The value in the target unit and its label, or null when the units are not both weights or both volumes.
export function convertUnit(value: number, unit: unknown, to: UnitTo): { value: number; unit: string } | null {
  const from = unitOf(unit);
  if (!from) return null;
  if (from === to) return { value, unit: UNIT_LABEL[to] };
  const a = IN_BASE[from];
  const b = IN_BASE[to];
  return a.kind === b.kind ? { value: (value * a.f) / b.f, unit: UNIT_LABEL[to] } : null;
}

export const zeroText = (opts?: FormatOptions) => (opts?.zero === "empty" ? "" : opts?.zero === "dash" ? "–" : null);
