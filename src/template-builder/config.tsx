import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { onDesignPage, PAGE_BREAK, pageLists, pageNumbers, sheetLabel } from "./pages";
import { canvasSheets } from "./cellFocus";
import { ActionMenu, ColumnResizer, edgesOf, GridLabels, type MenuItem } from "./canvasTools";
import { columnFocus, textEditing } from "./cellFocus";
import { toPercents } from "./grid";
import { layoutCanvasPages, SHEET_GAP_MM, type CanvasPages } from "./canvasPages";
import { PAPER_MM, pageSize, type Paper } from "./paper";
import { safeSrc } from "./assets";
import { SAFE_COLOR } from "./safe";
import type { Config } from "@puckeditor/core";
import {
  BadgesBlock,
  CheckboxBlock,
  DividerBlock,
  FieldBlock,
  ImageBlock,
  PageNoBlock,
  PinnedMarker,
  QrBlock,
  RouteBlock,
  SignatureBlock,
  StampVisual,
  MarginTextVisual,
  type MarginTextProps,
  TermsBlock,
  TextBlock,
  WatermarkVisual,
  type BadgesProps,
  type CheckboxProps,
  type DividerProps,
  type FieldProps,
  type ImageProps,
  type PageNoProps,
  type QrProps,
  type RouteProps,
  type SignatureProps,
  type StampProps,
  type TermsProps,
  type TextProps,
  type WatermarkProps,
} from "./blocks";
import { CanvasContext, RenderContext, Block, canSee, Chip, TokenText, useRenderState, type BlockStyle, type CanvasApi } from "./render";
import { CellTyping, TableBlock, tableDefaults, type TableProps } from "./table";
import {
  COLUMN_SLOTS,
  COLUMN_TYPES,
  columnPercents,
  columnsDefaults,
  equalWidths,
  insertColumn,
  MAX_COLUMNS,
  removeColumn,
  rowLike,
  type ColumnsProps,
  type ColumnStyle,
} from "./columns";
import type { CmsComponentData, CmsPrintOption } from "./types";
import { componentVariables, evaluateGroup, isEmpty, type NumberGrouping, type Rules } from "./values";

export type SpacerProps = { height_mm: number; collapse_if_next_hidden?: boolean; rules?: Rules; style?: BlockStyle };
export type PageBreakProps = { rules?: Rules; style?: BlockStyle };
export type LetterheadLine = "name" | "address" | "tax" | "phone";
export type LetterheadProps = {
  source: "company" | "branch" | "library";
  part_id: string;
  layout: "left" | "center" | "right";
  logo: "field" | "url" | "upload" | "none";
  // The uploaded logo (logo "upload").
  logo_asset_id?: string;
  logo_key: string;
  logo_url: string;
  logo_mm: number;
  name: string;
  address: string;
  tax: string;
  phone: string;
  show: Record<LetterheadLine, boolean>;
  height_mm: number;
  divider: "none" | "thin" | "thick";
  rules?: Rules;
  style?: BlockStyle;
};
// Header and Footer are bands: what is inside them prints at the top / bottom of every page.
export type BandProps = { items: CmsComponentData[]; divider: "none" | "thin" | "thick"; rules?: Rules; style?: BlockStyle };
export type RootProps = {
  title?: string;
  paper: Paper;
  orientation: "portrait" | "landscape";
  margin_mm: number;
  base_pt: number;
  font: string;
  min_left_mm: number;
  print_options: CmsPrintOption[];
  // Record fields that must have a value before the document can print.
  required_keys?: string[];
  accent: string;
  box_border: "thin" | "normal" | "thick" | "none";
  height_mm?: number;
  // How a formula's number is grouped when it has no format of its own: 12,34,567 or 1,234,567.
  number_grouping?: NumberGrouping;
};

export { PAPER_MM, pageSize };

export const COMPONENT_LABELS: Record<string, string> = {
  Header: "Header",
  Footer: "Footer",
  Table: "Table",
  Letterhead: "Letterhead",
  Badges: "Badges",
  Text: "Text",
  Field: "Field",
  Image: "Image / logo",
  Signature: "Signature",
  Stamp: "Stamp / seal",
  Watermark: "Watermark",
  MarginText: "Margin text",
  Terms: "Terms",
  Checkbox: "Checkbox",
  Qr: "QR / barcode",
  Route: "Route strip",
  PageNo: "Page no. / date",
  Divider: "Divider",
  Spacer: "Spacer",
  PageBreak: "Page break",
  ...Object.fromEntries(Object.keys(COLUMN_TYPES).map((t) => [t, "Columns"])),
};

export const PINNED_TYPES = ["Stamp", "Watermark", "MarginText"];
export const BAND_TYPES = ["Header", "Footer"];
const COLUMN_TYPE_NAMES = Object.keys(COLUMN_TYPES);

export const letterheadDefaults = (): Omit<LetterheadProps, "rules" | "style"> => ({
  source: "company",
  part_id: "",
  layout: "left",
  logo: "field",
  logo_key: "",
  logo_url: "",
  logo_mm: 18,
  name: "Company name",
  address: "Address",
  tax: "",
  phone: "",
  show: { name: true, address: true, tax: true, phone: false },
  height_mm: 0,
  divider: "thin",
});

const onPage = (rules: Rules | undefined, page: number, total: number, designPage?: number) => {
  if (designPage !== undefined && !onDesignPage(rules, designPage)) return false;
  const on = rules?.print_on ?? "every";
  if (on === "first") return page === 1;
  if (on === "not_first") return page > 1;
  if (on === "last") return page === total;
  return true;
};

