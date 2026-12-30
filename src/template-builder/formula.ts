// Formulas in text and table cells: {=sum(item.amount)}, {=item.qty * item.rate}, {=words(total)}.
// A small parser and evaluator; nothing is passed to eval.
import type { CmsValues } from "./types";

type Token = { t: "num" | "str" | "id" | "op" | "(" | ")" | ","; v: string };
type Node =
  | { k: "num"; v: number }
  | { k: "str"; v: string }
  | { k: "ref"; path: string }
  | { k: "neg"; a: Node }
  | { k: "bin"; op: string; a: Node; b: Node }
  | { k: "call"; fn: string; args: Node[] };

export type FormulaScope = {
  values: CmsValues;
  item?: CmsValues;
  // The list a field belongs to, so sum(container.gross_weight) knows which list to add up.
  listOf: (key: string) => string | undefined;
  // Converts an amount between currencies with the record's rates (null when a rate is missing); convert() needs it.
  convert?: (amount: number, from: string, to: string) => number | null;
  // How sum_by() groups the digits of its totals; the template's setting.
  grouping?: NumberGrouping;
};

export const FORMULA_FUNCTIONS = ["sum", "sum_by", "count", "min", "max", "avg", "round", "if", "days_between", "words", "words_intl", "upper", "convert", "lookup"] as const;

function tokenize(src: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
    } else if (/[0-9.]/.test(c)) {
      let j = i;
      while (j < src.length && /[0-9.]/.test(src[j])) j++;
      out.push({ t: "num", v: src.slice(i, j) });
      i = j;
    } else if (c === '"' || c === "'") {
      const j = src.indexOf(c, i + 1);
      if (j < 0) throw new Error("Unclosed text");
      out.push({ t: "str", v: src.slice(i + 1, j) });
      i = j + 1;
    } else if (/[A-Za-z_]/.test(c)) {
      let j = i;
      while (j < src.length && /[A-Za-z0-9_.]/.test(src[j])) j++;
      out.push({ t: "id", v: src.slice(i, j) });
      i = j;
    } else if (c === "(" || c === ")" || c === ",") {
      out.push({ t: c, v: c });
      i++;
    } else {
      const two = src.slice(i, i + 2);
      if ([">=", "<=", "!=", "=="].includes(two)) {
        out.push({ t: "op", v: two === "==" ? "=" : two });
        i += 2;
      } else if ("+-*/×÷<>=".includes(c)) {
        out.push({ t: "op", v: c === "×" ? "*" : c === "÷" ? "/" : c });
        i++;
      } else {
        throw new Error(`Unexpected "${c}"`);
      }
    }
  }
  return out;
}

export function parseFormula(src: string): Node {
  const tokens = tokenize(src);
  let pos = 0;
  const peek = () => tokens[pos];
  const take = (t?: string) => {
    const tok = tokens[pos];
    if (!tok || (t && tok.t !== t)) throw new Error(`Expected ${t ?? "a value"}`);
    pos++;
    return tok;
  };
  const isOp = (...ops: string[]) => peek()?.t === "op" && ops.includes(peek().v);

  function comparison(): Node {
    let a = additive();
    while (isOp(">", "<", ">=", "<=", "=", "!=")) {
      const op = take().v;
      a = { k: "bin", op, a, b: additive() };
    }
    return a;
  }
  function additive(): Node {
    let a = multiplicative();
    while (isOp("+", "-")) {
      const op = take().v;
      a = { k: "bin", op, a, b: multiplicative() };
    }
    return a;
  }
  function multiplicative(): Node {
    let a = unary();
    while (isOp("*", "/")) {
      const op = take().v;
      a = { k: "bin", op, a, b: unary() };
    }
    return a;
  }
  function unary(): Node {
    if (isOp("-")) {
      take();
      return { k: "neg", a: unary() };
    }
    return primary();
  }
  function primary(): Node {
    const tok = take();
    if (tok.t === "num") return { k: "num", v: Number(tok.v) };
    if (tok.t === "str") return { k: "str", v: tok.v };
    if (tok.t === "(") {
      const inner = comparison();
      take(")");
      return inner;
    }
    if (tok.t === "id") {
      if (peek()?.t === "(") {
        const fn = tok.v.toLowerCase();
        if (!(FORMULA_FUNCTIONS as readonly string[]).includes(fn)) throw new Error(`Unknown function ${tok.v}`);
        take("(");
        const args: Node[] = [];
        if (peek()?.t !== ")") {
          args.push(comparison());
          while (peek()?.t === ",") {
            take(",");
            args.push(comparison());
          }
        }
        take(")");
        return { k: "call", fn, args };
      }
      return { k: "ref", path: tok.v };
    }
    throw new Error("Unexpected token");
  }

  const node = comparison();
  if (pos < tokens.length) throw new Error("Unexpected text after the formula");
  return node;
}

export type NumberGrouping = "indian" | "international";
export const groupingLocale = (grouping?: NumberGrouping) => (grouping === "international" ? "en-US" : "en-IN");

export const hasOwn = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

