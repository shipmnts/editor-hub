import type { TableEdit } from "./grid";
import type { FormatOptions } from "./formats";
import { createContext, useContext, type CSSProperties, type ReactNode } from "react";
import { evaluateFormula, fieldLabels, formulaFunctions, formulaRefs } from "./formula";
import type { CmsComponentData, CmsPagePart, CmsPreviewUser, CmsValues } from "./types";
import {
  describeGroup,
  evaluateCondition,
  evaluateGroup,
  formatFormulaResult,
  converterFor,
  formulaKeys,
  BASE_CURRENCY_KEY,
  formatValue,
  RATES_KEY,
  hasConditions,
  isEmpty,
  lookup,
  PRINT_ON,
  splitTokens,
  variableLabel,
  type Condition,
  type NumberGrouping,
  type RenderMode,
  type RuleGroup,
  type Rules,
  type ValueFormat,
  type VariableIndex,
} from "./values";

// annex: this part of the table is its note in the body ("as per Annexure A") or the table on an annexure page.
// chunk: which column part of a too-wide table this is (see wideChunks in table.tsx).
export type TableSlice = {
  from: number;
  to: number;
  continued: boolean;
  continues: boolean;
  annex?: { letter: string; role: "note" | "in_place" | "annex"; first?: boolean };
  chunk?: number;
};

export type RenderState = {
  mode: RenderMode;
  values: CmsValues;
  index: VariableIndex;
  invalid: string[];
  user?: CmsPreviewUser;
  // The builder's "All fields" preview: nothing is hidden. Never set outside the builder.
  unrestricted?: boolean;
  parts: { headers: CmsPagePart[]; footers: CmsPagePart[] };
  // design: the user's page (pages.ts) this printed page belongs to.
  page?: { number: number; total: number; design?: number };
  slices?: Record<string, TableSlice>;
  // Inside the paginated preview the pager places headers, footers, bands and pinned items itself.
  paginated?: boolean;
  content?: CmsComponentData[];
  guides?: boolean;
  // Letter head picked at print time; overrides the template's header part.
  letterHead?: string;
  // The page's width between the margins and its base text size, for tables that shrink to fit.
  printable_mm?: number;
  base_pt?: number;
  // Uploaded images by asset id.
  assets?: Record<string, string>;
  grouping?: NumberGrouping;
  // Required record fields; an empty one shows in orange in the preview.
  required?: string[];
};

// Set by the builder's canvas: lets a block take clicks on its own parts (a table's cells), which Puck otherwise
// keeps for selecting and dragging the block.
export type CanvasApi = {
  // Lets the element's children take clicks (table cells); drag still moves the block.
  attach: (el: HTMLElement) => (() => void) | undefined;
  // For handles and menus: clicks and drags stay with the element and never move the block.
  attachHandle: (el: HTMLElement) => (() => void) | undefined;
  select: (id: string) => void;
  // One undo step each.
  editTable: (tableId: string, edit: TableEdit) => void;
  patchProps: (id: string, patch: Record<string, unknown>) => void;
  // A change worked out from the block's saved props (on the canvas a slot is a render function, not its blocks).
  editProps: (id: string, edit: (props: Record<string, unknown>) => Record<string, unknown> | null) => void;
  // A new block (with its defaults) in a slot of the block `ownerId`, selected; returns its id.
  insertIn: (ownerId: string, slot: string, index: number, type: string, props?: Record<string, unknown>) => string | undefined;
  // A new block right after the block `id`, in the same place (page, Header, Footer or column), selected.
  insertAfter: (id: string, type: string, props?: Record<string, unknown>) => string | undefined;
};
export const CanvasContext = createContext<CanvasApi | null>(null);

export const EMPTY_PARTS = { headers: [] as CmsPagePart[], footers: [] as CmsPagePart[] };

export const RenderContext = createContext<RenderState>({
  mode: "names",
  values: {},
  index: {},
  invalid: [],
  parts: EMPTY_PARTS,
});

export const useRenderState = () => useContext(RenderContext);

export type Size = "S" | "M" | "L" | "XL";
export type Align = "left" | "center" | "right";
export type BlockStyle = {
  size?: Size;
  // A text size in CSS px set with the builder's slider; wins over size.
  size_px?: number;
  bold?: boolean;
  align?: Align;
  color?: string;
  fill?: string;
  border?: "none" | "box" | "top" | "bottom";
  padding_mm?: number;
  space_after_mm?: number;
  keep_together?: boolean;
};

export const SIZE_EM: Record<Size, number> = { S: 0.85, M: 1, L: 1.3, XL: 1.75 };

export function fontSizeCss(size?: Size, sizePx?: number): string | undefined {
  if (sizePx && sizePx > 0) return `${sizePx}px`;
  return size ? `${SIZE_EM[size]}em` : undefined;
}