export const rootDefaults = (): RootProps => ({
  paper: "A4",
  orientation: "portrait",
  margin_mm: 12,
  base_pt: 9,
  font: "Arial",
  min_left_mm: 0,
  print_options: [],
  accent: "#1f3a5f",
  box_border: "normal",
});

const finite = (v: unknown, fallback: number, min: number, max: number) => {
  const n = typeof v === "number" || (typeof v === "string" && v.trim() !== "") ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const SAFE_FONT = /^[\w\s,'"-]{1,120}$/;
const has = (o: object, k: unknown) => typeof k === "string" && Object.prototype.hasOwnProperty.call(o, k);

// The saved root is design JSON a user can edit, and its values reach CSS, so every one is checked here once.
export function resolveRoot(props: Partial<RootProps> | undefined): RootProps {
  const base = { ...rootDefaults(), ...props } as RootProps;
  const d = rootDefaults();
  return {
    ...base,
    paper: has(PAPER_MM, base.paper) ? base.paper : d.paper,
    orientation: base.orientation === "landscape" ? "landscape" : "portrait",
    margin_mm: finite(base.margin_mm, d.margin_mm, 0, 100),
    base_pt: finite(base.base_pt, d.base_pt, 4, 72),
    min_left_mm: finite(base.min_left_mm, d.min_left_mm, 0, 300),
    font: typeof base.font === "string" && SAFE_FONT.test(base.font) ? base.font : base.font === "" ? "" : d.font,
    accent: typeof base.accent === "string" && SAFE_COLOR.test(base.accent.trim()) ? base.accent.trim() : d.accent,
    box_border: has(BORDER_PT, base.box_border) ? base.box_border : d.box_border,
    number_grouping: base.number_grouping === "international" ? "international" : "indian",
    print_options: Array.isArray(base.print_options) ? base.print_options : [],
    ...(base.height_mm === undefined ? {} : { height_mm: finite(base.height_mm, 0, 0, 2000) }),
  };
}

const BORDER_PT: Record<RootProps["box_border"], string> = { thin: "0.4pt", normal: "0.6pt", thick: "1pt", none: "0" };

// Page & theme values the blocks read through CSS variables, so the canvas, preview and outputs match.
export function themeVars(root: Partial<RootProps>): Record<string, string> {
  return { "--cms-print-accent": root.accent || "#1f3a5f", "--cms-box-border": BORDER_PT[root.box_border ?? "normal"] ?? "0.6pt" };
}


const rulesOnce: Rules = { print_on: "once" };
const used = (props: Record<string, unknown>) => componentVariables({ type: "", props: { ...props, id: "" } } as CmsComponentData);

type PuckArgs = { puck: { isEditing: boolean } };
const editing = (p: PuckArgs) => !!p.puck?.isEditing;

// collapse_if_next_hidden: the space only prints when the block after it prints (no gap above a hidden section).
// The list of blocks holding the block with this id: the page's content, or a column / band slot inside a block.
function siblingsOf(list: CmsComponentData[], id: string): CmsComponentData[] | null {
  if (list.some((c) => c?.props?.id === id)) return list;
  for (const c of list) {
    for (const v of Object.values(c?.props ?? {})) {
      if (!Array.isArray(v) || !v.some((x) => x && typeof x === "object" && "type" in x && "props" in x)) continue;
      const found = siblingsOf(v as CmsComponentData[], id);
      if (found) return found;
    }
  }
  return null;
}

export function SpacerBlock({ id, height_mm, collapse_if_next_hidden, rules, style, editing: isEditing }: SpacerProps & { id?: string; editing: boolean }) {
  const state = useRenderState();
  const { mode, values, user, content = [] } = state;
  if (collapse_if_next_hidden && mode === "values" && !isEditing && id) {
    const list = siblingsOf(content, id) ?? [];
    const next = list[list.findIndex((c) => c.props.id === id) + 1];
    if (next) {
      // Hidden the same way Block hides it: its rule (unless its fallback text prints), its permission, or a field
      // the user cannot see when it is set to hide.
      const r = (next.props.rules || {}) as Rules;
      const permissionOk = !r.permission || !user || user.permissions.includes(r.permission);
      const ruleOk = !r.show_when || evaluateGroup(r.show_when, values);
      const fieldHidden = r.if_cant_see === "hide" && componentVariables(next).some((k) => !canSee(state, k));
      if (!permissionOk || fieldHidden || (!ruleOk && !r.otherwise)) return <></>;
    }
  }
  return (
    <Block rules={rules} style={style} editing={isEditing}>
      <div style={{ height: `${height_mm}mm` }} />
    </Block>
  );
}

// One component per palette tile ("1 Column", "2 Columns" …); they differ only in the layout they start with.
function columnsComponent(type: keyof typeof COLUMN_TYPES) {
  return {
    label: "Columns",
    // A column holds any block except bands, page breaks and another row of columns.
    fields: Object.fromEntries(COLUMN_SLOTS.map((s) => [s, { type: "slot", disallow: [...BAND_TYPES, ...COLUMN_TYPE_NAMES, "PageBreak"] }])) as never,
    defaultProps: { ...columnsDefaults(COLUMN_TYPES[type].layout), style: {}, rules: rulesOnce } as ColumnsBlockProps,
    render: ({ puck, id, ...p }: ColumnsBlockProps & PuckArgs & { id: string }) => <ColumnsBlock {...(p as ColumnsBlockProps)} id={id} editing={editing({ puck })} />,
  };
}

export const builderConfig: Config<{
  components: {
    Header: BandProps;
    Footer: BandProps;
    Table: TableProps;
    Letterhead: LetterheadProps;
    Badges: BadgesProps;
    Text: TextProps;
    Field: FieldProps;
    Image: ImageProps;
    Signature: SignatureProps;
    Stamp: StampProps;
    Watermark: WatermarkProps;
    Terms: TermsProps;
    Checkbox: CheckboxProps;
    Qr: QrProps;
    Route: RouteProps;
    PageNo: PageNoProps;
    Divider: DividerProps;
    Spacer: SpacerProps;
    PageBreak: PageBreakProps;
    MarginText: MarginTextProps;
    Columns1: ColumnsBlockProps;
    Columns2: ColumnsBlockProps;
    Columns3: ColumnsBlockProps;
    Columns37: ColumnsBlockProps;
  };
  root: RootProps;
}> = {
  root: {
    defaultProps: rootDefaults(),
    // The root only renders on the builder's canvas (preview, PDF and the server use their own page renderers).
    render: ({ children, puck: _puck, ...root }) => (
      <PageFrame root={root as unknown as RootProps} sheets>
        {children}
      </PageFrame>
    ),
  },
  components: {
    Table: {
      label: "Table",
      defaultProps: tableDefaults(),
      render: ({ puck, id, ...p }) => <TableBlock {...(p as TableProps)} id={id} editing={editing({ puck })} usedKeys={used(p)} />,
    },
    Columns1: columnsComponent("Columns1"),
    Columns2: columnsComponent("Columns2"),
    Columns3: columnsComponent("Columns3"),
    Columns37: columnsComponent("Columns37"),
    Header: {
      label: "Header",
      fields: { items: { type: "slot", disallow: BAND_TYPES } } as never,
      defaultProps: { items: [], divider: "none", style: {}, rules: { print_on: "every" } },
      render: ({ puck, id, ...p }) => <BandBlock kind="header" {...(p as unknown as BandProps)} editing={editing({ puck })} />,
    },
    Footer: {
      label: "Footer",
      fields: { items: { type: "slot", disallow: BAND_TYPES } } as never,
      defaultProps: { items: [], divider: "none", style: {}, rules: { print_on: "every" } },
      render: ({ puck, id, ...p }) => <BandBlock kind="footer" {...(p as unknown as BandProps)} editing={editing({ puck })} />,
    },
    Letterhead: {
      label: "Letterhead",
      defaultProps: { ...letterheadDefaults(), style: {}, rules: { print_on: "every" } },
      render: ({ puck, id, ...p }) => <LetterheadBlock {...p} editing={editing({ puck })} usedKeys={used(p)} />,
    },
    Badges: {
      label: "Badges",
      defaultProps: { items: [{ label: "DG cargo", when: { key: "", op: "is_true" } }], look: "pill", style: {}, rules: rulesOnce },
      render: ({ puck, id, ...p }) => <BadgesBlock {...p} editing={editing({ puck })} usedKeys={used(p)} />,
    },
    Text: {
      label: "Text",
      defaultProps: { text: "Text", hide_empty_lines: false, style: {}, rules: rulesOnce },
      render: ({ puck, id, ...p }) => <TextOnCanvas {...p} id={id} editing={editing({ puck })} usedKeys={used(p)} />,
    },
    Field: {
      label: "Field",
      defaultProps: {
        box_no: "",
        label: "Label",
        label_position: "left",
        label_rules: [],
        values: [{ key: "" }],
        join: "comma",
        format: "auto",
        if_empty: "dash",
        style: {},
        rules: rulesOnce,
      },
      render: ({ puck, id, ...p }) => <FieldBlock {...p} editing={editing({ puck })} usedKeys={used(p)} />,
    },
    Image: {
      label: "Image / logo",
      defaultProps: { source: "url", url: "", image_key: "", width_mm: 40, style: {}, rules: rulesOnce },
      render: ({ puck, id, ...p }) => <ImageBlock {...p} editing={editing({ puck })} usedKeys={used(p)} />,
    },
    Signature: {
      label: "Signature",
      defaultProps: { label: "Authorised Signatory", above: "", below: "", space_mm: 14, image_key: "", style: { align: "right" }, rules: rulesOnce },
      render: ({ puck, id, ...p }) => <SignatureBlock {...p} editing={editing({ puck })} usedKeys={used(p)} />,
    },
    Stamp: {
      label: "Stamp / seal",
      defaultProps: {
        source: "text",
        text: "APPROVED",
        url: "",
        size_mm: 28,
        right_mm: 24,
        bottom_mm: 28,
        rotate: -12,
        color: "#1a5bd6",
        style: {},
        rules: { print_on: "last" },
      },
      render: ({ puck, id, ...p }) => (
        <PinnedMarker label={`Stamp · ${p.right_mm} mm from right, ${p.bottom_mm} mm from bottom`} rules={p.rules} editing={editing({ puck })} usedKeys={used(p)} />
      ),
    },
    MarginText: {
      label: "Margin text",
      defaultProps: {
        text: "ORIGINAL",
        side: "left",
        direction: "up",
        position: "middle",
        offset_mm: 6,
        inset_mm: 15,
        size_pt: 8,
        bold: true,
        color: "#555555",
        style: {},
        rules: { print_on: "every" },
      },
      render: ({ puck, id, ...p }) => (
        <PinnedMarker
          label={`Margin text “${p.text}” · ${p.side}, reads ${p.direction === "up" ? "upwards" : "downwards"}, ${p.offset_mm} mm from the edge`}
          rules={p.rules}
          editing={editing({ puck })}
          usedKeys={used(p)}
        />
      ),
    },
    Watermark: {
      label: "Watermark",
      defaultProps: { text: "DRAFT", opacity: 9, size_pt: 96, rotate: -35, style: {}, rules: { print_on: "every" } },
      render: ({ puck, id, ...p }) => <PinnedMarker label={`Watermark “${p.text}” behind every page`} rules={p.rules} editing={editing({ puck })} usedKeys={used(p)} />,
    },
    Terms: {
      label: "Terms",
      defaultProps: { heading: "Terms and Conditions", source: "text", text: "", text_key: "", numbered: true, style: {}, rules: rulesOnce },
      render: ({ puck, id, ...p }) => <TermsBlock {...p} editing={editing({ puck })} usedKeys={used(p)} />,
    },
    Checkbox: {
      label: "Checkbox",
      defaultProps: { label: "Label", ticked_when: { match: "all", rules: [] }, layout: "box_first", style: {}, rules: rulesOnce },
      render: ({ puck, id, ...p }) => <CheckboxBlock {...p} editing={editing({ puck })} usedKeys={used(p)} />,
    },
    Qr: {
      label: "QR / barcode",
      defaultProps: { kind: "qr", content: "", size_mm: 22, caption: "", style: {}, rules: rulesOnce },
      render: ({ puck, id, ...p }) => <QrBlock {...p} editing={editing({ puck })} usedKeys={used(p)} />,
    },
    Route: {
      label: "Route strip",
      defaultProps: { stops_list: "", stop_text: "", date_text: "", wrap_after: 6, style: {}, rules: rulesOnce },
      render: ({ puck, id, ...p }) => <RouteBlock {...p} editing={editing({ puck })} usedKeys={used(p)} />,
    },
    PageNo: {
      label: "Page no. / date",
      defaultProps: { text: "Page {page} of {pages}", date_format: "date", style: { align: "right", size: "S" }, rules: { print_on: "every" } },
      render: ({ puck, id, ...p }) => <PageNoBlock {...p} editing={editing({ puck })} usedKeys={used(p)} />,
    },
    Divider: {
      label: "Divider",
      defaultProps: { line: "solid", thickness_pt: 0.75, style: {}, rules: rulesOnce },
      render: ({ puck, id, ...p }) => <DividerBlock {...p} editing={editing({ puck })} usedKeys={used(p)} />,
    },
    Spacer: {
      label: "Spacer",
      defaultProps: { height_mm: 5, style: {}, rules: rulesOnce },
      render: ({ puck, id, ...p }) => <SpacerBlock {...p} id={id} editing={editing({ puck })} />,
    },
    PageBreak: {
      label: "Page break",
      defaultProps: { style: {}, rules: rulesOnce },
      render: ({ puck, id }) => (editing({ puck }) ? <PageBreakMarker id={id} /> : <div className="cms-pagebreak--print" />),
    },
  },
};

// On the canvas a Page break sits at the top of the sheet it opens and names the page it starts.
function PageBreakMarker({ id }: { id: string }) {
  const { content = [] } = useRenderState();
  const i = content.findIndex((c) => c.type === PAGE_BREAK && c.props.id === id);
  const page = i < 0 ? null : pageNumbers(content)[i];
  return <div className="cms-pagebreak">{page ? `Page ${page} starts here · drop blocks below this line` : "Page break · everything after this starts on a new page"}</div>;
}

const STATIC_PUCK = { isEditing: false, metadata: {}, renderDropZone: () => null, dragRef: null };

// Renders components outside Puck (page parts, the paginated preview, Test PDF / Word).
export function StaticBlock({ component }: { component: CmsComponentData }) {
  const def = (builderConfig.components as unknown as Record<string, { render: (p: Record<string, unknown>) => ReactNode }>)[component.type];
  if (!def) return null;
  return <>{def.render({ ...component.props, puck: STATIC_PUCK, editMode: false })}</>;
}

export function PinnedLayer({ content, page, total }: { content: CmsComponentData[]; page: number; total: number }) {
  const { mode, values, user } = useRenderState();
  return (
    <>
      {content
        .filter((c) => PINNED_TYPES.includes(c.type))
        .filter((c) => {
          const rules = (c.props.rules || {}) as Rules;
          if (mode === "values" && !evaluateGroup(rules.show_when, values)) return false;
          // Pinned items are drawn outside Block, so its permission check is made here.
          if (mode !== "names" && rules.permission && user && !user.permissions.includes(rules.permission)) return false;
          const on = rules.print_on ?? "once";
          if (on === "first" || on === "once") return page === 1;
          if (on === "last") return page === total;
          if (on === "not_first") return page > 1;
          return true;
        })
        .map((c) =>
          c.type === "Stamp" ? (
            <StampVisual key={c.props.id} {...(c.props as unknown as StampProps)} />
          ) : c.type === "MarginText" ? (
            <MarginTextVisual key={c.props.id} {...(c.props as unknown as MarginTextProps)} />
          ) : (
            <WatermarkVisual key={c.props.id} {...(c.props as unknown as WatermarkProps)} />
          )
        )}
    </>
  );
}

export function PartView({ id, kind }: { id: string; kind: "headers" | "footers" }) {
  const { parts } = useRenderState();
  const part = parts[kind].find((p) => p.id === id);
  if (!part) return null;
  return (
    <div className={`cms-part cms-part--${kind}`}>
      {part.content.map((c) => (
        <StaticBlock key={c.props.id} component={c} />
      ))}
    </div>
  );
}

const DIVIDER_PT = { none: "0", thin: "0.6pt", thick: "1.6pt" };

function LetterheadBlock(p: LetterheadProps & { editing: boolean; usedKeys: string[] }) {
  const state = useRenderState();
  const { mode, values, assets } = state;
  const partId = state.letterHead || (p.source === "library" ? p.part_id || state.parts.headers[0]?.id || "" : "");
  const divider = p.divider && p.divider !== "none" ? { borderBottom: `${DIVIDER_PT[p.divider]} solid var(--cms-print-accent)`, paddingBottom: "2mm" } : {};
  if (partId || p.source === "library")
    return (
      <Block rules={p.rules} style={p.style} editing={p.editing}>
        {partId ? <PartView id={partId} kind="headers" /> : <span className="cms-placeholder">No letterhead in the library</span>}
      </Block>
    );
  const logoSrc =
    p.logo === "url" ? safeSrc(p.logo_url) : p.logo === "upload" ? assets?.[p.logo_asset_id ?? ""] ?? "" : p.logo === "field" && mode === "values" && canSee(state, p.logo_key) ? safeSrc(values[p.logo_key]) : "";
  const logo =
    p.logo === "none" || (!logoSrc && mode === "values") ? null : logoSrc ? (
      <img className="cms-lh__logo" src={logoSrc} alt="" style={{ width: `${p.logo_mm}mm` }} />
    ) : (
      <span className="cms-image__placeholder cms-lh__logo" style={{ width: `${p.logo_mm}mm`, height: `${p.logo_mm * 0.6}mm` }}>
        {p.logo === "field" && p.logo_key ? <Chip k={p.logo_key} /> : "Logo"}
      </span>
    );
  const show = p.show || letterheadDefaults().show;
  const line = (k: LetterheadLine) => {
    const text = p[k];
    if (!show[k] || !text) return null;
    if (mode === "values" && /\{[^{}]+\}/.test(text) && text.match(/\{([^{}=\s]+)\}/g)?.every((t) => isEmpty(values[t.slice(1, -1)]))) return null;
    return (
      <div key={k} className={`cms-lh__${k}`}>
        <TokenText text={text} />
      </div>
    );
  };
  return (
    <Block rules={p.rules} style={p.style} editing={p.editing} usedKeys={p.usedKeys}>
      <div className={`cms-lh cms-lh--${p.layout}`} style={{ minHeight: p.height_mm ? `${p.height_mm}mm` : undefined, ...divider }}>
        {logo}
        <div className="cms-lh__text">{(["name", "address", "tax", "phone"] as LetterheadLine[]).map(line)}</div>
      </div>
    </Block>
  );
}

function bandBorder(kind: "header" | "footer", divider: BandProps["divider"]) {
  if (!divider || divider === "none") return {};
  return kind === "header"
    ? { borderBottom: `${DIVIDER_PT[divider]} solid var(--cms-print-accent)`, paddingBottom: "1.5mm", marginBottom: "2mm" }
    : { borderTop: `${DIVIDER_PT[divider]} solid var(--cms-print-accent)`, paddingTop: "1.5mm", marginTop: "2mm" };
}

type SlotRender = (props: { className?: string; minEmptyHeight?: number }) => ReactNode;

export type ColumnsBlockProps = ColumnsProps & { style: BlockStyle; rules: Rules };

const LINE = "var(--cms-box-border, 0.6pt) solid #333";

const OWN_CELLS = ":scope > tbody > tr > td";

// A new Text block in a column of the row `rowId`, with its typing box open from the start (start: keys already typed).
function openTextIn(canvas: CanvasApi, rowId: string, slot: string, index: number, start: string) {
  const textId = `Text-${Math.random().toString(36).slice(2, 10)}`;
  textEditing.set({ id: textId, start, row: rowId });
  canvas.insertIn(rowId, slot, index, "Text", { text: "", id: textId });
}
const within = (el: Element, x: number, y: number) => {
  const r = el.getBoundingClientRect();
  return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
};

// The look of one column: the row's alignment, gap and lines, then the column's own fill, padding, alignment and box.
function columnCss(p: ColumnsBlockProps, i: number, count: number): CSSProperties {
  const gap = Math.max(0, p.gap_mm ?? 0);
  const own: ColumnStyle = p.col_styles?.[i] ?? {};
  const first = i === 0;
  const last = i === count - 1;
  const lineLeft = !first && (p.lines === "between" || p.lines === "all");
  const pad = own.padding_mm !== undefined ? `${Math.max(0, own.padding_mm)}mm` : undefined;
  return {
    verticalAlign: own.valign ?? p.valign ?? "top",
    paddingLeft: pad ?? (first ? (p.lines === "all" ? "1.5mm" : 0) : `${gap / 2}mm`),
    paddingRight: pad ?? (last ? (p.lines === "all" ? "1.5mm" : 0) : `${gap / 2}mm`),
    ...(pad ? { paddingTop: pad, paddingBottom: pad } : {}),
    ...(lineLeft ? { borderLeft: LINE } : {}),
    ...(own.border === "box" ? { border: LINE } : {}),
    ...(own.fill ? { background: own.fill } : {}),
  };
}

// A row of columns. One table row, so PDF and Word keep the columns side by side; each column holds blocks.
// On the canvas a column can be clicked (the palette then adds there, and the bar and panel act on it), right-clicked
// (insert / delete / widths / a row below), typed into when empty (a Text block is made), and its borders dragged.
function ColumnsBlock(p: ColumnsBlockProps & { id?: string; editing: boolean }) {
  const widths = columnPercents(p);
  const canvas = useContext(CanvasContext);
  const { paginated } = useRenderState();
  const wrapRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  const live = p.editing && !!canvas && !paginated && !!p.id;
  const resizable = live && widths.length > 1;
  const focus = useSyncExternalStore(columnFocus.subscribe, columnFocus.get, columnFocus.get);
  const focused = live && focus && focus.id === p.id && focus.c < widths.length ? focus.c : null;
  const [menu, setMenu] = useState<{ x: number; y: number; c: number } | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const count = useRef(widths.length);
  count.current = widths.length;
  useEffect(() => {
    const table = tableRef.current;
    const win = table?.ownerDocument.defaultView;
    if (!live || !table || !win || !canvas) return;
    const id = p.id!;
    const cells = () => Array.from(table.querySelectorAll<HTMLTableCellElement>(OWN_CELLS));
    const columnAt = (x: number, y: number) => cells().findIndex((td) => within(td, x, y));
    const empty = (c: number) => !cells()[c]?.querySelector("[data-puck-component]");
    // A new Text block in an empty column, typed in at once (start: the key that was pressed, if any). Its box is
    // asked for before the block exists, so it opens as soon as the block is drawn.
    const typeInto = (c: number, start: string) => openTextIn(canvas, id, COLUMN_SLOTS[c], 0, start);
    // Puck stops pointer events before they reach the page, so they are read at the window's capture phase.
    // Presses on the bar of the selected block (it reaches over the row above), its + button, menus and the width
    // handles are not clicks on a column.
    const TOOLS = '[class*="ActionBar"], .cms-insert, .cms-cellmenu, [data-resize-index]';
    const mine = (e: Event) => !(e.target as Element | null)?.closest?.(TOOLS);
    const down = (e: PointerEvent) => {
      if (!mine(e)) return;
      const c = columnAt(e.clientX, e.clientY);
      if (c >= 0) columnFocus.set({ id, c });
    };
    const context = (e: MouseEvent) => {
      const c = mine(e) ? columnAt(e.clientX, e.clientY) : -1;
      if (c < 0) return;
      // A table inside the column keeps its own cell menu.
      if (Array.from(cells()[c].querySelectorAll(".cms-table")).some((t) => within(t, e.clientX, e.clientY))) return;
      e.preventDefault();
      e.stopPropagation();
      columnFocus.set({ id, c });
      setTimeout(() => canvas.select(id), 0);
      setMenu({ x: e.clientX, y: e.clientY, c });
    };
    const dbl = (e: MouseEvent) => {
      const c = mine(e) ? columnAt(e.clientX, e.clientY) : -1;
      if (c < 0 || !empty(c)) return;
      e.preventDefault();
      e.stopPropagation();
      typeInto(c, "");
    };
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.key.length !== 1) return;
      if ((e.target as Element | null)?.closest?.("input, textarea, select, [contenteditable='true']")) return;
      // Keys pressed after the first one, while the new block's box is still opening, are added to its text.
      const opening = textEditing.get();
      if (opening && opening.row === id && !opening.open) {
        e.preventDefault();
        e.stopPropagation();
        textEditing.set({ ...opening, start: (opening.start ?? "") + e.key });
        return;
      }
      const f = columnFocus.get();
      if (f?.id !== id || f.c >= count.current || !empty(f.c)) return;
      e.preventDefault();
      e.stopPropagation();
      typeInto(f.c, e.key);
    };
    // Keys reach the page or the builder around it, depending on where the click left the focus.
    const docs = [table.ownerDocument, win.parent && win.parent !== win ? win.parent.document : null].filter(Boolean) as Document[];
    win.addEventListener("pointerdown", down, true);
    win.addEventListener("contextmenu", context, true);
    win.addEventListener("dblclick", dbl, true);
    docs.forEach((d) => d.addEventListener("keydown", key, true));
    return () => {
      win.removeEventListener("pointerdown", down, true);
      win.removeEventListener("contextmenu", context, true);
      win.removeEventListener("dblclick", dbl, true);
      docs.forEach((d) => d.removeEventListener("keydown", key, true));
    };
  }, [live, canvas, p.id]);
  const edit = (fn: (props: ColumnsProps) => Partial<ColumnsProps> | null, next?: number) => {
    canvas!.editProps(p.id!, (props) => fn(props as unknown as ColumnsProps) as Record<string, unknown> | null);
    if (next !== undefined) columnFocus.set({ id: p.id!, c: next });
    // The click on the menu leaves the page with nothing selected; the row stays selected so its bar stays.
    setTimeout(() => canvas!.select(p.id!), 0);
  };
  const menuItems = (c: number): MenuItem[] => [
    { label: "Insert column left", run: () => edit((x) => insertColumn(x, c), c), disabled: widths.length >= MAX_COLUMNS },
    { label: "Insert column right", run: () => edit((x) => insertColumn(x, c + 1), c + 1), disabled: widths.length >= MAX_COLUMNS },
    { label: "Delete column", run: () => edit((x) => removeColumn(x, c), Math.max(0, c - 1)), disabled: widths.length <= 1 },
    { label: "Make columns the same width", run: () => edit(equalWidths), disabled: widths.length <= 1 },
    {
      label: "Add a row of columns below",
      run: () => {
        const type = Object.keys(COLUMN_TYPES).find((t) => COLUMN_TYPES[t].layout === p.layout) ?? "Columns2";
        canvas!.insertAfter(p.id!, type, rowLike(p) as unknown as Record<string, unknown>);
      },
    },
    {
      label: "Type text in this column",
      // At the end of the column, below any blocks already there.
      run: () => openTextIn(canvas!, p.id!, COLUMN_SLOTS[c], Number.MAX_SAFE_INTEGER, ""),
    },
  ];
  const tableEl = (
    <table ref={tableRef} className="cms-cols__table" data-word-stack={p.word_stack ? "1" : undefined} style={p.lines === "all" ? { border: LINE } : undefined}>
      <colgroup>
        {widths.map((w, i) => (
          <col key={i} style={{ width: `${w}%` }} />
        ))}
      </colgroup>
      <tbody>
        <tr>
          {widths.map((_, i) => {
            const Items = p[COLUMN_SLOTS[i]] as SlotRender | CmsComponentData[] | undefined;
            return (
              <td key={i} className={`cms-cols__col${focused === i ? " cms-cols__col--focus" : ""}`} data-cell={live ? `0:${i}` : undefined} style={columnCss(p, i, widths.length)}>
                {typeof Items === "function" ? (
                  <Items className="cms-cols__zone" minEmptyHeight={36} />
                ) : (
                  (Items || []).map((c) => <StaticBlock key={c.props.id} component={c} />)
                )}
              </td>
            );
          })}
        </tr>
      </tbody>
    </table>
  );
  return (
    <Block rules={p.rules} style={p.style} editing={p.editing} className={`cms-cols${p.editing ? " cms-cols--editing" : ""}`}>
      {live ? (
        <div ref={wrapRef} className="cms-resizable">
          {resizable && (
            <ColumnResizer
              box={wrapRef}
              edges={() => edgesOf(wrapRef.current, Array.from(tableRef.current?.querySelectorAll(OWN_CELLS) ?? []))}
              onCommit={(px) => canvas!.patchProps(p.id!, { layout: "custom", widths: toPercents(px).join(", ") })}
            />
          )}
          {focused !== null && <GridLabels box={wrapRef} table={tableRef} cells={`${OWN_CELLS}[data-cell]`} rows={false} />}
          {tableEl}
          {menu && tableRef.current && <ActionMenu at={menu} doc={tableRef.current.ownerDocument} items={menuItems(menu.c)} onClose={closeMenu} />}
        </div>
      ) : (
        tableEl
      )}
    </Block>
  );
}

