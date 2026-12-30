import { amountInWordsIntl, evaluateFormula, formulaFunctions, formulaRefs, groupingLocale, hasOwn, type NumberGrouping } from "./formula";
import { applyCase, BASE_CURRENCY_KEY, convertAmount, convertUnit, DATE_STYLES, formatDate, formatNumber, joinList, RATES_KEY, ratesFrom, roundMoney, unitOf, zeroText, type DateStyle, type FormatOptions } from "./formats";
import type { CmsComponentData, CmsDesignContent, CmsPrintOption, CmsValues, CmsVariable, CmsVariableGroup } from "./types";

export type VariableEntry = CmsVariable & { groupLabel: string; listKey?: string };
export type VariableIndex = Record<string, VariableEntry>;

export type RenderMode = "names" | "values";

export type ConditionOp = "is" | "is_not" | "in" | "is_empty" | "is_not_empty" | "greater_than" | "less_than" | "is_true" | "is_false";
export type Condition = { key: string; op: ConditionOp; value?: string };
export type RuleGroup = { match: "all" | "any"; rules: Condition[] };
export type PrintOn = "once" | "every" | "first" | "not_first" | "last";
export type Rules = {
  show_when?: RuleGroup;
  print_on?: PrintOn;
  // Pages the block prints on (pages.ts); absent = every page ("Apply to all pages").
  pages?: number[];
  permission?: string;
  if_cant_see?: "hide" | "mask" | "blank";
  otherwise?: string;
};

export const CONDITION_OPS: { value: ConditionOp; label: string; needsValue: boolean }[] = [
  { value: "is", label: "is", needsValue: true },
  { value: "is_not", label: "is not", needsValue: true },
  { value: "in", label: "is one of (a, b)", needsValue: true },
  { value: "is_empty", label: "is empty", needsValue: false },
  { value: "is_not_empty", label: "has a value", needsValue: false },
  { value: "greater_than", label: "is more than", needsValue: true },
  { value: "less_than", label: "is less than", needsValue: true },
  { value: "is_true", label: "is Yes", needsValue: false },
  { value: "is_false", label: "is No", needsValue: false },
];

export const PRINT_ON: { value: PrintOn; label: string }[] = [
  { value: "once", label: "Once, where it is placed" },
  { value: "every", label: "Every page (repeats at the top)" },
  { value: "first", label: "First page only" },
  { value: "not_first", label: "Pages 2 onwards (top)" },
  { value: "last", label: "Last page only (bottom)" },
];

const TOKEN = /\{(=[^{}]+|[^{}\s]+)\}/g;
export const OPTION_PREFIX = "option.";
export const TYPE_QUANTITY = ["Container type", "Quantity"];

export function buildIndex(groups: CmsVariableGroup[], system: CmsVariable[] = [], printOptions: CmsPrintOption[] = []): VariableIndex {
  const index: VariableIndex = {};
  const add = (v: CmsVariable, groupLabel: string, listKey?: string) => {
    index[v.key] = { ...v, groupLabel, listKey };
    if (v.type === "list") (v.fields || []).forEach((f) => add(f, `${groupLabel} › ${v.label}`, v.key));
  };
  groups.forEach((g) => g.variables.forEach((v) => add(v, g.label)));
  system.forEach((v) => add(v, "Document"));
  optionVariables(printOptions).forEach((v) => add(v, "Print options"));
  return index;
}

// Print options become variables named option.<id>, so text, rules and tables can use them.
export function optionVariables(options: CmsPrintOption[]): CmsVariable[] {
  return options.map((o) => {
    const key = `${OPTION_PREFIX}${o.id}`;
    if (o.type === "table_input" || o.type === "type_quantity")
      return {
        key,
        label: o.label,
        type: "list" as const,
        origin: "print_form" as const,
        fields: (o.type === "type_quantity" ? TYPE_QUANTITY : o.columns || []).map((c, i) => ({ key: `${key}.c${i + 1}`, label: c, type: "text" as const, example: `${c} 1` })),
      };
    return {
      key,
      label: o.label,
      type: o.type === "yes_no" || o.type === "landscape" ? ("boolean" as const) : o.multiline ? ("multiline" as const) : ("text" as const),
      origin: "print_form" as const,
      example: o.default,
    };
  });
}

export function optionDefaults(options: CmsPrintOption[]): Record<string, unknown> {
  return Object.fromEntries(
    options.map((o) => [
      o.id,
      o.default ?? (o.type === "yes_no" || o.type === "landscape" ? false : ["table_input", "type_quantity", "record_picker"].includes(o.type) ? [] : ""),
    ])
  );
}

