import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { cellFocus } from "./cellFocus";
import { createPortal } from "react-dom";
import type { CmsLetterheadPreset, CmsPagePart, CmsPreviewUser, CmsPrintOption, CmsPrintOptionType, CmsVariable, CmsVariableGroup } from "./types";
import { exitOnKey, exitOnQueryChange, typedBrace, type FieldSearchExit } from "./fieldSearch";
import { cellPreview, deleteColumn, deleteRow, insertColumn, insertRow, setSpan, shiftColumns, shiftRowIndexes, spanCells, styleRange, type GridRowIndexes } from "./grid";
import type { CellStyle, GridColumn, TableGrid } from "./table";
import { useUi } from "./ui";
import { CONDITION_OPS, PRINT_ON, TYPE_QUANTITY, VALUE_FORMATS, type Condition, type RuleGroup, type Rules, type ValueFormat, type VariableIndex } from "./values";
import { DEFAULT_LIST_MORE, type FormatOptions, type ListJoin } from "./formats";
import { checkImageFile, type CmsAsset } from "./assets";
import { lineFormat, setAlign, setList, toggleMark, type Edit, type Mark, type RichAlign } from "./rich";
import { SIZE_EM, type Size } from "./render";
import { fromPx, PX_PER, toPx, type StoredUnit } from "./units";

export type FieldsState = {
  groups: CmsVariableGroup[];
  system: CmsVariable[];
  index: VariableIndex;
  readOnly: boolean;
  users: CmsPreviewUser[];
  parts: { headers: CmsPagePart[]; footers: CmsPagePart[] };
  letterheads: { company?: CmsLetterheadPreset; branch?: CmsLetterheadPreset };
  // Catalogue fields the template's filters rule out; offered only behind "Show not applicable".
  hidden?: CmsVariableGroup[];
  // Fields the design uses that the template's filters rule out.
  naUsed?: string[];
  // Uploaded images and the upload call (absent when the host has no asset store).
  assets?: CmsAsset[];
  upload?: (file: File) => Promise<CmsAsset>;
  // The template's base text size (pt), so a text size preset can be shown in px.
  basePt?: number;
};

export const FieldsContext = createContext<FieldsState>({
  groups: [],
  system: [],
  index: {},
  readOnly: false,
  users: [],
  parts: { headers: [], footers: [] },
  letterheads: {},
});

export const useFields = () => useContext(FieldsContext);

type Filter = (v: CmsVariable) => boolean;
type Option = { key: string; label: string; type: string };
type OptionGroup = { label: string; options: Option[] };
const scalar: Filter = (v) => v.type !== "list";

function optionGroups(groups: CmsVariableGroup[], system: CmsVariable[], filter: Filter, listKey?: string, itemsOnly = false): OptionGroup[] {
  const out: OptionGroup[] = [];
  if (listKey) {
    const all = groups.flatMap((g) => g.variables.flatMap((v) => [v, ...(v.fields || [])]));
    const list = all.find((v) => v.key === listKey);
    const fields = (list?.fields || []).flatMap((f) => (f.type === "list" ? [f, ...(f.fields || [])] : [f]));
    const usable = itemsOnly ? fields.filter((f) => f.type !== "list" && (filter === scalar || filter(f))) : fields.filter(filter);
    if (usable.length) out.push({ label: `Each ${list!.label}`, options: usable.map((f) => ({ key: f.key, label: f.label, type: f.type })) });
  }
  if (itemsOnly) return out;
  groups.forEach((g) => {
    const options = g.variables.filter(filter).map((v) => ({ key: v.key, label: v.label, type: v.type }));
    if (options.length) out.push({ label: g.label, options });
  });
  const sys = system.filter(filter).map((v) => ({ key: v.key, label: v.label, type: v.type }));
  if (sys.length) out.push({ label: "Document", options: sys });
  return out;
}

const matches = (o: Option, q: string) => {
  const s = q.trim().toLowerCase();
  return !s || o.label.toLowerCase().includes(s) || o.key.toLowerCase().includes(s);
};

export function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="cms-row">
      <div className="cms-row__label">{label}</div>
      <div className="cms-row__control">
        {children}
        {hint && <div className="cms-row__hint">{hint}</div>}
      </div>
    </div>
  );
}