export function styleCss(style: BlockStyle = {}): CSSProperties {
  const css: CSSProperties = {};
  const fontSize = fontSizeCss(style.size, style.size_px);
  if (fontSize) css.fontSize = fontSize;
  if (style.bold) css.fontWeight = 600;
  if (style.align) css.textAlign = style.align;
  if (style.color) css.color = style.color;
  if (style.fill) css.background = style.fill;
  if (style.padding_mm) css.padding = `${style.padding_mm}mm`;
  if (style.space_after_mm !== undefined) css.marginBottom = `${style.space_after_mm}mm`;
  if (style.border === "box") css.border = "0.6pt solid #333";
  if (style.border === "top") css.borderTop = "0.6pt solid #333";
  if (style.border === "bottom") css.borderBottom = "0.6pt solid #333";
  if (style.keep_together) css.breakInside = "avoid";
  return css;
}

// The one permission check. A caller that passes no user gets nothing restricted; only the builder's "All fields" view
// is unrestricted.
export const holds = (state: RenderState, permission?: string): boolean =>
  !permission || state.mode === "names" || !!state.unrestricted || !!state.user?.permissions.includes(permission);

// A list's permission covers its count, the fields of its items and the lists inside them.
export function canSee(state: RenderState, key: string | undefined): boolean {
  let at = key && !state.index[key] && key.endsWith(".count") ? key.slice(0, -".count".length) : key;
  for (const seen = new Set<string>(); at && !seen.has(at); at = state.index[at]?.listKey) {
    if (!holds(state, state.index[at]?.permission)) return false;
    seen.add(at);
  }
  return true;
}

// formatValue for a printed field: a unit, currency, conversion target or exchange rate the user cannot see is left out,
// and an amount whose conversion needs one prints unconverted.
export function formatVisible(state: RenderState, raw: unknown, key: string | undefined, format?: ValueFormat, values: CmsValues = state.values, item?: CmsValues, options?: FormatOptions): string {
  const hidden = (k?: string) => !!k && !canSee(state, k);
  let variable = key ? state.index[key] : undefined;
  let opts = options;
  const noCurrency = hidden(variable?.currency_key);
  if (variable && (noCurrency || hidden(variable.unit_key)))
    variable = { ...variable, currency_key: noCurrency ? undefined : variable.currency_key, unit_key: hidden(variable.unit_key) ? undefined : variable.unit_key };
  if (opts?.convert && (noCurrency || [opts.convert.to_key, RATES_KEY, BASE_CURRENCY_KEY].some(hidden))) opts = { ...opts, convert: undefined };
  if (hidden(opts?.unit_to_key)) opts = { ...opts, unit_to_key: undefined };
  return formatValue(raw, variable, format, values, item, opts);
}

export const canSeeFormula = (state: RenderState, expr: string) => formulaKeys(expr).every((k) => canSee(state, k));

export const groupHolds = (state: RenderState, group?: RuleGroup, item?: CmsValues) => evaluateGroup(group, state.values, item, (k) => canSee(state, k));
export const conditionHolds = (state: RenderState, cond: Condition) => evaluateCondition(cond, state.values, undefined, (k) => canSee(state, k));

// Whether a block prints: its rule, its permission, and a field the user cannot see when it is set to hide. Its
// "otherwise" text is part of the block: a user without the permission sees neither.
export function blockShows(state: RenderState, rules: Rules | undefined, usedKeys: string[]) {
  const ruleOk = state.mode === "names" || groupHolds(state, rules?.show_when);
  const permissionOk = holds(state, rules?.permission);
  const hiddenField = rules?.if_cant_see === "hide" && usedKeys.some((k) => !canSee(state, k));
  return { ruleOk, visible: ruleOk && permissionOk && !hiddenField, otherwise: !ruleOk && permissionOk ? rules?.otherwise : undefined };
}

export function Chip({ k }: { k: string }) {
  const { index, invalid } = useRenderState();
  const cls = `cms-chip${index[k] ? "" : " cms-chip--unknown"}${invalid.includes(k) ? " cms-chip--invalid" : ""}`;
  return (
    <span className={cls} title={variableLabel(index, k)}>
      {index[k]?.label ?? k}
    </span>
  );
}

export function listOf(index: VariableIndex) {
  return (key: string) => index[key]?.listKey;
}

export function FormulaChip({ expr }: { expr: string }) {
  const { index } = useRenderState();
  const pretty = fieldLabels(expr, (k) => index[k]?.label);
  return (
    <span className="cms-chip cms-chip--formula" title={`= ${expr}`}>
      = {pretty}
    </span>
  );
}