export function exampleValues(index: VariableIndex): CmsValues {
  const values: CmsValues = {};
  Object.values(index).forEach((v) => {
    if (v.listKey) return;
    if (v.type === "list") {
      const item: CmsValues = {};
      (v.fields || []).forEach((f) => (item[f.key] = f.example));
      values[v.key] = [item, { ...item }];
    } else if (v.example !== undefined) {
      values[v.key] = v.example;
    }
  });
  return values;
}

export const variableLabel = (index: VariableIndex, key: string) =>
  index[key] ? `${index[key].groupLabel} › ${index[key].label}` : key;

export const isEmpty = (v: unknown) => v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);

export function lookup(values: CmsValues, key: string, item?: CmsValues): unknown {
  if (item && hasOwn(item, key)) return item[key];
  if (hasOwn(values, key)) return values[key];
  if (key.endsWith(".count")) {
    const list = values[key.slice(0, -6)];
    return Array.isArray(list) ? list.length : 0;
  }
  return undefined;
}

export type ValueFormat =
  | "auto"
  | DateStyle
  | "number"
  | "number_intl"
  | "number_plain"
  | "amount"
  | "amount_intl"
  | "amount_no_code"
  | "amount_intl_no_code"
  | "words"
  | "words_intl"
  | "upper"
  | "lower"
  | "title";

export const VALUE_FORMATS: { value: ValueFormat; label: string }[] = [
  { value: "auto", label: "Default for the field type" },
  { value: "date", label: "Date · 02-Nov-2026" },
  { value: "date_ordinal", label: "Date · 2nd Nov, 2026" },
  { value: "date_numeric", label: "Date · 02-11-2026" },
  { value: "date_slash", label: "Date · 02/11/2026" },
  { value: "date_long", label: "Date · 02 November 2026" },
  { value: "date_us", label: "Date · Nov 02, 2026" },
  { value: "date_iso", label: "Date · 2026-11-02" },
  { value: "datetime", label: "Date and time · 02-Nov-2026 18:00" },
  { value: "time", label: "Time · 18:00" },
  { value: "number", label: "Number · 1,23,456.5 (Indian)" },
  { value: "number_intl", label: "Number · 123,456.5 (international)" },
  { value: "number_plain", label: "Number · 123456.5 (no commas)" },
  { value: "amount", label: "Amount · INR 1,23,456.00" },
  { value: "amount_intl", label: "Amount · USD 123,456.00" },
  { value: "amount_no_code", label: "Amount · 1,23,456.00 (no currency)" },
  { value: "amount_intl_no_code", label: "Amount · 123,456.00 (no currency)" },
  { value: "words", label: "Amount in words (Indian: lakh, crore, paise)" },
  { value: "words_intl", label: "Amount in words (international: million, cents)" },
  { value: "upper", label: "UPPER CASE" },
  { value: "lower", label: "lower case" },
  { value: "title", label: "Title Case" },
];

// The print date the host gives with the values, in the tenant's time zone; {today} prints it.
export const PRINTED_ON_KEY = "document.printed_on";

// The company's exchange rates in the record: a list of { currency, to_base } with the company currency as the base.
export { BASE_CURRENCY_KEY, RATES_KEY };
export const ratesOf = (values: CmsValues) => ratesFrom(values[RATES_KEY], values[BASE_CURRENCY_KEY]);
// For convert() in formulas: amounts converted with the record's rates.
export const converterFor = (values: CmsValues) => (amount: number, from: string, to: string) => convertAmount(amount, from, to, ratesOf(values));

export function formatValue(
  raw: unknown,
  variable: VariableEntry | undefined,
  format: ValueFormat = "auto",
  values: CmsValues = {},
  item?: CmsValues,
  opts: FormatOptions = {}
): string {
  // "If empty, print …" is for a missing value only; a zero set to print blank stays blank.
  if (isEmpty(raw)) return opts.empty_text ?? "";
  const text = formatOne(raw, variable, format, values, item, opts);
  return opts.new_line_after && text ? `${text}\n` : text;
}