export function Seg<T extends string | number | boolean>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  const { readOnly } = useFields();
  return (
    <div className="cms-seg" role="radiogroup">
      {options.map((o) => (
        <button key={String(o.value)} type="button" role="radio" aria-checked={o.value === value} className={o.value === value ? "is-on" : ""} disabled={readOnly} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  const { readOnly } = useFields();
  return (
    <label className="cms-toggle">
      <input type="checkbox" checked={!!checked} disabled={readOnly} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

export function TextInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  const { readOnly } = useFields();
  return <input className="cms-input" value={value ?? ""} placeholder={placeholder} readOnly={readOnly} onChange={(e) => onChange(e.target.value)} />;
}

export const parseList = (text: string) =>
  text
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

// A comma-separated list. It keeps the text as typed, so a comma or space just typed is not removed before the
// next item.
export function ListInput({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const { readOnly } = useFields();
  const [text, setText] = useState(() => value.join(", "));
  const joined = value.join("\n");
  useEffect(() => {
    if (parseList(text).join("\n") !== joined) setText(value.join(", "));
  }, [joined]);
  return (
    <input
      className="cms-input"
      value={text}
      readOnly={readOnly}
      onChange={(e) => {
        setText(e.target.value);
        onChange(parseList(e.target.value));
      }}
    />
  );
}


// Measures are stored in mm / pt and shown in px with a slider (see units.ts).
export { toPx };

function PxSlider({ px, lo, hi, label, onPx }: { px: number; lo: number; hi: number; label: string; onPx: (px: number) => void }) {
  const { readOnly } = useFields();
  const [draft, setDraft] = useState<string | null>(null);
  const clamp = (n: number) => Math.min(hi, Math.max(lo, Math.round(n)));
  return (
    <div className="cms-pxrange">
      <input type="range" className="cms-pxrange__slider" aria-label={label} min={lo} max={hi} step={1} value={clamp(px)} disabled={readOnly} onChange={(e) => onPx(clamp(Number(e.target.value)))} />
      <input
        className="cms-input cms-input--num cms-pxrange__num"
        type="number"
        aria-label={`${label} in px`}
        min={lo}
        max={hi}
        step={1}
        readOnly={readOnly}
        value={draft ?? String(clamp(px))}
        onChange={(e) => {
          setDraft(e.target.value);
          const n = Number(e.target.value);
          if (e.target.value !== "" && Number.isFinite(n) && n >= lo && n <= hi) onPx(Math.round(n));
        }}
        onBlur={() => setDraft(null)}
      />
      <span className="cms-pxrange__unit">px</span>
    </div>
  );
}

// A length kept in mm or pt, edited in px. min / max are in the stored unit.
export function PxRange({ value, unit, min, max, label = "Size", onChange }: { value: number; unit: StoredUnit; min: number; max: number; label?: string; onChange: (v: number) => void }) {
  const lo = Math.ceil(min * PX_PER[unit]);
  const hi = Math.floor(max * PX_PER[unit]);
  const px = Number.isFinite(value) ? toPx(value, unit) : lo;
  return <PxSlider px={px} lo={lo} hi={hi} label={label} onPx={(n) => (n === px ? undefined : onChange(Math.min(max, Math.max(min, fromPx(n, unit)))))} />;
}

export const TEXT_PX = { min: 6, max: 72 } as const;
const PRESETS: Size[] = ["S", "M", "L", "XL"];

// Text size: a px slider, plus the S / M / L / XL presets (relative to the template's base size) saved designs use.
export function TextSizeRange({ size, sizePx, onChange }: { size?: Size; sizePx?: number; onChange: (patch: { size?: Size; size_px?: number }) => void }) {
  const { readOnly, basePt } = useFields();
  const basePx = ((basePt ?? 9) * 96) / 72;
  const px = sizePx && sizePx > 0 ? sizePx : Math.round(SIZE_EM[size ?? "M"] * basePx);
  return (
    <div className="cms-textsize">
      <PxSlider px={px} lo={TEXT_PX.min} hi={TEXT_PX.max} label="Text size" onPx={(n) => onChange({ size: undefined, size_px: n })} />
      <div className="cms-seg cms-textsize__presets" role="radiogroup" aria-label="Text size presets">
        {PRESETS.map((p) => (
          <button
            key={p}
            type="button"
            role="radio"
            aria-checked={!sizePx && (size ?? "M") === p}
            className={!sizePx && (size ?? "M") === p ? "is-on" : ""}
            disabled={readOnly}
            title={`${Math.round(SIZE_EM[p] * basePx)} px`}
            onClick={() => onChange({ size: p === "M" ? undefined : p, size_px: undefined })}
          >
            {p}
          </button>
        ))}
      </div>
    </div>
  );
}

export function NumberInput({ value, onChange, min, max, step }: { value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number }) {
  const { readOnly } = useFields();
  return (
    <input
      className="cms-input cms-input--num"
      type="number"
      value={Number.isFinite(value) ? value : ""}
      min={min}
      max={max}
      step={step}
      readOnly={readOnly}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  );
}

export function Select<T extends string | number>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  const { readOnly } = useFields();
  const ui = useUi();
  return (
    <ui.Select
      value={String(value)}
      disabled={readOnly}
      options={options.map((o) => ({ value: String(o.value), label: o.label }))}
      onChange={(v) => {
        const o = options.find((x) => String(x.value) === v);
        if (o) onChange(o.value);
      }}
    />
  );
}

export function VariableSelect({
  value,
  onChange,
  filter = scalar,
  listKey,
  placeholder = "Pick a field",
  allowNone,
  itemsOnly,
}: {
  value: string;
  onChange: (key: string) => void;
  filter?: Filter;
  listKey?: string;
  placeholder?: string;
  allowNone?: boolean;
  itemsOnly?: boolean;
}) {
  const { groups, system, index, readOnly } = useFields();
  const ui = useUi();
  const [query, setQuery] = useState("");
  const all = useMemo(() => optionGroups(groups, system, filter, listKey, itemsOnly), [groups, system, filter, listKey, itemsOnly]);
  // A host Select searches by itself; the native one gets a search box above it.
  const nativeSearch = !ui.hostSelect && !readOnly && all.reduce((n, g) => n + g.options.length, 0) > 12;
  const shown = all.map((g) => ({ ...g, options: g.options.filter((o) => !nativeSearch || matches(o, query)) })).filter((g) => g.options.length);
  return (
    <div className="cms-vs">
      {nativeSearch && <input className="cms-input cms-vs__search" placeholder="Search fields" value={query} onChange={(e) => setQuery(e.target.value)} />}
      <ui.Select
        value={value || ""}
        disabled={readOnly}
        searchable
        placeholder={allowNone ? undefined : placeholder}
        onChange={onChange}
        options={[
          { value: "", label: allowNone ? "None" : placeholder },
          ...(value && !index[value] ? [{ value, label: `${value} (not in this catalogue)` }] : []),
          ...shown.map((g) => ({ label: g.label, options: g.options.map((o) => ({ value: o.key, label: o.label })) })),
        ]}
      />
    </div>
  );
}

// Typing "{" opens a field picker at the caret; picking inserts {key}.
function scrollParentBottom(el: HTMLElement): number {
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(p).overflowY)) return Math.min(p.getBoundingClientRect().bottom, window.innerHeight);
  }
  return window.innerHeight;
}

// anchor: show the list in a layer next to that element (in its own document, e.g. the canvas frame) instead of under
// the parent; attach marks the layer as part of the canvas tools so Puck leaves its clicks alone.
export function FieldPopover({
  listKey,
  onPick,
  onExit,
  onDismiss,
  anchor,
  attach,
}: {
  listKey?: string;
  onPick: (key: string) => void;
  onExit: (how: FieldSearchExit) => void;
  onDismiss: () => void;
  anchor?: HTMLElement | null;
  attach?: (el: HTMLElement) => (() => void) | undefined;
}) {
  const { groups, system } = useFields();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [up, setUp] = useState(false);
  const [place, setPlace] = useState<CSSProperties | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => (attach && box.current ? attach(box.current) : undefined), [attach]);
  // A floating list is hidden until placed, and hidden elements cannot take focus, so it is focused once shown.
  useEffect(() => {
    if (anchor && place) input.current?.focus();
  }, [anchor, !!place]);
  // Next to the anchor: below it, or above when there is no room below in its window.
  useLayoutEffect(() => {
    const el = box.current;
    if (!anchor || !el) return;
    const win = anchor.ownerDocument.defaultView;
    const r = anchor.getBoundingClientRect();
    const height = win?.innerHeight ?? 0;
    const openUp = height - r.bottom < el.offsetHeight + 8 && r.top > el.offsetHeight + 8;
    setPlace({
      position: "fixed",
      left: r.left,
      right: "auto",
      width: Math.max(r.width, 280),
      margin: 0,
      ...(openUp ? { top: "auto", bottom: height - r.top + 4 } : { top: r.bottom + 4, bottom: "auto" }),
    });
    el.scrollIntoView?.({ block: "nearest" });
  }, [anchor]);
  // Opens upward when the list would run past the bottom of its scroll area (e.g. the expanded table's cell editor).
  useLayoutEffect(() => {
    const el = box.current;
    const field = el?.parentElement;
    if (!el || !field || anchor) return;
    const below = scrollParentBottom(field) - field.getBoundingClientRect().bottom;
    setUp(below < el.offsetHeight + 8 && field.getBoundingClientRect().top > el.offsetHeight + 8);
  }, []);
  const flat = useMemo(
    () =>
      optionGroups(groups, system, () => true, listKey).flatMap((g) => g.options.map((o) => ({ ...o, group: g.label }))),
    [groups, system, listKey]
  );
  const shown = flat.filter((o) => matches(o, query)).slice(0, 40);
  const pick = (o?: { key: string; type: string }) => o && onPick(o.type === "list" ? `=count(${o.key})` : o.key);
  const layer = (
    <div
      ref={box}
      className={`cms-pop${up ? " cms-pop--up" : ""}${anchor ? " cms-pop--floating" : ""}`}
      role="listbox"
      style={anchor ? place ?? { position: "fixed", visibility: "hidden" } : undefined}
      onMouseDown={(e) => e.target !== e.currentTarget.firstChild && e.preventDefault()}
    >
      <input
        ref={input}
        className="cms-input"
        autoFocus
        placeholder="Type to find a field"
        value={query}
        onBlur={onDismiss}
        onChange={(e) => {
          const exit = exitOnQueryChange(query, e.target.value);
          if (exit) return onExit(exit);
          setQuery(e.target.value);
          setActive(0);
        }}
        onKeyDown={(e) => {
          if (anchor) e.stopPropagation();
          const exit = exitOnKey(e.key, query);
          if (exit) {
            e.preventDefault();
            onExit(exit);
            return;
          }
          if (e.key === "ArrowDown") setActive((a) => Math.min(a + 1, shown.length - 1));
          else if (e.key === "ArrowUp") setActive((a) => Math.max(a - 1, 0));
          else if (e.key === "Enter") pick(shown[active]);
          else return;
          e.preventDefault();
        }}
      />
      <div className="cms-pop__list">
        {shown.map((o, i) => (
          <button key={`${o.group}-${o.key}`} type="button" role="option" aria-selected={i === active} className={i === active ? "is-on" : ""} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(o)}>
            <span>{o.label}</span>
            <span className="cms-pop__group">{o.group}</span>
          </button>
        ))}
        {!shown.length && <div className="cms-pop__empty">No field matches</div>}
      </div>
    </div>
  );
  return anchor ? createPortal(layer, anchor.ownerDocument.body) : layer;
}

