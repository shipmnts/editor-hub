import { parseRich, type Mark, type RichLine } from "./rich";
import type { FormatOptions } from "./formats";
import type { CSSProperties, ReactElement, ReactNode } from "react";
import { Barcode, QrCode } from "./barcode";
import { evaluateFormula, listValue } from "./formula";
import { safeSrc } from "./assets";
import { Block, canSee, canSeeFormula, Chip, conditionHolds, formatVisible, groupHolds, linesWithValues, listOf, TokenText, useRenderState, type Align, type BlockStyle, type RenderState } from "./render";
import type { CmsValues } from "./types";
import { converterFor, formatFormulaResult, formatValue, isEmpty, lookup, PRINTED_ON_KEY, splitTokens, type Condition, type RuleGroup, type Rules, type ValueFormat } from "./values";

type Common = { style?: BlockStyle; rules?: Rules };
type Editing = { editing: boolean; usedKeys: string[] };

export function resolveText(text: string, state: RenderState, item?: CmsValues): string {
  const { mode, values, index } = state;
  return splitTokens(text || "")
    .map((part) => {
      if (part.kind === "text") return part.text;
      if (part.kind === "formula") {
        if (mode === "names") return `[= ${part.expr}]`;
        if (!canSeeFormula(state, part.expr)) return "Ø";
        return formatFormulaResult(evaluateFormula(part.expr, { values, item, listOf: listOf(index), convert: converterFor(values), grouping: state.grouping }).value, state.grouping);
      }
      if (mode === "names") return `[${index[part.key]?.label ?? part.key}]`;
      if (!canSee(state, part.key)) return "Ø";
      return formatVisible(state, lookup(values, part.key, item), part.key, "auto", values, item);
    })
    .join("");
}

// rich: the text holds formatting markup (see rich.ts); off for designs saved before rich text existed.
export type TextProps = Common & { text: string; hide_empty_lines: boolean; rich?: boolean };

function Marked({ marks, children }: { marks: Mark[]; children: ReactNode }) {
  let out = children;
  if (marks.includes("u")) out = <u>{out}</u>;
  if (marks.includes("i")) out = <em>{out}</em>;
  if (marks.includes("b")) out = <strong>{out}</strong>;
  return <>{out}</>;
}

function RichText({ text, mask }: { text: string; mask?: Rules["if_cant_see"] }) {
  const line = (l: RichLine) =>
    l.inlines.map((x, i) => (
      <Marked key={i} marks={x.marks}>
        <TokenText text={x.text} mask={mask} />
      </Marked>
    ));
  return (
    <>
      {parseRich(text).map((b, i) =>
        b.kind === "p" ? (
          <div key={i} className="cms-rich__p" style={b.align ? { textAlign: b.align } : undefined}>
            {b.inlines.length ? line(b) : <br />}
          </div>
        ) : b.kind === "ul" ? (
          <ul key={i} className="cms-rich__list">
            {b.items.map((it, j) => (
              <li key={j} style={it.align ? { textAlign: it.align } : undefined}>
                {line(it)}
              </li>
            ))}
          </ul>
        ) : (
          <ol key={i} className="cms-rich__list" start={b.start}>
            {b.items.map((it, j) => (
              <li key={j} style={it.align ? { textAlign: it.align } : undefined}>
                {line(it)}
              </li>
            ))}
          </ol>
        )
      )}
    </>
  );
}

export function TextBlock(p: TextProps & Editing) {
  const state = useRenderState();
  const text = state.mode === "values" && p.hide_empty_lines ? linesWithValues(state, p.text) : p.text;
  return (
    <Block rules={p.rules} style={p.style} editing={p.editing} usedKeys={p.usedKeys}>
      <div className={`cms-text${p.rich ? " cms-text--rich" : ""}`}>{p.rich ? <RichText text={text} mask={p.rules?.if_cant_see} /> : <TokenText text={text} mask={p.rules?.if_cant_see} />}</div>
    </Block>
  );
}

export type FieldValue = { key: string; prefix?: string; suffix?: string };
export type LabelRule = { when: Condition; label: string };
export type FieldProps = Common & {
  box_no: string;
  label: string;
  label_position: "top" | "left" | "none";
  label_rules: LabelRule[];
  values: FieldValue[];
  format_options?: FormatOptions;
  join: "comma" | "space" | "newline" | "slash";
  format: ValueFormat;
  if_empty: "hide" | "hide_value" | "dash";
};

const JOIN: Record<FieldProps["join"], string> = { comma: ", ", space: " ", newline: "\n", slash: " / " };