// A Text block on the canvas: double-click to type in it on the page (Enter for a new line, Ctrl / Cmd + Enter or
// clicking away saves, Escape cancels). Everywhere else it is the plain Text block.
function TextOnCanvas(p: TextProps & { id: string; editing: boolean; usedKeys: string[] }) {
  const canvas = useContext(CanvasContext);
  const { paginated } = useRenderState();
  const live = p.editing && !!canvas && !paginated;
  const typing = useSyncExternalStore(textEditing.subscribe, textEditing.get, textEditing.get);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => (live && ref.current ? canvas!.attach(ref.current) : undefined), [live, canvas]);
  const mine = live && typing?.id === p.id ? typing : null;
  // Once the box shows, keys go to it (until then a row of columns keeps them in `start`).
  useEffect(() => {
    if (mine && !mine.open) textEditing.set({ ...mine, open: true });
  }, [mine]);
  if (!live) return <TextBlock {...p} />;
  return (
    <div
      ref={ref}
      className="cms-textlive"
      onClick={() => setTimeout(() => canvas!.select(p.id), 0)}
      onDoubleClick={() => textEditing.set({ id: p.id })}
    >
      {mine ? (
        <CellTyping
          text={p.text}
          initial={mine.start ? p.text + mine.start : undefined}
          multiline
          onDone={(text) => {
            textEditing.set(null);
            if (text !== null) canvas!.patchProps(p.id, { text });
          }}
        />
      ) : (
        <TextBlock {...p} />
      )}
    </div>
  );
}