export function TextWithVariables({
  value,
  onChange,
  multiline,
  listKey,
  rows = 4,
  rich,
}: {
  value: string;
  onChange: (v: string) => void;
  multiline?: boolean;
  listKey?: string;
  rows?: number;
  // Shows the formatting bar (bold, italic, underline, lists, alignment) for rich Text blocks.
  rich?: boolean;
}) {
  const { readOnly, index } = useFields();
  const ref = useRef<HTMLTextAreaElement & HTMLInputElement>(null);
  // Where the field search was opened: at a typed "{" (brace) or from the { } button over the selection (start..end).
  const [pop, setPop] = useState<{ at: number; end: number; brace: boolean } | null>(null);
  const setPopAt = (at: number | null) => setPop(at === null ? null : { at, end: at + 1, brace: true });
  const text = value || "";
  const focusAt = (caret: number) =>
    setTimeout(() => {
      const el = ref.current;
      if (el) {
        el.focus();
        el.setSelectionRange(caret, caret);
      }
    });
  const insertAt = (at: number, end: number, key: string) => {
    onChange(`${text.slice(0, at)}{${key}}${text.slice(end)}`);
    setPopAt(null);
    focusAt(at + key.length + 2);
  };
  const leaveSearch = (how: FieldSearchExit) => {
    if (!pop) return;
    setPop(null);
    if (!pop.brace) focusAt(pop.at);
    else if (how === "remove_brace" && text[pop.at] === "{") {
      onChange(text.slice(0, pop.at) + text.slice(pop.at + 1));
      focusAt(pop.at);
    } else focusAt(pop.at + 1);
  };
  const openFromButton = () => {
    const el = ref.current;
    const at = el?.selectionStart ?? text.length;
    setPop({ at, end: el?.selectionEnd ?? at, brace: false });
  };
  const pick = (key: string) => {
    if (!pop) return;
    const insert = index[key]?.type === "list" && !key.startsWith("=") ? `=count(${key})` : key;
    insertAt(pop.at, pop.brace ? pop.at + 1 : pop.end, insert);
  };
  const common = {
    ref,
    className: "cms-input",
    value: text,
    readOnly,
    onChange: (e: { target: { value: string; selectionStart: number | null }; nativeEvent?: Event }) => {
      const next = e.target.value;
      const caret = e.target.selectionStart ?? next.length;
      const brace = typedBrace(text, next, caret, (e.nativeEvent as InputEvent | undefined)?.inputType);
      if (brace !== null) setPopAt(brace);
      onChange(next);
    },
  };
  const [caret, setCaret] = useState(0);
  const apply = (fn: (t: string, s: number, e: number) => Edit) => {
    const el = ref.current;
    const r = fn(text, el?.selectionStart ?? text.length, el?.selectionEnd ?? text.length);
    onChange(r.text);
    setTimeout(() => {
      const box = ref.current;
      if (box) {
        box.focus();
        box.setSelectionRange(r.start, r.end);
        setCaret(r.start);
      }
    });
  };
  const fmt = lineFormat(text, caret);
  const bar = rich && !readOnly && multiline && (
    <div className="cms-twv__bar" onMouseDown={(e) => e.preventDefault()}>
      <button type="button" title="Bold (Ctrl/⌘+B)" onClick={() => apply((t, s, e) => toggleMark(t, s, e, "b"))}>
        <b>B</b>
      </button>
      <button type="button" title="Italic (Ctrl/⌘+I)" onClick={() => apply((t, s, e) => toggleMark(t, s, e, "i"))}>
        <i>I</i>
      </button>
      <button type="button" title="Underline (Ctrl/⌘+U)" onClick={() => apply((t, s, e) => toggleMark(t, s, e, "u"))}>
        <u>U</u>
      </button>
      <span className="cms-twv__sep" />
      <button type="button" title="Bullets" className={fmt.list === "bullet" ? "is-on" : ""} onClick={() => apply((t, s, e) => setList(t, s, e, "bullet"))}>
        • List
      </button>
      <button type="button" title="Numbers" className={fmt.list === "number" ? "is-on" : ""} onClick={() => apply((t, s, e) => setList(t, s, e, "number"))}>
        1. List
      </button>
      <span className="cms-twv__sep" />
      {(["left", "center", "right", "justify"] as RichAlign[]).map((a) => (
        <button key={a} type="button" title={`Align ${a}`} className={fmt.align === a ? "is-on" : ""} onClick={() => apply((t, s, e) => setAlign(t, s, e, a))}>
          {a === "left" ? "⇤" : a === "center" ? "↔" : a === "right" ? "⇥" : "☰"}
        </button>
      ))}
    </div>
  );
  const keys = (e: { key: string; metaKey: boolean; ctrlKey: boolean; preventDefault: () => void }) => {
    if (!rich || !(e.metaKey || e.ctrlKey)) return;
    const mark = ({ b: "b", i: "i", u: "u" } as Record<string, Mark>)[e.key.toLowerCase()];
    if (!mark) return;
    e.preventDefault();
    apply((t, s, en) => toggleMark(t, s, en, mark));
  };
  const track = (e: { currentTarget: { selectionStart: number | null } }) => setCaret(e.currentTarget.selectionStart ?? 0);
  return (
    <div className={`cms-twv${readOnly ? "" : " cms-twv--button"}${bar ? " cms-twv--rich" : ""}`}>
      {bar}
      {multiline ? <textarea rows={rows} {...common} onKeyDown={keys} onKeyUp={track} onClick={track} /> : <input {...common} />}
      {!readOnly && (
        <button
          type="button"
          className="cms-twv__btn"
          title="Insert a field (or type { in the text)"
          aria-label="Insert a field"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => (pop ? setPop(null) : openFromButton())}
        >
          {"{ }"}
        </button>
      )}
      {pop && !readOnly && <FieldPopover listKey={listKey} onPick={pick} onExit={leaveSearch} onDismiss={() => setPop(null)} />}
    </div>
  );
}