function formatOne(raw: unknown, variable: VariableEntry | undefined, format: ValueFormat, values: CmsValues, item: CmsValues | undefined, opts: FormatOptions): string {
  if (isEmpty(raw)) return "";
  const asText = (x: unknown) => (x && typeof x === "object" ? Object.values(x as object).filter((v) => !isEmpty(v)).join(" ") : String(x));
  if (Array.isArray(raw)) return applyCase(joinList(raw.map(asText), opts), opts.case);
  if (typeof raw === "object") return "";
  if (opts.as_text) return applyCase(String(raw), opts.case);
  const type = variable?.type;
  const effective: ValueFormat =
    format !== "auto"
      ? format
      : type === "date"
      ? "date"
      : type === "datetime"
      ? "datetime"
      : type === "amount"
      ? "amount"
      : type === "number" || type === "percentage"
      ? "number"
      : "auto";
  let unit = variable?.unit_key ? lookup(values, variable.unit_key, item) : undefined;
  let rawValue = raw;
  // Weight and volume in another unit (kg / lb / mt, cbm / cft) when the value carries its unit; the target unit is
  // fixed or read from a field or print option.
  const unitTo = opts.unit_to ?? (opts.unit_to_key ? unitOf(lookup(values, opts.unit_to_key, item)) : undefined);
  if (unitTo && unit !== undefined) {
    const converted = convertUnit(Number(raw), unit, unitTo);
    if (converted && !Number.isNaN(Number(raw))) {
      rawValue = converted.value;
      unit = converted.unit;
    }
  }
  const withUnit = (s: string) => (unit ? `${s} ${unit}` : s);
  const numeric = typeof raw === "number" || (typeof raw === "string" && raw.trim() !== "" && !Number.isNaN(Number(raw)));
  if (numeric && Number(raw) === 0 && opts.zero && opts.zero !== "show") return zeroText(opts) ?? "";
  const dec = Number.isInteger(opts.decimals) ? Math.min(20, Math.max(0, opts.decimals!)) : undefined;
  const out = (() => {
    switch (effective) {
      case "number":
      case "number_intl":
      case "number_plain": {
        const locale = effective === "number" ? "en-IN" : "en-US";
        const text = formatNumber(rawValue, dec ?? 0, dec ?? 3, locale, effective !== "number_plain");
        return withUnit(text) + (type === "percentage" ? "%" : "");
      }
      case "amount":
      case "amount_intl":
      case "amount_no_code":
      case "amount_intl_no_code": {
        const indian = effective === "amount" || effective === "amount_no_code";
        const showCode = effective === "amount" || effective === "amount_intl";
        let code = variable?.currency_key ? String(lookup(values, variable.currency_key, item) ?? "") : "";
        let n = Number(raw);
        let original = "";
        const target = opts.convert ? String(opts.convert.to_key ? lookup(values, opts.convert.to_key, item) ?? "" : opts.convert.to ?? "") : "";
        if (target && !Number.isNaN(n)) {
          const from = code || String(values[BASE_CURRENCY_KEY] ?? "");
          const converted = convertAmount(n, from, target, ratesOf(values));
          // With no rate the amount prints unconverted, never a wrong number.
          if (converted !== null && from !== target) {
            if (opts.convert?.show_original) original = ` (${from} ${formatNumber(roundMoney(n, dec ?? 2), dec ?? 2, dec ?? 2, indian ? "en-IN" : "en-US")})`;
            n = converted;
            code = target;
          }
        }
        const text = formatNumber(Number.isNaN(n) ? raw : roundMoney(n, dec ?? 2), dec ?? 2, dec ?? 2, indian ? "en-IN" : "en-US");
        return `${showCode && code ? `${code} ` : ""}${text}${original}`;
      }
      case "words":
        return evaluateFormula("words(x)", { values: { x: raw }, listOf: () => undefined }).value as string;
      case "words_intl": {
        const code = variable?.currency_key ? String(lookup(values, variable.currency_key, item) ?? "") : "";
        return amountInWordsIntl(Number(raw), code);
      }
      case "upper":
      case "lower":
      case "title":
        return applyCase(String(raw), effective);
      default:
        if ((DATE_STYLES as string[]).includes(effective)) return formatDate(raw, effective as DateStyle);
        if (type === "boolean") return raw === true || ["true", "yes", "1"].includes(String(raw).toLowerCase()) ? "Yes" : "No";
        return String(raw);
    }
  })();
  return applyCase(out, opts.case);
}

export type { NumberGrouping };

export function formatFormulaResult(value: unknown, grouping: NumberGrouping = "indian"): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return value.toLocaleString(groupingLocale(grouping), { maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(value) ? 0 : 2 });
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
}