function BandBlock({ kind, items, divider, rules, style, editing: isEditing }: BandProps & { kind: "header" | "footer"; editing: boolean }) {
  const { page } = useRenderState();
  const which = !rules?.pages
    ? "every page"
    : rules.pages.length
      ? `page${rules.pages.length > 1 ? "s" : ""} ${rules.pages.join(", ")} only`
      : "no page";
  const label = kind === "header" ? `Header · prints at the top of ${which}` : `Footer · prints at the bottom of ${which}`;
  const Items = items as unknown as SlotRender | CmsComponentData[];
  return (
    <Block rules={rules} style={style} editing={isEditing} className={`cms-band cms-band--${kind}${isEditing ? " cms-band--editing" : ""}`}>
      {isEditing && <span className="cms-band__label">{label}</span>}
      <div style={bandBorder(kind, divider)}>
        {typeof Items === "function" ? (
          <Items className="cms-band__zone" minEmptyHeight={40} />
        ) : (
          (Items || [])
            .filter((c) => onPage(c.props.rules as Rules | undefined, page?.number ?? 1, page?.total ?? 1, page?.design))
            .map((c) => <StaticBlock key={c.props.id} component={c} />)
        )}
      </div>
    </Block>
  );
}

// The Header / Footer bands that print on a page, for the paginated preview and outputs.
// designPage: the user's page (pages.ts) a printed page belongs to, for bands limited to some pages.
export function Bands({ content, kind, page, total, designPage }: { content: CmsComponentData[]; kind: "Header" | "Footer"; page: number; total: number; designPage?: number }) {
  return (
    <>
      {content
        .filter((c) => c.type === kind && onPage(c.props.rules as Rules | undefined, page, total, designPage))
        .map((c) => (
          <StaticBlock key={c.props.id} component={c} />
        ))}
    </>
  );
}