export function TokenText({
  text,
  item,
  format,
  options,
  mask = "mask",
  values: scope,
}: {
  text: string;
  item?: CmsValues;
  format?: ValueFormat;
  // Decimals, zero, case and currency conversion, applied after the format.
  options?: FormatOptions;
  mask?: Rules["if_cant_see"];
  // Values to use instead of the record's, e.g. a group's items for the totals after that group.
  values?: CmsValues;
}) {
  const state = useRenderState();
  const { mode, index } = state;
  const values = scope ?? state.values;
  return (
    <>
      {splitTokens(text || "").map((part, i) => {
        if (part.kind === "text") return <span key={i}>{part.text}</span>;
        if (part.kind === "formula") {
          if (mode === "names") return <FormulaChip key={i} expr={part.expr} />;
          if (!canSeeFormula(state, part.expr)) return <span key={i}>{mask === "blank" ? "" : "Ø"}</span>;
          const { value, error } = evaluateFormula(part.expr, { values, item, listOf: listOf(index), convert: converterFor(values), grouping: state.grouping });
          if (error) return <span key={i}>#ERR</span>;
          // A total or difference of amounts prints as an amount (currency, two decimals) like the fields it adds up.
          const refs = formulaRefs(part.expr);
          const fns = formulaFunctions(part.expr);
          if (typeof value === "number" && refs.length && refs.every((k) => index[k]?.type === "amount") && !["count", "words", "days_between", "upper", "convert"].some((f) => fns.includes(f)))
            return <span key={i}>{formatVisible(state, value, refs[0], format, values, item, options)}</span>;
          // A number with its own format or options (decimals, how zero prints) uses them; otherwise the plain default.
          if (typeof value === "number" && ((format && format !== "auto") || (options && Object.keys(options).length)))
            return <span key={i}>{formatVisible(state, value, undefined, format && format !== "auto" ? format : state.grouping === "international" ? "number_intl" : "number", values, item, options)}</span>;
          return <span key={i}>{formatFormulaResult(value, state.grouping)}</span>;
        }
        if (mode === "names") return <Chip key={i} k={part.key} />;
        if (!canSee(state, part.key)) return <span key={i}>{mask === "blank" ? "" : "Ø"}</span>;
        const raw = lookup(values, part.key, item);
        if (isEmpty(raw) && state.required?.includes(part.key))
          return (
            <span key={i} className="cms-missing" title="Required: fill it on the record before printing">
              {index[part.key]?.label ?? part.key}
            </span>
          );
        return <span key={i}>{formatVisible(state, raw, part.key, format, values, item, options)}</span>;
      })}
    </>
  );
}

// Text with empty lines removed: a line whose fields are all empty does not print. A field the user cannot see counts
// as filled, so a missing line never tells that it is empty.
export function linesWithValues(state: RenderState, text: string, values: CmsValues = state.values, item?: CmsValues): string {
  return text
    .split("\n")
    .filter((line) => {
      const parts = splitTokens(line);
      const fields = parts.filter((p) => p.kind === "token");
      if (!fields.length) return true;
      return fields.some((p) => {
        const key = (p as { key: string }).key;
        if (!canSee(state, key)) return true;
        const v = lookup(values, key, item);
        return v !== undefined && v !== null && v !== "";
      });
    })
    .join("\n");
}

export function Block({
  rules,
  style,
  editing,
  usedKeys = [],
  children,
  className = "",
  as = "div",
}: {
  rules?: Rules;
  style?: BlockStyle;
  editing: boolean;
  usedKeys?: string[];
  children: ReactNode;
  className?: string;
  as?: "div" | "span";
}) {
  const state = useRenderState();
  const { index, invalid } = state;
  const conditional = hasConditions(rules?.show_when);
  const { ruleOk, visible, otherwise } = blockShows(state, rules, usedKeys);
  const usesInvalid = usedKeys.some((k) => invalid.includes(k));
  const printOn = rules?.print_on && rules.print_on !== "once" ? PRINT_ON.find((p) => p.value === rules.print_on)?.label : null;

  if (!visible && !editing) {
    if (otherwise) return <div className={`cms-block ${className}`}>{otherwise}</div>;
    return null;
  }
  const cls = ["cms-block", className, !visible ? "cms-block--hidden" : "", usesInvalid ? "cms-block--invalid" : ""].filter(Boolean).join(" ");
  const Tag = as;
  return (
    <Tag className={cls} style={styleCss(style)}>
      {editing && (conditional || printOn || rules?.permission) && (
        <span className="cms-block__rules">
          {conditional && (
            <span className="cms-block__rule">
              {ruleOk ? "Only when " : "Hidden: "}
              {describeGroup(rules!.show_when!, index)}
            </span>
          )}
          {printOn && (
            <span className="cms-block__rule cms-block__rule--page" data-on={rules?.print_on}>
              {printOn}
            </span>
          )}
          {rules?.permission && <span className="cms-block__rule cms-block__rule--perm">Needs {rules.permission}</span>}
        </span>
      )}
      {!ruleOk && editing && rules?.otherwise ? <span className="cms-block__otherwise">Otherwise: {rules.otherwise}</span> : null}
      {children}
    </Tag>
  );
}