// max: how many conditions the caller keeps (a badge or label rule keeps one).
export function RuleGroupEditor({
  value,
  onChange,
  listKey,
  emptyText = "Always – no condition",
  max,
}: {
  value?: RuleGroup;
  onChange: (g: RuleGroup) => void;
  listKey?: string;
  emptyText?: string;
  max?: number;
}) {
  const { readOnly } = useFields();
  const { Button } = useUi();
  const group: RuleGroup = value || { match: "all", rules: [] };
  const set = (i: number, patch: Partial<Condition>) => onChange({ ...group, rules: group.rules.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  return (
    <div className="cms-rules">
      {group.rules.length > 1 && (
        <Seg
          value={group.match}
          onChange={(match) => onChange({ ...group, match })}
          options={[
            { value: "all", label: "All of these (AND)" },
            { value: "any", label: "Any of these (OR)" },
          ]}
        />
      )}
      {!group.rules.length && <div className="cms-row__hint">{emptyText}</div>}
      {group.rules.map((r, i) => {
        const op = CONDITION_OPS.find((o) => o.value === r.op) || CONDITION_OPS[0];
        return (
          <div key={i} className="cms-rule">
            {i > 0 && <span className="cms-rule__join">{group.match === "any" ? "OR" : "AND"}</span>}
            <VariableSelect value={r.key} onChange={(key) => set(i, { key })} listKey={listKey} filter={() => true} placeholder="Field to check" />
            <div className="cms-rule__line">
              <Select value={r.op} options={CONDITION_OPS.map((o) => ({ value: o.value, label: o.label }))} onChange={(v) => set(i, { op: v })} />
              {op.needsValue && <TextInput value={r.value ?? ""} placeholder="Value" onChange={(v) => set(i, { value: v })} />}
              {!readOnly && (
                <Button kind="text" size="small" aria-label="Remove condition" onClick={() => onChange({ ...group, rules: group.rules.filter((_, j) => j !== i) })}>
                  ×
                </Button>
              )}
            </div>
          </div>
        );
      })}
      {!readOnly && (max === undefined || group.rules.length < max) && (
        <Button kind="link" size="small" onClick={() => onChange({ ...group, rules: [...group.rules, { key: "", op: "is_not_empty" }] })}>
          + Add a condition
        </Button>
      )}
    </div>
  );
}

export function RulesEditor({ value, onChange, pinned }: { value?: Rules; onChange: (r: Rules) => void; pinned?: boolean }) {
  const { users } = useFields();
  const rules = value || {};
  const permissions = [...new Set(users.flatMap((u) => u.permissions))].sort();
  return (
    <>
      <Row label="Show only when">
        <RuleGroupEditor value={rules.show_when} onChange={(show_when) => onChange({ ...rules, show_when })} />
      </Row>
      <Row label="Otherwise print" hint="Printed in its place when the condition above is not met.">
        <TextInput value={rules.otherwise ?? ""} placeholder="Nothing" onChange={(otherwise) => onChange({ ...rules, otherwise })} />
      </Row>
      <Row label="Print on" hint={pinned ? "Which pages show this pinned item." : "Repeat blocks such as a compact header, or keep a block for the last page."}>
        <Select value={rules.print_on ?? "once"} options={PRINT_ON} onChange={(print_on) => onChange({ ...rules, print_on })} />
      </Row>
      <Row label="Who can see it" hint="Users without this permission don't get the block. Try it with Preview as.">
        <Select
          value={rules.permission ?? ""}
          options={[{ value: "", label: "Everyone" }, ...permissions.map((p) => ({ value: p, label: p }))]}
          onChange={(permission) => onChange({ ...rules, permission: permission || undefined })}
        />
      </Row>
      <Row label="If the user can't see a value" hint="For fields that need a permission, such as buy and sell amounts.">
        <Seg
          value={rules.if_cant_see ?? "mask"}
          onChange={(if_cant_see) => onChange({ ...rules, if_cant_see })}
          options={[
            { value: "mask", label: "Show Ø" },
            { value: "blank", label: "Blank" },
            { value: "hide", label: "Hide block" },
          ]}
        />
      </Row>
    </>
  );
}

const key = (r: number, c: number) => `${r}:${c}`;

export function TableGridEditor({
  grid,
  tableId,
  onChange,
  headerRows,
  repeatList,
  repeatFrom,
  repeatTo,
  subList,
  subRow,
  groupTotalRow,
}: {
  grid: TableGrid;
  // Keeps the focused cell in step with a click on the table on the canvas.
  tableId?: string;
  // Adding or removing a row also moves the header, repeat and sub-row settings that point at rows.
  // column: the column added or removed, so the table's relative widths can move with it.
  onChange: (g: TableGrid, rowIndexes?: GridRowIndexes, column?: { at: number; delta: 1 | -1 }) => void;
  headerRows: number;
  repeatList: string;
  repeatFrom: number;
  repeatTo: number;
  subList?: string;
  subRow?: number;
  groupTotalRow?: number;
}) {
  const { readOnly, index } = useFields();
  const { Button } = useUi();
  const [anchor, setAnchor] = useState<{ r: number; c: number } | null>(null);
  const [focus, setFocus] = useState<{ r: number; c: number } | null>(null);
  const shared = useSyncExternalStore(cellFocus.subscribe, cellFocus.get, cellFocus.get);
  useEffect(() => {
    if (!tableId || shared?.tableId !== tableId || (focus?.r === shared.r && focus?.c === shared.c)) return;
    setAnchor({ r: shared.r, c: shared.c });
    setFocus({ r: shared.r, c: shared.c });
  }, [shared, tableId]);
  useEffect(() => {
    if (tableId && focus) cellFocus.set({ tableId, r: focus.r, c: focus.c });
  }, [focus?.r, focus?.c, tableId]);
  const [wide, setWide] = useState(false);
  const columns = Math.max(1, grid.columns);
  const rows = grid.rows.map((row) => ({ ...row, cells: Array.from({ length: columns }, (_, c) => row.cells[c] ?? "") }));
  const cols = grid.cols;
  // The cells each row shows, and how many columns each one covers.
  const shown = (r: number) => spanCells(rows[r], columns);
  const range =
    anchor && focus
      ? { r1: Math.min(anchor.r, focus.r), r2: Math.max(anchor.r, focus.r), c1: Math.min(anchor.c, focus.c), c2: Math.max(anchor.c, focus.c) }
      : null;
  const inRange = (r: number, c: number) => !!range && r >= range.r1 && r <= range.r2 && c >= range.c1 && c <= range.c2;
  const commit = (next: Partial<TableGrid>, rowIndexes?: GridRowIndexes, column?: { at: number; delta: 1 | -1 }) =>
    onChange({ columns, rows, ...(cols ? { cols } : {}), ...next }, rowIndexes, column);
  const setCell = (r: number, c: number, text: string) => commit({ rows: rows.map((row, i) => (i === r ? { ...row, cells: row.cells.map((t, j) => (j === c ? text : t)) } : row)) });
  const rowList = (r: number) => (repeatList && r >= repeatFrom && r <= repeatTo ? repeatList : undefined);

  const ix: GridRowIndexes = {
    header_rows: headerRows,
    repeat_from: repeatFrom,
    repeat_to: repeatTo,
    ...(subRow !== undefined ? { sub_row: subRow } : {}),
    ...(groupTotalRow !== undefined ? { group_total_row: groupTotalRow } : {}),
  };
  const addRow = (at: number) => commit({ rows: insertRow(rows, columns, at) }, shiftRowIndexes(ix, at, 1));
  const removeRow = (at: number) => rows.length > 1 && commit({ rows: deleteRow(rows, at) }, shiftRowIndexes(ix, at, -1));
  const addCol = (at: number) => commit({ columns: columns + 1, rows: insertColumn(rows, at), cols: shiftColumns(cols, at, 1) }, undefined, { at, delta: 1 });
  const removeCol = (at: number) =>
    columns > 1 && commit({ columns: columns - 1, rows: deleteColumn(rows, at), cols: shiftColumns(cols, at, -1) }, undefined, { at, delta: -1 });
  const paste = (r0: number, c0: number, text: string) => {
    const lines = text.replace(/\r/g, "").replace(/\n$/, "").split("\n").map((l) => l.split("\t"));
    if (lines.length < 2 && lines[0].length < 2) return false;
    const needRows = Math.max(rows.length, r0 + lines.length);
    const needCols = Math.max(columns, c0 + Math.max(...lines.map((l) => l.length)));
    const next = Array.from({ length: needRows }, (_, r) => ({
      ...(rows[r] || {}),
      cells: Array.from({ length: needCols }, (_, c) => {
        const pasted = lines[r - r0]?.[c - c0];
        return pasted !== undefined && r >= r0 && c >= c0 ? pasted.trim() : rows[r]?.cells[c] ?? "";
      }),
    }));
    commit({ columns: needCols, rows: next });
    return true;
  };

  const editing = focus && focus.c < rows[focus.r]?.cells.length ? focus : null;
  const preview = (text: string) => cellPreview(text, (k) => index[k]?.label);
  const minCol = wide ? 140 : 76;

  useEffect(() => {
    if (!wide) return;
    // An Escape already handled inside (the field search, a dropdown) doesn't close the wide view.
    const close = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && setWide(false);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [wide]);

  const editor = (
    <div className={`cms-grid${wide ? " cms-grid--wide" : ""}`}>
      <div className="cms-grid__scroll">
        <div className="cms-grid__table" style={{ gridTemplateColumns: `22px repeat(${columns}, minmax(0, 1fr))`, width: `max(100%, ${26 + columns * (minCol + 4)}px)` }}>
          <span className="cms-grid__corner" />
          {Array.from({ length: columns }, (_, c) => (
            <span key={c} className="cms-grid__head">
              {String.fromCharCode(65 + c)}
            </span>
          ))}
          {rows.map((row, r) => (
            <GridLine
              key={r}
              r={r}
              cells={row.cells}
              styles={row.styles}
              shown={shown(r)}
              repeat={rowList(r) ? (subList && r === subRow ? "sub" : "item") : undefined}
              selected={inRange}
              onSelect={(c, shift) => {
                if (shift && anchor) setFocus({ r, c });
                else {
                  setAnchor({ r, c });
                  setFocus({ r, c });
                }
              }}
              onType={setCell}
              onPaste={paste}
              preview={preview}
              readOnly={readOnly}
            />
          ))}
        </div>
      </div>
      <div className="cms-row__hint">Shift-click to select several cells. A cell can span the columns to its right under Column. Paste from Excel or Sheets to fill the grid.</div>
      {!readOnly && (
        <div className="cms-grid__actions">
          <Button size="small" onClick={() => addRow(focus ? focus.r + 1 : rows.length)}>
            + Row
          </Button>
          <Button size="small" onClick={() => addCol(focus ? focus.c + 1 : columns)}>
            + Column
          </Button>
          <Button size="small" disabled={!focus || rows.length <= 1} onClick={() => focus && removeRow(focus.r)}>
            − Row
          </Button>
          <Button size="small" disabled={!focus || columns <= 1} onClick={() => focus && removeCol(focus.c)}>
            − Column
          </Button>
        </div>
      )}
      {editing && (
        <div className="cms-grid__cell">
          <div className="cms-row__label">
            Cell {String.fromCharCode(65 + editing.c)}
            {editing.r + 1}
            {rowList(editing.r) && ` · repeats for each ${index[repeatList]?.label ?? repeatList}`}
          </div>
          <TextWithVariables multiline rows={3} value={rows[editing.r]?.cells[editing.c] ?? ""} listKey={rowList(editing.r) || cols?.[editing.c]?.repeat_list || undefined} onChange={(t) => setCell(editing.r, editing.c, t)} />
        </div>
      )}
      {editing && !readOnly && (
        <CellSettings
          rows={rows}
          cols={cols}
          columns={columns}
          range={range ?? { r1: editing.r, r2: editing.r, c1: editing.c, c2: editing.c }}
          at={editing}
          onRows={(next) => commit({ rows: next })}
          onCols={(next) => commit({ cols: next })}
        />
      )}
    </div>
  );

  const size = `${columns} columns · ${rows.length} rows`;
  if (!wide) {
    return (
      <>
        <div className="cms-grid__bar">
          <span className="cms-row__hint">{size}</span>
          <Button kind="link" size="small" onClick={() => setWide(true)}>
            Expand
          </Button>
        </div>
        {editor}
      </>
    );
  }
  return (
    <>
      <div className="cms-row__hint">Editing the cells in the wide view.</div>
      {createPortal(
        <div className="cms-grid-modal" onMouseDown={(e) => e.target === e.currentTarget && setWide(false)}>
          <div className="cms-grid-modal__box" role="dialog" aria-label="Table cells">
            <div className="cms-grid-modal__head">
              <strong>Table cells</strong>
              <span className="cms-row__hint">{size}</span>
              <Button kind="primary" size="small" onClick={() => setWide(false)}>
                Done
              </Button>
            </div>
            {editor}
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

// Pick an uploaded image, or upload a new one (PNG, JPG or SVG up to 2 MB).
export function AssetPicker({ value, onChange }: { value?: string; onChange: (id: string) => void }) {
  const { assets = [], upload, readOnly } = useFields();
  const { Button } = useUi();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pick = async (file?: File) => {
    if (!file || !upload) return;
    const problem = checkImageFile(file);
    if (problem) return setError(problem);
    setBusy(true);
    setError("");
    try {
      const asset = await upload(file);
      onChange(asset.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The image could not be uploaded.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  return (
    <div className="cms-assets">
      {assets.length > 0 && (
        <div className="cms-assets__grid">
          {assets.map((a) => (
            <button
              key={a.id}
              type="button"
              className={`cms-assets__item${a.id === value ? " is-active" : ""}`}
              title={`${a.name} · ${Math.round(a.bytes / 1024)} KB`}
              disabled={readOnly}
              onClick={() => onChange(a.id)}
            >
              <img src={a.url} alt={a.name} />
            </button>
          ))}
        </div>
      )}
      {!readOnly && upload && (
        <>
          <input ref={input} type="file" hidden accept="image/png,image/jpeg,image/svg+xml" aria-label="Image file" onChange={(e) => pick(e.target.files?.[0])} />
          <Button size="small" onClick={() => input.current?.click()} disabled={busy}>
            {busy ? "Uploading…" : "Upload image"}
          </Button>
        </>
      )}
      <div className="cms-row__hint">PNG, JPG or SVG, up to 2 MB.</div>
      {error && <div className="cms-row__hint cms-hint--warn">{error}</div>}
    </div>
  );
}

const CURRENCIES = ["USD", "EUR", "INR", "AED", "GBP", "SGD", "CNY", "JPY", "SAR"];

// Format, decimals, how zero prints, case and (for amounts) converting the currency. Used by Field and table cells.
export function FormatEditor({
  format,
  options,
  onChange,
  amounts,
}: {
  format: ValueFormat;
  options?: FormatOptions;
  onChange: (format: ValueFormat, options: FormatOptions | undefined) => void;
  // Whether the value can be an amount, so converting the currency is offered.
  amounts: boolean;
}) {
  const o = options ?? {};
  const set = (patch: Partial<FormatOptions>) => {
    const next = { ...o, ...patch } as FormatOptions;
    (Object.keys(next) as (keyof FormatOptions)[]).forEach((k) => next[k] === undefined && delete next[k]);
    onChange(format, Object.keys(next).length ? next : undefined);
  };
  const conv = o.convert;
  // to_key "" is the field mode before a field is chosen.
  const convMode = !conv ? "" : conv.to_key !== undefined ? "field" : conv.to ?? "";
  return (
    <>
      <Row label="Format">
        <Select value={format} options={VALUE_FORMATS} onChange={(f) => onChange(f, options)} />
      </Row>
      <Row label="Decimals">
        <Seg
          value={o.decimals ?? -1}
          onChange={(d) => set({ decimals: d < 0 ? undefined : d })}
          options={[
            { value: -1, label: "Auto" },
            { value: 0, label: "0" },
            { value: 1, label: "1" },
            { value: 2, label: "2" },
            { value: 3, label: "3" },
          ]}
        />
      </Row>
      <Row label="Zero prints as">
        <Seg
          value={o.zero ?? "show"}
          onChange={(zero) => set({ zero: zero === "show" ? undefined : zero })}
          options={[
            { value: "show", label: "0" },
            { value: "empty", label: "Blank" },
            { value: "dash", label: "–" },
          ]}
        />
      </Row>
      <Row label="Case">
        <Seg
          value={o.case ?? ""}
          onChange={(c) => set({ case: (c || undefined) as FormatOptions["case"] })}
          options={[
            { value: "", label: "As is" },
            { value: "upper", label: "UPPER" },
            { value: "lower", label: "lower" },
            { value: "title", label: "Title" },
          ]}
        />
      </Row>
      <Row label="Print in unit" hint="For weights and volumes that carry their unit (e.g. KGS, CBM). A print option lets ops pick the unit when printing.">
        <Select
          value={o.unit_to_key !== undefined ? "field" : o.unit_to ?? ""}
          options={[
            { value: "", label: "As is" },
            { value: "kg", label: "kg" },
            { value: "lb", label: "lb" },
            { value: "mt", label: "mt (tonnes)" },
            { value: "cbm", label: "cbm" },
            { value: "cft", label: "cft" },
            { value: "field", label: "From a print option or field…" },
          ]}
          onChange={(u) =>
            set(u === "field" ? { unit_to: undefined, unit_to_key: o.unit_to_key ?? "" } : { unit_to: (u || undefined) as FormatOptions["unit_to"], unit_to_key: undefined })
          }
        />
      </Row>
      {o.unit_to_key !== undefined && (
        <Row label="Unit from" hint="Its value is the unit to print in, e.g. KGS, LBS or MTS.">
          <VariableSelect value={o.unit_to_key} onChange={(unit_to_key) => set({ unit_to_key })} />
        </Row>
      )}
      <Row label="If empty, print" hint="Printed when the value is missing, e.g. N/A or –.">
        <TextInput value={o.empty_text ?? ""} onChange={(t) => set({ empty_text: t || undefined })} />
      </Row>
      <Row label="Lists: print at most" hint="For a value that is a list (e.g. container numbers). 0 = all of them.">
        <NumberInput value={o.list_max ?? 0} min={0} max={500} onChange={(n) => set({ list_max: n > 0 ? n : undefined })} />
      </Row>
      {(o.list_max ?? 0) > 0 && (
        <Row label="then print" hint="{n} is the number of items left out.">
          <TextInput value={o.list_more ?? DEFAULT_LIST_MORE} onChange={(t) => set({ list_more: t && t !== DEFAULT_LIST_MORE ? t : undefined })} />
        </Row>
      )}
      <Row label="Separate list items with">
        <Seg
          value={o.list_join ?? "comma"}
          onChange={(j) => set({ list_join: j === "comma" ? undefined : (j as ListJoin) })}
          options={[
            { value: "comma", label: "a, b" },
            { value: "and", label: "a and b" },
            { value: "slash", label: "a / b" },
            { value: "newline", label: "New line" },
          ]}
        />
      </Row>
      <Toggle checked={!!o.as_text} onChange={(as_text) => set({ as_text: as_text || undefined })} label="Print exactly as stored (no number, date or amount format)" />
      <Toggle checked={!!o.new_line_after} onChange={(new_line_after) => set({ new_line_after: new_line_after || undefined })} label="Start a new line after the value" />
      {amounts && (
        <>
          <Row label="Convert currency" hint="Uses the company's exchange rates in the record. An amount with no rate prints unconverted.">
            <Select
              value={convMode}
              options={[
                { value: "", label: "Don't convert" },
                ...CURRENCIES.map((c) => ({ value: c, label: `To ${c}` })),
                { value: "field", label: "To the currency in a field…" },
              ]}
              onChange={(v) => set({ convert: !v ? undefined : v === "field" ? { to_key: conv?.to_key ?? "", show_original: conv?.show_original } : { to: v, show_original: conv?.show_original } })}
            />
          </Row>
          {convMode === "field" && (
            <Row label="Currency from" hint="A currency field, or a print option such as Print in currency.">
              <VariableSelect value={conv?.to_key ?? ""} onChange={(to_key) => set({ convert: { ...conv, to_key } })} filter={(v) => v.type === "currency" || v.key.startsWith("option.")} />
            </Row>
          )}
          {conv && <Toggle checked={!!conv.show_original} onChange={(show_original) => set({ convert: { ...conv, show_original } })} label="Also print the original amount" />}
        </>
      )}
    </>
  );
}

const letter = (c: number) => String.fromCharCode(65 + c);

export const BORDER_PRESETS: { value: string; label: string; border?: CellStyle["border"] }[] = [
  { value: "", label: "Table default" },
  { value: "all", label: "All sides", border: { top: "thin", right: "thin", bottom: "thin", left: "thin" } },
  { value: "thick", label: "All sides, thick", border: { top: "thick", right: "thick", bottom: "thick", left: "thick" } },
  { value: "none", label: "No lines", border: { top: "none", right: "none", bottom: "none", left: "none" } },
  { value: "top", label: "Top line only", border: { top: "thin", right: "none", bottom: "none", left: "none" } },
  { value: "bottom", label: "Bottom line only", border: { top: "none", right: "none", bottom: "thin", left: "none" } },
  { value: "top_bottom", label: "Top and bottom", border: { top: "thin", right: "none", bottom: "thin", left: "none" } },
  { value: "left_right", label: "Left and right", border: { top: "none", right: "thin", bottom: "none", left: "thin" } },
];
const presetOf = (border?: CellStyle["border"]) =>
  !border ? "" : BORDER_PRESETS.find((b) => b.border && JSON.stringify(b.border) === JSON.stringify(border))?.value ?? "custom";

// Style for the selected cells, height for their rows, and the settings of the column the cursor is in.
function CellSettings({
  rows,
  cols,
  columns,
  range,
  at,
  onRows,
  onCols,
}: {
  rows: TableGrid["rows"];
  cols?: (GridColumn | null)[];
  columns: number;
  range: { r1: number; r2: number; c1: number; c2: number };
  at: { r: number; c: number };
  onRows: (rows: TableGrid["rows"]) => void;
  onCols: (cols: (GridColumn | null)[]) => void;
}) {
  const style: CellStyle = rows[at.r]?.styles?.[at.c] ?? {};
  const multi = range.r1 !== range.r2 || range.c1 !== range.c2;
  const where = multi ? `Cells ${letter(range.c1)}${range.r1 + 1}–${letter(range.c2)}${range.r2 + 1}` : `Cell ${letter(at.c)}${at.r + 1}`;
  const span = spanCells(rows[at.r] ?? { cells: [] }, columns).find((s) => s.c === at.c)?.span ?? 1;
  const up = (patch: Partial<CellStyle>) =>
    onRows(
      styleRange<CellStyle>(rows, range, (old) => {
        const next = { ...(old || {}), ...patch } as CellStyle;
        (Object.keys(next) as (keyof CellStyle)[]).forEach((k) => (next[k] === undefined || next[k] === false || next[k] === "") && delete next[k]);
        return Object.keys(next).length ? next : null;
      })
    );
  const col: GridColumn = cols?.[at.c] ?? {};
  const setCol = (patch: Partial<GridColumn>) => {
    const next = Array.from({ length: columns }, (_, c) => cols?.[c] ?? null);
    const merged = { ...(next[at.c] || {}), ...patch } as GridColumn;
    if (!merged.width_mm) delete merged.width_mm;
    if (!merged.min_width_mm) delete merged.min_width_mm;
    if (!merged.repeat_list) delete merged.repeat_list;
    if (!merged.hide_if_empty) delete merged.hide_if_empty;
    if (!merged.show_when?.rules?.length) delete merged.show_when;
    next[at.c] = Object.keys(merged).length ? merged : null;
    onCols(next);
  };
  const height = rows[at.r]?.height_mm ?? 0;
  const setHeight = (h: number) => onRows(rows.map((row, r) => (r >= range.r1 && r <= range.r2 ? { ...row, height_mm: h > 0 ? h : undefined } : row)));
  const preset = presetOf(style.border);
  return (
    <div className="cms-cellset">
      <div className="cms-panel-sub">{where} · look</div>
      <div className="cms-cellset__line">
        <Toggle checked={!!style.bold} onChange={(bold) => up({ bold })} label="Bold" />
        <Toggle checked={!!style.italic} onChange={(italic) => up({ italic })} label="Italic" />
      </div>
      <Row label="Align">
        <Seg
          value={style.align ?? "left"}
          onChange={(align) => up({ align: align === "left" ? undefined : align })}
          options={[
            { value: "left", label: "Left" },
            { value: "center", label: "Centre" },
            { value: "right", label: "Right" },
          ]}
        />
      </Row>
      <Row label="Vertical">
        <Seg
          value={style.valign ?? "top"}
          onChange={(valign) => up({ valign: valign === "top" ? undefined : valign })}
          options={[
            { value: "top", label: "Top" },
            { value: "middle", label: "Middle" },
            { value: "bottom", label: "Bottom" },
          ]}
        />
      </Row>
      <Row label="Text size" hint="Slide or type a size in px, or pick a preset (relative to the base text size).">
        <TextSizeRange size={style.size} sizePx={style.size_px} onChange={(patch) => up(patch)} />
      </Row>
      <Row label="Text colour · fill">
        <div className="cms-rule__line">
          <input type="color" className="cms-color" aria-label="Text colour" value={style.color ?? "#111111"} onChange={(e) => up({ color: e.target.value === "#111111" ? undefined : e.target.value })} />
          <input type="color" className="cms-color" aria-label="Fill" value={style.fill ?? "#ffffff"} onChange={(e) => up({ fill: e.target.value === "#ffffff" ? undefined : e.target.value })} />
          {(style.color || style.fill) && (
            <button type="button" className="cms-linkbtn" onClick={() => up({ color: undefined, fill: undefined })}>
              Clear
            </button>
          )}
        </div>
      </Row>
      <Row label="Lines" hint="Lines are shared with the next cell, so remove them on both cells to hide a line.">
        <Select
          value={preset}
          options={[...BORDER_PRESETS.map((b) => ({ value: b.value, label: b.label })), ...(preset === "custom" ? [{ value: "custom", label: "Custom" }] : [])]}
          onChange={(v) => v !== "custom" && up({ border: BORDER_PRESETS.find((b) => b.value === v)?.border })}
        />
      </Row>
      <div className="cms-panel-sub">{where} · values</div>
      <FormatEditor
        format={style.format ?? "auto"}
        options={style.format_options}
        amounts
        onChange={(format, format_options) => up({ format: format === "auto" ? undefined : format, format_options })}
      />
      <div className="cms-panel-sub">{range.r1 === range.r2 ? `Row ${range.r1 + 1}` : `Rows ${range.r1 + 1}–${range.r2 + 1}`}</div>
      <Row label="Minimum height (px)" hint="0 = as tall as the text.">
        <PxRange value={height} unit="mm" min={0} max={200} label="Minimum height" onChange={setHeight} />
      </Row>
      <div className="cms-panel-sub">Column {letter(at.c)}</div>
      <Row label="This cell spans" hint="How many columns, starting here. Use it for titles over a group of columns or a long label row.">
        <NumberInput value={span} min={1} max={columns - at.c} step={1} onChange={(n) => onRows(rows.map((row, r) => (r === at.r ? setSpan(row, columns, at.c, n) : row)))} />
      </Row>
      <Row label="Width (px)" hint="0 = share the space left. Set a width on any column and the relative widths are ignored.">
        <PxRange value={col.width_mm ?? 0} unit="mm" min={0} max={400} label="Column width" onChange={(width_mm) => setCol({ width_mm })} />
      </Row>
      <Row
        label="Repeat this column for each"
        hint="Columns from data: one column per item of the list (e.g. per container type). Its cells can use the item's fields, and lookup() reads a row's value for it, e.g. {=lookup(charge.rates, rate.type, type.code, rate.amount)}."
      >
        <VariableSelect value={col.repeat_list ?? ""} onChange={(repeat_list) => setCol({ repeat_list })} filter={(v) => v.type === "list"} allowNone />
      </Row>
      <Row label="Minimum width (px)" hint="0 = none. The column never prints narrower, also when columns share the width or are sized to their content.">
        <PxRange value={col.min_width_mm ?? 0} unit="mm" min={0} max={200} label="Minimum column width" onChange={(min_width_mm) => setCol({ min_width_mm })} />
      </Row>
      <Toggle checked={!!col.hide_if_empty} onChange={(hide_if_empty) => setCol({ hide_if_empty })} label="Hide this column when it is empty on every row" />
      <Row label="Show this column only when" hint="For example, a print option such as Show tax details is Yes.">
        <RuleGroupEditor value={col.show_when} onChange={(show_when) => setCol({ show_when })} emptyText="Always shown" />
      </Row>
    </div>
  );
}

// The grid shows a cell's bold, italic, alignment and fill, so styled cells are easy to spot.
const gridCellLook = (st?: CellStyle | null) =>
  st ? { fontWeight: st.bold ? 600 : undefined, fontStyle: st.italic ? "italic" : undefined, textAlign: st.align, background: st.fill } : undefined;

function GridLine({
  r,
  cells,
  styles,
  shown,
  repeat,
  selected,
  onSelect,
  onType,
  onPaste,
  preview,
  readOnly,
}: {
  r: number;
  cells: string[];
  styles?: (CellStyle | null)[];
  // The cells this row shows and the grid columns each covers.
  shown: { c: number; span: number }[];
  repeat?: "item" | "sub";
  selected: (r: number, c: number) => boolean;
  onSelect: (c: number, shift: boolean) => void;
  onType: (r: number, c: number, t: string) => void;
  onPaste: (r: number, c: number, text: string) => boolean;
  preview: (text: string) => string;
  readOnly: boolean;
}) {
  const [typing, setTyping] = useState<number | null>(null);
  return (
    <>
      <span className={`cms-grid__rownum${repeat ? " cms-grid__rownum--repeat" : ""}`} title={repeat ? "Repeats for each item" : undefined}>
        {repeat === "sub" ? "↻↻" : repeat ? "↻" : r + 1}
      </span>
      {shown.map(({ c, span }) => {
        const text = cells[c] ?? "";
        return (
          <input
            key={key(r, c)}
            className={`cms-input cms-grid__input${selected(r, c) ? " is-active" : ""}${span > 1 ? " is-spanning" : ""}`}
            style={{ ...gridCellLook(styles?.[c]), ...(span > 1 ? { gridColumn: `span ${span}` } : {}) }}
            value={typing === c ? text : preview(text)}
            title={text}
            onFocus={() => setTyping(c)}
            onBlur={() => setTyping(null)}
            readOnly={readOnly}
            onMouseDown={(e) => onSelect(c, e.shiftKey)}
            onChange={(e) => onType(r, c, e.target.value)}
            onPaste={(e) => {
              if (readOnly) return;
              if (onPaste(r, c, e.clipboardData.getData("text/plain"))) e.preventDefault();
            }}
          />
        );
      })}
    </>
  );
}


const OPTION_TYPES: { value: CmsPrintOptionType; label: string }[] = [
  { value: "yes_no", label: "On / off" },
  { value: "text", label: "Text" },
  { value: "select", label: "Pick list" },
  { value: "record_picker", label: "Record picker" },
  { value: "type_quantity", label: "Type + quantity" },
  { value: "table_input", label: "Columns ops fill in" },
  { value: "letter_head", label: "Letter head" },
  { value: "landscape", label: "Landscape" },
];

export function PrintOptionsEditor({
  options,
  onChange,
  usage,
}: {
  options: CmsPrintOption[];
  onChange: (o: CmsPrintOption[]) => void;
  usage: (id: string) => number;
}) {
  const { readOnly } = useFields();
  const { Button } = useUi();
  const [open, setOpen] = useState<string | null>(null);
  const set = (id: string, patch: Partial<CmsPrintOption>) => onChange(options.map((o) => (o.id === id ? { ...o, ...patch } : o)));
  useEffect(() => {
    if (open && !options.some((o) => o.id === open)) setOpen(null);
  }, [open, options]);
  return (
    <div className="cms-popts">
      <p className="cms-tb-hint">Questions ops answer when they print, such as the title or whether to show charges. Use them in text as fields and in “Show only when”.</p>
      {options.map((o) => (
        <div key={o.id} className={`cms-popt${open === o.id ? " is-open" : ""}`}>
          <button type="button" className="cms-popt__head" onClick={() => setOpen(open === o.id ? null : o.id)}>
            <span>
              <b>{o.label}</b>
              <span className="cms-popt__type">{OPTION_TYPES.find((t) => t.value === o.type)?.label}</span>
            </span>
            <span className="cms-popt__used">{usage(o.id) ? `Used by ${usage(o.id)}` : "Not used yet"}</span>
          </button>
          {open === o.id && (
            <div className="cms-popt__body">
              <Row label="Question">
                <TextInput value={o.label} onChange={(label) => set(o.id, { label })} />
              </Row>
              <Row label="Type">
                <Select
                  value={o.type}
                  options={OPTION_TYPES}
                  onChange={(type) =>
                    set(o.id, {
                      type,
                      default: type === "yes_no" || type === "landscape" ? false : ["text", "select", "letter_head"].includes(type) ? "" : [],
                      columns: type === "type_quantity" ? TYPE_QUANTITY : o.columns,
                    })
                  }
                />
              </Row>
              {o.type === "yes_no" && (
                <Row label="Default">
                  <Seg
                    value={!!o.default}
                    onChange={(v) => set(o.id, { default: v })}
                    options={[
                      { value: true, label: "Yes" },
                      { value: false, label: "No" },
                    ]}
                  />
                </Row>
              )}
              {o.type === "text" && (
                <>
                  <Row label="Several lines" hint="Ops type a block such as an address; it prints with its line breaks.">
                    <Seg
                      value={!!o.multiline}
                      onChange={(v) => set(o.id, { multiline: v || undefined })}
                      options={[
                        { value: true, label: "Yes" },
                        { value: false, label: "No" },
                      ]}
                    />
                  </Row>
                  <Row label="Default">
                    {o.multiline ? (
                      <textarea className="cms-input" rows={3} readOnly={readOnly} value={String(o.default ?? "")} onChange={(e) => set(o.id, { default: e.target.value })} />
                    ) : (
                      <TextInput value={String(o.default ?? "")} onChange={(v) => set(o.id, { default: v })} />
                    )}
                  </Row>
                </>
              )}
              {o.type === "select" && (
                <>
                  <Row label="Choices" hint="Separate with commas.">
                    <ListInput value={o.options || []} onChange={(options) => set(o.id, { options })} />
                  </Row>
                  <Row label="Default">
                    <Select value={String(o.default ?? "")} options={[{ value: "", label: "None" }, ...(o.options || []).map((x) => ({ value: x, label: x }))]} onChange={(v) => set(o.id, { default: v })} />
                  </Row>
                </>
              )}
              {o.type === "record_picker" && (
                <Row label="Items of" hint="Ops tick which items to print; tables over this list show only those.">
                  <VariableSelect value={o.source ?? ""} filter={(v) => v.type === "list"} onChange={(source) => set(o.id, { source })} placeholder="Pick a list" />
                </Row>
              )}
              {o.type === "table_input" && (
                <Row label="Columns ops fill in" hint="Separate with commas. Use the option as a list in a Table.">
                  <ListInput value={o.columns || []} onChange={(columns) => set(o.id, { columns })} />
                </Row>
              )}
              {o.type === "type_quantity" && <div className="cms-row__hint">Ops type a container type and quantity, e.g. a CRO before container numbers exist.</div>}
              {o.type === "letter_head" && <div className="cms-row__hint">Ops pick a letterhead from the library; it replaces the template's header for that print.</div>}
              {o.type === "landscape" && <div className="cms-row__hint">When on, the page prints in landscape.</div>}
              {["text", "select", "table_input", "type_quantity", "record_picker"].includes(o.type) && (
                <Toggle checked={!!o.required} onChange={(required) => set(o.id, { required })} label="Required: Print stays blocked until it is filled" />
              )}
              <Row label="Group" hint="Options with the same group are shown together when ops print.">
                <TextInput value={o.group ?? ""} onChange={(group) => set(o.id, { group: group || undefined })} />
              </Row>
              <Row label="Help text" hint="Shown next to the option when ops print.">
                <TextInput value={o.help ?? ""} onChange={(help) => set(o.id, { help: help || undefined })} />
              </Row>
              <Row label="Field name">
                <code className="cms-code">{`{option.${o.id}}`}</code>
              </Row>
              {!readOnly && (
                <Button kind="link" size="small" danger onClick={() => onChange(options.filter((x) => x.id !== o.id))}>
                  Delete this option
                </Button>
              )}
            </div>
          )}
        </div>
      ))}
      {!readOnly && (
        <Button
          onClick={() => {
            const id = `opt_${Math.random().toString(36).slice(2, 7)}`;
            onChange([...options, { id, label: "New print option", type: "yes_no", default: false }]);
            setOpen(id);
          }}
        >
          + Add print option
        </Button>
      )}
    </div>
  );
}