// The canvas page. While editing it is laid out as sheets of the paper size (see canvasPages.ts), so a long design
// shows as page 1, page 2 … with Page breaks and long tables where they will print, instead of one stretched sheet.
export function PageFrame({ root, children, sheets: asSheets = false }: { root: RootProps; children: ReactNode; sheets?: boolean }) {
  const state = useRenderState();
  const { content = [], guides } = state;
  const { width, height } = pageSize(root);
  const isPart = root.height_mm !== undefined;
  const pageRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [pages, setPages] = useState<CanvasPages>({ sheets: 1, bands: [], sheetPages: [1] });
  const sheets = pages.sheets;
  const live = asSheets && !isPart;
  const layout = () => {
    if (!live || !pageRef.current || !bodyRef.current) return;
    // Keep the sheets still while a block is dragged: Puck adds a drop preview (and keeps the dragged block's own
    // space), which would push blocks onto other sheets under the pointer. The layout runs again when the drag ends.
    if (pageRef.current.ownerDocument.querySelector("[data-puck-dragging]")) return;
    const types = Object.fromEntries(content.map((c) => [c.props.id, c.type]));
    const keep = new Set(content.filter((c) => (c.props.style as BlockStyle | undefined)?.keep_together).map((c) => c.props.id));
    const bandPages = pageLists(content);
    const next = layoutCanvasPages({ page: pageRef.current, body: bodyRef.current, sheetHeightMm: height, marginMm: root.margin_mm, minLeftMm: root.min_left_mm, types, keepTogether: keep, bandPages });
    const key = (p: CanvasPages) => JSON.stringify([p.sheets, p.sheetPages, p.bands.map((b) => [Math.round(b.headerMm * 10), Math.round(b.footerMm * 10)])]);
    setPages((old) => (key(old) === key(next) ? old : next));
    canvasSheets.set(next.sheets);
  };
  useLayoutEffect(layout);
  useEffect(() => {
    if (!live || !bodyRef.current) return;
    // Re-lay out when blocks change size after rendering (images loading, typing, Puck's own updates).
    let frame = 0;
    // Next frame, not inside the callback: resizing there makes the browser report a "ResizeObserver loop" error.
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(layout);
    };
    const observer = new ResizeObserver(schedule);
    const body = bodyRef.current;
    // The blocks themselves, not only the drop zone: the layout stretches the zone to the last sheet, so a block added,
    // removed or grown on an earlier sheet does not change the zone's size.
    const watch = () => {
      observer.disconnect();
      observer.observe(body);
      Array.from(body.children).forEach((zone) => {
        observer.observe(zone);
        Array.from(zone.children).forEach((block) => observer.observe(block));
      });
    };
    watch();
    const added = new MutationObserver(() => {
      watch();
      schedule();
    });
    Array.from(body.children).forEach((zone) => added.observe(zone, { childList: true }));
    // A drag starting or ending (dropped or cancelled): lay out again once it is over.
    const dragging = new MutationObserver(schedule);
    dragging.observe(body.ownerDocument.documentElement, { attributes: true, subtree: true, attributeFilter: ["data-puck-dragging"] });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      added.disconnect();
      dragging.disconnect();
    };
  });
  const sheetBg = live
    ? {
        background: `repeating-linear-gradient(to bottom, #fff 0, #fff ${height}mm, var(--cms-sheet-gap, #dfe2e8) ${height}mm, var(--cms-sheet-gap, #dfe2e8) ${height + SHEET_GAP_MM}mm)`,
        boxShadow: "none",
      }
    : {};
  return (
    <div
      ref={pageRef}
      className={`cms-page${live ? " cms-page--sheets" : ""}`}
      style={{
        ...sheetBg,
        width: `${width}mm`,
        minHeight: `${isPart ? root.height_mm : height}mm`,
        padding: isPart ? `2mm ${root.margin_mm}mm` : `${root.margin_mm}mm`,
        fontSize: `${root.base_pt}pt`,
        fontFamily: root.font || undefined,
        ...themeVars(root),
      }}
    >
      {live &&
        Array.from({ length: sheets }, (_, i) => {
          const top = i * (height + SHEET_GAP_MM);
          const { headerMm = 0, footerMm = 0 } = pages.bands[i] || {};
          return (
            <div key={`r${i}`}>
              {i > 0 && headerMm > 1 && (
                <div className="cms-sheet-reserve" style={{ top: `${top + root.margin_mm}mm`, height: `${headerMm}mm`, left: `${root.margin_mm}mm`, right: `${root.margin_mm}mm` }}>
                  Header prints here
                </div>
              )}
              {footerMm > 1 && (
                <div className="cms-sheet-reserve" style={{ top: `${top + height - root.margin_mm - footerMm}mm`, height: `${footerMm}mm`, left: `${root.margin_mm}mm`, right: `${root.margin_mm}mm` }}>
                  Footer prints here
                </div>
              )}
            </div>
          );
        })}
      {live &&
        Array.from({ length: sheets }, (_, i) => (
          <div key={i} className="cms-sheet-label" style={{ top: `${i * (height + SHEET_GAP_MM) + height}mm` }}>
            {sheetLabel(pages.sheetPages, i)}
          </div>
        ))}
      {guides && <div className="cms-guides" style={{ inset: isPart ? `2mm ${root.margin_mm}mm` : `${root.margin_mm}mm` }} />}
      {!isPart && content.some((c) => c.type === "Watermark") && <PinnedLayer content={content.filter((c) => c.type === "Watermark")} page={1} total={1} />}
      <RenderContext.Provider value={{ ...state, printable_mm: width - root.margin_mm * 2, base_pt: root.base_pt }}>
        <div ref={bodyRef} className="cms-page__body">
          {children}
        </div>
      </RenderContext.Provider>
      {!isPart && content.some((c) => c.type === "Stamp" || c.type === "MarginText") && (
        <PinnedLayer content={content.filter((c) => c.type === "Stamp" || c.type === "MarginText")} page={1} total={1} />
      )}
    </div>
  );
}