export function FieldBlock(p: FieldProps & Editing) {
  const state = useRenderState();
  const { mode, values, index } = state;
  const filled = (p.values || []).filter((v) => v.key);
  const label = (mode === "values" && (p.label_rules || []).find((r) => r.when.key && conditionHolds(state, r.when))?.label) || p.label;
  let content: ReactElement | string;
  if (!filled.length) content = <span className="cms-placeholder">Pick a field</span>;
  else if (mode === "names")
    content = (
      <>
        {filled.map((v, i) => (
          <span key={i}>
            {i > 0 && JOIN[p.join]}
            {v.prefix}
            <Chip k={v.key} />
            {v.suffix}
          </span>
        ))}
      </>
    );
  else {
    const missing = filled.filter((v) => state.required?.includes(v.key) && canSee(state, v.key) && isEmpty(lookup(values, v.key)));
    const parts = filled
      .map((v) => {
        if (!canSee(state, v.key)) return p.rules?.if_cant_see === "blank" ? "" : "Ø";
        const text = formatVisible(state, lookup(values, v.key), v.key, p.format, values, undefined, p.format_options);
        return text ? `${v.prefix ?? ""}${text}${v.suffix ?? ""}` : "";
      })
      .filter(Boolean);
    const text = parts.join(JOIN[p.join]);
    if (missing.length)
      content = (
        <>
          {text && `${text}${JOIN[p.join]}`}
          {missing.map((v, i) => (
            <span key={v.key} className="cms-missing" title="Required: fill it on the record before printing">
              {i > 0 && JOIN[p.join]}
              {index[v.key]?.label ?? v.key}
            </span>
          ))}
        </>
      );
    else {
      if (!text && p.if_empty === "hide" && !p.editing) return null;
      content = text || (p.if_empty === "dash" ? "–" : "");
    }
  }
  const showLabel = p.label_position !== "none" && (label || p.box_no);
  return (
    <Block rules={p.rules} style={p.style} editing={p.editing} usedKeys={p.usedKeys}>
      <div className={`cms-field cms-field--${p.label_position}`}>
        {showLabel && (
          <span className="cms-field__label">
            {p.box_no && <b className="cms-field__no">{p.box_no}</b>}
            {label}
          </span>
        )}
        <span className="cms-field__value">{content}</span>
      </div>
    </Block>
  );
}

// height_mm with fit: a fixed box the image is fitted into (contain keeps it whole, cover fills and crops).
// if_missing: what prints when the field or upload has no image (the builder always shows a placeholder).
export type ImageProps = Common & {
  source: "upload" | "url" | "field";
  url: string;
  image_key: string;
  asset_id?: string;
  width_mm: number;
  height_mm?: number;
  fit?: "contain" | "cover" | "fill";
  border?: boolean;
  if_missing?: "nothing" | "text";
  missing_text?: string;
};

export function ImageBlock(p: ImageProps & Editing) {
  const state = useRenderState();
  const { mode, values, assets } = state;
  const src = p.source === "field" ? (mode === "values" && canSee(state, p.image_key) ? safeSrc(values[p.image_key]) : "") : p.source === "upload" ? assets?.[p.asset_id ?? ""] ?? "" : safeSrc(p.url);
  const box: CSSProperties = {
    width: `${p.width_mm}mm`,
    maxWidth: "100%",
    ...(p.height_mm ? { height: `${p.height_mm}mm`, objectFit: p.fit ?? "contain" } : {}),
    ...(p.border ? { border: "var(--cms-box-border, 0.6pt) solid #333", padding: "0.5mm" } : {}),
  };
  if (!src && mode === "values" && !p.editing) {
    if (p.if_missing !== "text" || !p.missing_text) return <></>;
    return (
      <Block rules={p.rules} style={p.style} editing={p.editing} usedKeys={p.usedKeys}>
        <span className="cms-image__missing">{p.missing_text}</span>
      </Block>
    );
  }
  return (
    <Block rules={p.rules} style={p.style} editing={p.editing} usedKeys={p.usedKeys}>
      {src ? (
        <img src={src} alt="" style={box} />
      ) : (
        <span className="cms-image__placeholder" style={{ width: `${p.width_mm}mm`, ...(p.height_mm ? { height: `${p.height_mm}mm` } : {}) }}>
          {p.source === "field" && p.image_key ? <Chip k={p.image_key} /> : p.source === "upload" && p.asset_id ? "Image not found" : "Logo / image"}
        </span>
      )}
    </Block>
  );
}