// A list value from a record: anything that is not an array is an empty list, and items that are not objects are left out.
export const listValue = (v: unknown): CmsValues[] => (Array.isArray(v) ? v.filter((x): x is CmsValues => !!x && typeof x === "object" && !Array.isArray(x)) : []);

const toNum = (v: unknown) => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
};

const isNumeric = (v: unknown) => typeof v === "number" || (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)));
// A quoted text always joins; a field value joins only when it is not a number (decimals often arrive as strings).
const isText = (n: Node, v: unknown) => n.k === "str" || (typeof v === "string" && !isNumeric(v));

function listItems(path: string, scope: FormulaScope): { items: CmsValues[]; field: string } {
  const listKey = scope.listOf(path);
  if (listKey) return { items: listValue(scope.values[listKey]), field: path };
  const items = scope.values[path];
  return { items: listValue(items), field: "" };
}

function evalNode(node: Node, scope: FormulaScope): unknown {
  switch (node.k) {
    case "num":
      return node.v;
    case "str":
      return node.v;
    case "ref":
      return scope.item && hasOwn(scope.item, node.path) ? scope.item[node.path] : hasOwn(scope.values, node.path) ? scope.values[node.path] : undefined;
    case "neg":
      return -toNum(evalNode(node.a, scope));
    case "bin": {
      const a = evalNode(node.a, scope);
      const b = evalNode(node.b, scope);
      switch (node.op) {
        case "+":
          return isText(node.a, a) || isText(node.b, b) ? `${a ?? ""}${b ?? ""}` : toNum(a) + toNum(b);
        case "-":
          return toNum(a) - toNum(b);
        case "*":
          return toNum(a) * toNum(b);
        case "/":
          return toNum(b) === 0 ? null : toNum(a) / toNum(b);
        case ">":
          return toNum(a) > toNum(b);
        case "<":
          return toNum(a) < toNum(b);
        case ">=":
          return toNum(a) >= toNum(b);
        case "<=":
          return toNum(a) <= toNum(b);
        case "=":
          return String(a ?? "") === String(b ?? "");
        case "!=":
          return String(a ?? "") !== String(b ?? "");
      }
      return null;
    }
    case "call": {
      const { fn, args } = node;
      // sum_by(amount, currency): one total per currency, e.g. "USD 2,700.00 + INR 22,500.00" for mixed charges.
      if (fn === "sum_by") {
        const [amount, group] = args;
        if (!amount || amount.k !== "ref" || !group || group.k !== "ref") throw new Error("sum_by() needs an amount field and a currency field");
        const { items, field } = listItems(amount.path, scope);
        const totals = new Map<string, number>();
        items.forEach((it) => {
          const key = String((field ? it[group.path] : undefined) ?? scope.values[group.path] ?? "");
          totals.set(key, (totals.get(key) ?? 0) + toNum(field ? it[field] : it));
        });
        return [...totals.entries()]
          .map(([code, n]) => `${code ? `${code} ` : ""}${n.toLocaleString(groupingLocale(scope.grouping), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)
          .join(" + ");
      }
      if (["sum", "count", "min", "max", "avg"].includes(fn)) {
        const arg = args[0];
        if (!arg || arg.k !== "ref") throw new Error(`${fn}() needs a field`);
        const { items, field } = listItems(arg.path, scope);
        if (fn === "count") return items.length;
        const nums = items.map((it) => toNum(field ? it[field] : it));
        if (!nums.length) return fn === "sum" ? 0 : null;
        if (fn === "sum") return nums.reduce((s, n) => s + n, 0);
        if (fn === "min") return Math.min(...nums);
        if (fn === "max") return Math.max(...nums);
        return nums.reduce((s, n) => s + n, 0) / nums.length;
      }
      if (fn === "lookup") {
        // lookup(list, match_field, value, value_field): the value_field of the first item of list (the row item's
        // own list, or a record list) whose match_field equals value. For columns from data, e.g.
        // lookup(charge.rates, rate.type, type.code, rate.amount). Field arguments are names, not values.
        const [list, match, value, field] = args;
        const name = (n: Node | undefined) => (n?.k === "ref" ? n.path : n?.k === "str" ? n.v : "");
        if (!list || list.k !== "ref" || !name(match) || !value || !name(field)) throw new Error("lookup() needs a list, a field to match, a value and the field to print");
        const fromItem = scope.item?.[list.path];
        const items = listValue(Array.isArray(fromItem) ? fromItem : scope.values[list.path]);
        const want = String(evalNode(value, scope) ?? "").toLowerCase();
        const hit = items.find((it) => String(it?.[name(match)] ?? "").toLowerCase() === want);
        return hit ? (hit[name(field)] as unknown) ?? null : null;
      }
      const v = args.map((a) => evalNode(a, scope));
      switch (fn) {
        case "round": {
          const p = 10 ** toNum(v[1] ?? 0);
          return Math.round(toNum(v[0]) * p) / p;
        }
        case "if":
          return v[0] ? v[1] : v[2];
        case "days_between": {
          const a = new Date(String(v[0])).getTime();
          const b = new Date(String(v[1])).getTime();
          return Number.isNaN(a) || Number.isNaN(b) ? null : Math.round((b - a) / 86400000);
        }
        case "words":
          return amountInWords(toNum(v[0]));
        case "words_intl":
          return amountInWordsIntl(toNum(v[0]), v[1] === undefined ? "" : String(v[1]));
        case "upper":
          return String(v[0] ?? "").toUpperCase();
        case "convert": {
          // convert(amount, from, to): through the company's rates in the record; no rate → empty, never a wrong number.
          if (v[0] === null || v[0] === undefined || v[0] === "") return null;
          const out = scope.convert?.(toNum(v[0]), String(v[1] ?? ""), String(v[2] ?? "")) ?? null;
          return out === null ? null : Math.round(out * 100) / 100;
        }
      }
      return null;
    }
  }
}

export function evaluateFormula(src: string, scope: FormulaScope): { value: unknown; error?: string } {
  try {
    return { value: evalNode(parseFormula(src), scope) };
  } catch (e) {
    return { value: null, error: (e as Error).message };
  }
}

// The formula with its fields' labels, for showing it. Every word is matched, with or without a dot, so a long one is
// read only once.
export function fieldLabels(src: string, labelOf: (key: string) => string | undefined): string {
  return src.replace(/[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z0-9_.]+)?/g, (k) => (k.includes(".") && labelOf(k)) || k);
}

export function formulaRefs(src: string): string[] {
  const refs: string[] = [];
  try {
    const walk = (n: Node) => {
      if (n.k === "ref") refs.push(n.path);
      else if (n.k === "neg") walk(n.a);
      else if (n.k === "bin") {
        walk(n.a);
        walk(n.b);
      } else if (n.k === "call") {
        n.args.forEach(walk);
        // lookup() also takes its match and value fields as quoted names; they are read like any field.
        if (n.fn === "lookup") [n.args[1], n.args[3]].forEach((a) => a?.k === "str" && a.v && refs.push(a.v));
      }
    };
    walk(parseFormula(src));
  } catch {
    // A formula that does not parse uses no fields.
  }
  return refs;
}

// The functions a formula calls (lower case, as the parser reads them).
export function formulaFunctions(src: string): string[] {
  const fns: string[] = [];
  try {
    const walk = (n: Node) => {
      if (n.k === "neg") walk(n.a);
      else if (n.k === "bin") {
        walk(n.a);
        walk(n.b);
      } else if (n.k === "call") {
        fns.push(n.fn);
        n.args.forEach(walk);
      }
    };
    walk(parseFormula(src));
  } catch {
    // A formula that does not parse calls nothing.
  }
  return fns;
}

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function belowHundred(n: number): string {
  return n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`;
}

function belowThousand(n: number): string {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  return [h ? `${ONES[h]} Hundred` : "", rest ? belowHundred(rest) : ""].filter(Boolean).join(" ");
}

// A whole number in crore, lakh and thousand; the crore part is itself counted this way (One Thousand Crore).
function indianWords(n: number): string {
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  return [crore ? `${indianWords(crore)} Crore` : "", lakh ? `${belowHundred(lakh)} Lakh` : "", thousand ? `${belowHundred(thousand)} Thousand` : "", belowThousand(n % 1000)].filter(Boolean).join(" ");
}

// Indian grouping (lakh, crore), as Indian business documents print amounts.
export function amountInWords(amount: number): string {
  if (!Number.isFinite(amount)) return "";
  const negative = amount < 0;
  const abs = Math.abs(amount);
  // Rounded to paise first, so 1.999 is Two (not One and 100 paise).
  const minor = Math.round(abs * 100);
  const whole = Math.floor(minor / 100);
  const paise = minor % 100;
  if (whole === 0 && paise === 0) return "Zero Only";
  let text = indianWords(whole);
  if (paise) text += `${text ? " and " : ""}${belowHundred(paise)} Paise`;
  return `${negative ? "Minus " : ""}${text} Only`;
}

// International grouping (thousand, million, billion) with cents, e.g. "USD Two Thousand Four Hundred and Fifty Cents
// Only"; currency is the code or name printed first (optional).
export function amountInWordsIntl(amount: number, currency = ""): string {
  if (!Number.isFinite(amount)) return "";
  const negative = amount < 0;
  const abs = Math.abs(amount);
  const minor = Math.round(abs * 100);
  let whole = Math.floor(minor / 100);
  const cents = minor % 100;
  const parts: string[] = [];
  const scales: [number, string][] = [
    [1e12, "Trillion"],
    [1e9, "Billion"],
    [1e6, "Million"],
    [1e3, "Thousand"],
  ];
  for (const [size, name] of scales) {
    const n = Math.floor(whole / size);
    if (n) parts.push(`${belowThousand(n)} ${name}`);
    whole %= size;
  }
  if (whole) parts.push(belowThousand(whole));
  let text = parts.join(" ") || (cents ? "" : "Zero");
  if (cents) text += `${text ? " and " : ""}${belowHundred(cents)} Cent${cents === 1 ? "" : "s"}`;
  return `${currency ? `${currency} ` : ""}${negative ? "Minus " : ""}${text} Only`;
}