export type TextPart = { kind: "text"; text: string } | { kind: "token"; key: string } | { kind: "formula"; expr: string };

export function splitTokens(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let last = 0;
  for (const m of text.matchAll(TOKEN)) {
    if (m.index! > last) parts.push({ kind: "text", text: text.slice(last, m.index) });
    parts.push(m[1].startsWith("=") ? { kind: "formula", expr: m[1].slice(1) } : { kind: "token", key: m[1] });
    last = m.index! + m[0].length;
  }
  if (last < text.length) parts.push({ kind: "text", text: text.slice(last) });
  return parts;
}

// canRead: a rule reads a field the user cannot see as empty, or what prints would tell its value.
type CanRead = (key: string) => boolean;

export function evaluateCondition(cond: Condition, values: CmsValues, item?: CmsValues, canRead: CanRead = () => true): boolean {
  if (!cond.key) return true;
  const v = canRead(cond.key) ? lookup(values, cond.key, item) : undefined;
  const s = isEmpty(v) ? "" : String(v);
  const target = cond.value ?? "";
  switch (cond.op) {
    case "is":
      return s.toLowerCase() === target.toLowerCase();
    case "is_not":
      return s.toLowerCase() !== target.toLowerCase();
    case "in":
      return target
        .split(",")
        .map((x) => x.trim().toLowerCase())
        .includes(s.toLowerCase());
    case "is_empty":
      return isEmpty(v);
    case "is_not_empty":
      return !isEmpty(v);
    // A missing or non-numeric value is neither more nor less than anything (an empty value is not 0).
    case "greater_than":
      return s.trim() !== "" && !Number.isNaN(Number(v)) && Number(v) > Number(target);
    case "less_than":
      return s.trim() !== "" && !Number.isNaN(Number(v)) && Number(v) < Number(target);
    case "is_true":
      return v === true || s === "true" || s.toLowerCase() === "yes";
    case "is_false":
      return !(v === true || s === "true" || s.toLowerCase() === "yes");
    default:
      return false;
  }
}

export function evaluateGroup(group: RuleGroup | undefined, values: CmsValues, item?: CmsValues, canRead?: CanRead): boolean {
  const rules = (group?.rules || []).filter((r) => r.key);
  if (!rules.length) return true;
  return group!.match === "any" ? rules.some((r) => evaluateCondition(r, values, item, canRead)) : rules.every((r) => evaluateCondition(r, values, item, canRead));
}

export const hasConditions = (group?: RuleGroup) => !!group?.rules?.some((r) => r.key);

export function describeGroup(group: RuleGroup, index: VariableIndex): string {
  const word = group.match === "any" ? " or " : " and ";
  return group.rules
    .filter((r) => r.key)
    .map((r) => {
      const op = CONDITION_OPS.find((o) => o.value === r.op);
      return `${index[r.key]?.label ?? r.key} ${op?.label ?? r.op}${op?.needsValue ? ` ${r.value ?? ""}` : ""}`;
    })
    .join(word);
}

// Every field a formula reads: the ones it names, and the exchange rates when it converts.
export const formulaKeys = (expr: string): string[] => [...formulaRefs(expr), ...(formulaFunctions(expr).includes("convert") ? [RATES_KEY, BASE_CURRENCY_KEY] : [])];

function keysIn(value: unknown, into: Set<string>) {
  if (typeof value === "string") {
    for (const m of value.matchAll(TOKEN)) {
      if (m[1].startsWith("=")) {
        formulaKeys(m[1].slice(1)).forEach((k) => into.add(k));
      } else into.add(m[1]);
    }
  } else if (Array.isArray(value)) {
    value.forEach((v) => keysIn(v, into));
  } else if (value && typeof value === "object") {
    // {today} in a page number block, also one inside a header, footer or column, prints the host's print date.
    const block = value as { type?: unknown; props?: { text?: unknown } };
    if (block.type === "PageNo" && String(block.props?.text ?? "").includes("{today}")) into.add(PRINTED_ON_KEY);
    Object.entries(value).forEach(([k, v]) => {
      // A merge's covered cells are not printed, so their text uses no variables.
      if (k === "covered_text") return;
      // Converting a currency reads the company's rates and base currency.
      if (k === "convert" && v && typeof v === "object") [RATES_KEY, BASE_CURRENCY_KEY].forEach((x) => into.add(x));
      if (["key", "value_key", "text_key", "repeat_list", "image_key", "logo_key", "sub_list", "stops_list", "sort_by", "group_by", "to_key", "unit_to_key", "carry_field"].includes(k) && typeof v === "string" && v) into.add(v);
      else keysIn(v, into);
    });
  }
}