export type SignatureProps = Common & { label: string; above: string; below: string; space_mm: number; image_key: string };

export function SignatureBlock(p: SignatureProps & Editing) {
  const state = useRenderState();
  const { mode, values } = state;
  const img = p.image_key && mode === "values" && canSee(state, p.image_key) ? safeSrc(values[p.image_key]) : "";
  return (
    <Block rules={p.rules} style={{ align: "right", ...p.style }} editing={p.editing} usedKeys={p.usedKeys}>
      <div className="cms-signature">
        {p.above && (
          <div>
            <TokenText text={p.above} />
          </div>
        )}
        <div className="cms-signature__space" style={{ height: `${p.space_mm}mm` }}>
          {img && <img src={img} alt="" />}
        </div>
        <div className="cms-signature__line" />
        <div className="cms-signature__label">{p.label}</div>
        {p.below && (
          <div>
            <TokenText text={p.below} />
          </div>
        )}
      </div>
    </Block>
  );
}

// Colour, alignment and the space below come from the Style tab; length is a share of the width.
export type DividerProps = Common & { line: "solid" | "dashed" | "dotted" | "double"; thickness_pt: number; length_pct?: number; space_above_mm?: number };

export function DividerBlock(p: DividerProps & Editing) {
  const length = Math.min(100, Math.max(5, p.length_pct ?? 100));
  const align = p.style?.align ?? "left";
  return (
    <Block rules={p.rules} style={p.style} editing={p.editing} usedKeys={p.usedKeys}>
      <hr
        className="cms-divider"
        style={{
          borderTop: `${p.line === "double" ? Math.max(3, p.thickness_pt * 3) : p.thickness_pt}pt ${p.line} currentColor`,
          width: `${length}%`,
          marginTop: p.space_above_mm ? `${p.space_above_mm}mm` : undefined,
          marginLeft: align === "left" ? 0 : "auto",
          marginRight: align === "right" ? 0 : "auto",
        }}
      />
    </Block>
  );
}

export type CheckboxProps = Common & { label: string; ticked_when: RuleGroup; layout: "box_first" | "label_first" };

export function CheckboxBlock(p: CheckboxProps & Editing) {
  const state = useRenderState();
  const ticked = state.mode === "values" && (p.ticked_when?.rules || []).some((r) => r.key) && groupHolds(state, p.ticked_when);
  const box = <span className="cms-check__box">{ticked ? "✓" : ""}</span>;
  return (
    <Block rules={p.rules} style={p.style} editing={p.editing} usedKeys={p.usedKeys}>
      <span className="cms-check">
        {p.layout === "label_first" ? (
          <>
            <TokenText text={p.label} /> {box}
          </>
        ) : (
          <>
            {box} <TokenText text={p.label} />
          </>
        )}
      </span>
    </Block>
  );
}

// Terms are typed lines or a field; designs saved with source "clauses" print nothing (there is no clause library).
export type TermsProps = Common & {
  heading: string;
  source: "text" | "field" | "clauses";
  text?: string;
  clause_ids?: string[];
  text_key: string;
  numbered: boolean;
  // Long terms in two newspaper-style columns.
  columns?: 1 | 2;
};

export function TermsBlock(p: TermsProps & Editing) {
  const state = useRenderState();
  const { mode, values } = state;
  let items: string[];
  if (p.source === "text") items = (p.text || "").split("\n").filter((l) => l.trim());
  else if (p.source === "clauses" || mode === "names") items = [];
  else if (!canSee(state, p.text_key)) items = p.rules?.if_cant_see === "blank" ? [] : ["Ø"];
  else items = String(values[p.text_key] ?? "").split("\n").filter((l) => l.trim());
  const line = (t: string) => (p.source === "text" ? <TokenText text={t} /> : t);
  return (
    <Block rules={p.rules} style={p.style} editing={p.editing} usedKeys={p.usedKeys}>
      {p.heading && <div className="cms-terms__heading">{p.heading}</div>}
      {p.source === "field" && mode === "names" ? (
        <Chip k={p.text_key} />
      ) : items.length ? (
        p.numbered ? (
          <ol className="cms-terms" style={p.columns === 2 ? { columnCount: 2, columnGap: "6mm" } : undefined}>
            {items.map((t, i) => (
              <li key={i}>{line(t)}</li>
            ))}
          </ol>
        ) : (
          <div className="cms-terms" style={p.columns === 2 ? { columnCount: 2, columnGap: "6mm" } : undefined}>
            {items.map((t, i) => (
              <p key={i}>{line(t)}</p>
            ))}
          </div>
        )
      ) : (
        p.editing && <span className="cms-placeholder">{p.source === "clauses" ? "The clause library was removed: choose Typed here and type the terms" : "Type the terms, one per line"}</span>
      )}
    </Block>
  );
}

// start_at: the number the first page shows (e.g. 2 when a cover letter is printed separately).
export type PageNoProps = Common & { text: string; date_format: ValueFormat; start_at?: number };

// The local clock as an ISO date-time. toISOString() is UTC, which is still yesterday in the early morning east of it.
function localNow(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function PageNoBlock(p: PageNoProps & Editing) {
  const { page, values } = useRenderState();
  const today = formatValue(values[PRINTED_ON_KEY] || localNow(), { key: "", label: "", type: "date", groupLabel: "" }, p.date_format === "auto" ? "date" : p.date_format);
  const offset = (p.start_at ?? 1) - 1;
  const numbers: Record<string, number> = { "{page}": (page?.number ?? 1) + offset, "{pages}": (page?.total ?? 1) + offset };
  // data-cms-field lets the Word file use real page-number fields (they follow edits made in Word); a block that
  // starts at another number keeps typed numbers, which a plain field cannot offset.
  const parts = (p.text || "").replace(/\{today\}/g, today).split(/(\{page\}|\{pages\})/);
  return (
    <Block rules={p.rules} style={p.style} editing={p.editing} usedKeys={p.usedKeys}>
      {parts.map((part, i) =>
        part === "{page}" || part === "{pages}" ? (
          <span key={i} data-cms-field={offset ? undefined : part === "{page}" ? "page" : "pages"}>
            {numbers[part]}
          </span>
        ) : (
          part && <TokenText key={i} text={part} />
        )
      )}
    </Block>
  );
}

export type QrProps = Common & { kind: "qr" | "barcode"; content: string; size_mm: number; caption: string };

export function QrBlock(p: QrProps & Editing) {
  const state = useRenderState();
  const text = resolveText(p.content, state);
  const box: CSSProperties = p.kind === "qr" ? { width: `${p.size_mm}mm`, height: `${p.size_mm}mm` } : { width: `${p.size_mm * 2.5}mm`, height: `${p.size_mm * 0.6}mm` };
  return (
    <Block rules={p.rules} style={p.style} editing={p.editing} usedKeys={p.usedKeys}>
      <span className="cms-qr" style={box}>
        {p.kind === "qr" ? <QrCode text={text} /> : <Barcode text={text} />}
      </span>
      {p.caption && (
        <div className="cms-qr__caption">
          <TokenText text={p.caption} />
        </div>
      )}
    </Block>
  );
}

export type RouteProps = Common & { stops_list: string; stop_text: string; date_text: string; wrap_after: number };

export function RouteBlock(p: RouteProps & Editing) {
  const { mode, values, index } = useRenderState();
  const items: (CmsValues | undefined)[] = mode === "values" ? listValue(values[p.stops_list]) : [undefined, undefined, undefined];
  const rows: (CmsValues | undefined)[][] = [];
  items.forEach((it, i) => {
    if (i % Math.max(1, p.wrap_after) === 0) rows.push([]);
    rows[rows.length - 1].push(it);
  });
  return (
    <Block rules={p.rules} style={p.style} editing={p.editing} usedKeys={p.usedKeys}>
      {!p.stops_list ? (
        <span className="cms-placeholder">Pick the list of stops</span>
      ) : (
        rows.map((row, r) => (
          <div key={r} className="cms-route">
            {row.map((item, i) => (
              <span key={i} className="cms-route__item">
                {(r > 0 || i > 0) && <span className="cms-route__arrow">→</span>}
                <span className="cms-route__stop">
                  <span className="cms-route__name">{mode === "names" && i === 0 && r === 0 ? <TokenText text={p.stop_text} /> : <TokenText text={p.stop_text} item={item} />}</span>
                  {p.date_text && (
                    <span className="cms-route__date">
                      <TokenText text={p.date_text} item={item} />
                    </span>
                  )}
                </span>
              </span>
            ))}
            {mode === "names" && r === 0 && <span className="cms-route__hint">… one stop for each {index[p.stops_list]?.label ?? p.stops_list}</span>}
          </div>
        ))
      )}
    </Block>
  );
}

export type StampProps = Common & {
  source: "text" | "image" | "upload";
  text: string;
  url: string;
  // 100 = solid; lower lets the text under the stamp show through.
  opacity_pct?: number;
  asset_id?: string;
  size_mm: number;
  right_mm: number;
  bottom_mm: number;
  rotate: number;
  color: string;
};

export function StampVisual(p: StampProps) {
  const { assets } = useRenderState();
  const img = p.source === "upload" ? assets?.[p.asset_id ?? ""] ?? "" : p.source === "image" ? safeSrc(p.url) : "";
  const style: CSSProperties = {
    right: `${p.right_mm}mm`,
    bottom: `${p.bottom_mm}mm`,
    width: `${p.size_mm}mm`,
    height: `${p.size_mm}mm`,
    transform: `rotate(${p.rotate}deg)`,
    color: p.color,
    borderColor: p.color,
    ...(p.opacity_pct !== undefined && p.opacity_pct < 100 ? { opacity: Math.max(5, p.opacity_pct) / 100 } : {}),
  };
  return (
    <div className="cms-stamp" style={style}>
      {img ? (
        <img src={img} alt="" />
      ) : (
        <span className="cms-stamp__text">
          <TokenText text={p.text} />
        </span>
      )}
    </div>
  );
}

export type WatermarkProps = Common & { text: string; opacity: number; size_pt: number; rotate: number };

export function WatermarkVisual(p: WatermarkProps) {
  return (
    <div className="cms-watermark" style={{ opacity: p.opacity / 100, fontSize: `${p.size_pt}pt`, transform: `translate(-50%, -50%) rotate(${p.rotate}deg)` }}>
      <TokenText text={p.text} />
    </div>
  );
}

// Pinned items are drawn by the page; in the flow they leave only a marker while editing.
export function PinnedMarker({ label, rules, editing, usedKeys }: { label: string; rules?: Rules; editing: boolean; usedKeys: string[] }) {
  if (!editing) return null;
  return (
    <Block rules={rules} editing={editing} usedKeys={usedKeys}>
      <div className="cms-pinned-marker">Pinned · {label}</div>
    </Block>
  );
}

export const align = (a?: Align): BlockStyle => (a ? { align: a } : {});

export type BadgeItem = { label: string; when?: Condition };
export type BadgesProps = Common & { items: BadgeItem[]; look: "pill" | "box" };

export function BadgesBlock(p: BadgesProps & Editing) {
  const state = useRenderState();
  const shown = (p.items || []).filter((b) => b.label && (state.mode === "names" || !b.when?.key || conditionHolds(state, b.when)));
  if (!shown.length && !p.editing) return null;
  return (
    <Block rules={p.rules} style={p.style} editing={p.editing} usedKeys={p.usedKeys}>
      <span className="cms-badges">
        {shown.map((b, i) => (
          <span key={i} className={`cms-badge-print cms-badge-print--${p.look}`}>
            <TokenText text={b.label} />
          </span>
        ))}
        {!shown.length && <span className="cms-placeholder">Add badges in Content</span>}
      </span>
    </Block>
  );
}

// Text running along the left or right page margin on every page (or the first page only): "ORIGINAL", a document
// reference, a legal line. Placed by the pager like a stamp, so it never moves the content.
export type MarginTextProps = Common & {
  text: string;
  side: "left" | "right";
  direction: "up" | "down";
  position: "top" | "middle" | "bottom";
  // From the paper's side edge to the middle of the text, and from the top / bottom edge to where the text may run.
  offset_mm: number;
  inset_mm: number;
  size_pt: number;
  bold: boolean;
  color: string;
};

export const pageTokens = (text: string, page: number, total: number) => (text || "").replace(/\{page\}/g, String(page)).replace(/\{pages\}/g, String(total));

export function MarginTextVisual(p: MarginTextProps) {
  const { page } = useRenderState();
  const box: CSSProperties = {
    top: `${p.inset_mm}mm`,
    bottom: `${p.inset_mm}mm`,
    [p.side]: `${p.offset_mm}mm`,
    justifyContent: p.position === "top" ? "flex-start" : p.position === "bottom" ? "flex-end" : "center",
  };
  const text: CSSProperties = {
    writingMode: "vertical-rl",
    transform: `translateX(${p.side === "left" ? "-50%" : "50%"})${p.direction === "up" ? " rotate(180deg)" : ""}`,
    fontSize: `${p.size_pt}pt`,
    fontWeight: p.bold ? 700 : 400,
    color: p.color,
  };
  return (
    <div className="cms-margin" style={box}>
      <span style={text}>
        <TokenText text={pageTokens(p.text, page?.number ?? 1, page?.total ?? 1)} />
      </span>
    </div>
  );
}