export function componentVariables(component: CmsComponentData): string[] {
  const keys = new Set<string>();
  keysIn(component, keys);
  return [...keys];
}

export function variablesUsed(content: CmsDesignContent): string[] {
  const keys = new Set<string>();
  const add = (c: CmsComponentData) => componentVariables(c).forEach((k) => keys.add(k));
  content.content.forEach(add);
  Object.values(content.zones || {}).forEach((zone) => zone.forEach(add));
  // Required fields are checked before printing even when no block prints them.
  const required = (content.root?.props as { required_keys?: unknown } | undefined)?.required_keys;
  if (Array.isArray(required)) required.forEach((k) => typeof k === "string" && k && keys.add(k));
  return [...keys].filter((k) => !k.startsWith(OPTION_PREFIX)).sort();
}

export function isNotApplicable(v: CmsVariable, facts: Record<string, string[]> = {}): boolean {
  if (v.status === "not_applicable") return true;
  return Object.entries(v.applies_to || {}).some(([fact, allowed]) => {
    const wanted = facts[fact];
    return !!wanted?.length && !!allowed.length && !wanted.some((w) => allowed.includes(w));
  });
}

// Splits the catalogue into what can apply to the template's filters and what cannot (a list that cannot apply
// takes its fields with it).
export function splitApplicable(groups: CmsVariableGroup[], facts: Record<string, string[]> = {}) {
  const hidden: CmsVariableGroup[] = [];
  const keys: string[] = [];
  const collect = (v: CmsVariable) => {
    keys.push(v.key);
    (v.fields || []).forEach(collect);
  };
  const prune = (vars: CmsVariable[]): CmsVariable[] =>
    vars.flatMap((v) => {
      if (isNotApplicable(v, facts)) {
        collect(v);
        return [];
      }
      return [v.fields ? { ...v, fields: prune(v.fields) } : v];
    });
  const usable = groups.map((g) => {
    const variables = prune(g.variables);
    const out = g.variables.filter((v) => isNotApplicable(v, facts));
    if (out.length) hidden.push({ ...g, variables: out });
    return { ...g, variables };
  });
  return { usable: usable.filter((g) => g.variables.length), hidden, keys };
}

// A value prints with its currency or unit, and a field inside a list needs that list, so the record must
// return those keys too even when the design never prints them on their own.
export function withDependencies(keys: string[], index: VariableIndex): string[] {
  const all = new Set(keys);
  keys.forEach((k) => {
    const v = index[k];
    if (!v) return;
    if (v.currency_key) all.add(v.currency_key);
    if (v.unit_key) all.add(v.unit_key);
    if (v.listKey) all.add(v.listKey);
  });
  return [...all].filter((k) => !k.startsWith(OPTION_PREFIX)).sort();
}

export function optionUsage(content: CmsDesignContent, optionId: string): string[] {
  const key = `${OPTION_PREFIX}${optionId}`;
  return content.content.filter((c) => componentVariables(c).some((k) => k === key || k.startsWith(`${key}.`))).map((c) => c.props.id);
}

// The values a document prints with: the record's values plus each print option (option.<id>), the chosen value or
// its default. A record picker also narrows its list to the items picked (by position in the list).
export function applyPrintOptions(base: CmsValues, options: CmsPrintOption[], chosen: Record<string, unknown>): CmsValues {
  const values: CmsValues = { ...base };
  Object.entries(chosen).forEach(([id, v]) => (values[`${OPTION_PREFIX}${id}`] = v));
  options.forEach((o) => (values[`${OPTION_PREFIX}${o.id}`] = chosen[o.id] ?? o.default));
  // Picks are positions in the whole list (the record's, or one typed in another option); several pickers on one list
  // keep the items each of them picked.
  const picks: Record<string, number[][]> = {};
  options.forEach((o) => {
    const v = values[`${OPTION_PREFIX}${o.id}`];
    if (o.type === "record_picker" && o.source && Array.isArray(v) && v.length && Array.isArray(values[o.source])) (picks[o.source] ??= []).push(v as number[]);
  });
  Object.entries(picks).forEach(([source, sets]) => {
    values[source] = (values[source] as CmsValues[]).filter((_, i) => sets.every((set) => set.includes(i)));
  });
  return values;
}
