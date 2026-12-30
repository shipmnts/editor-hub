import { useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactElement, type ReactNode } from "react";
import { addPage, deletePage, pageCount, pageOfBlock } from "./pages";
import { PageCountContext } from "./pagesUi";
import { ActionBar, createUsePuck, Drawer, Puck, registerOverlayPortal, useGetPuck, type Config, type Data } from "@puckeditor/core";
import { BAND_TYPES, builderConfig, COMPONENT_LABELS, pageSize, resolveRoot, rootDefaults, type RootProps } from "./config";
import { startExample, trackExample, type LoadedExample } from "./examples";
import { FieldsContext, PrintOptionsEditor, useFields, VariableSelect, type FieldsState } from "./fields";
import { downloadWord, printPages } from "./output";
import { PagedView } from "./paginate";
import { CONTENT, PanelTabs, RootPanel, RulesTab, StyleTab } from "./panel";
import { CanvasContext, EMPTY_PARTS, RenderContext, type CanvasApi, type RenderState } from "./render";
import { canvasSheets, cellFocus, columnFocus } from "./cellFocus";
import { TableBarExtras } from "./tableBar";
import { tableDefaults, type TableProps } from "./table";
import { UiContext, uiState, useUi } from "./ui";
import { PUCK_VERSION, schemaToSave } from "./version";
import { COLUMN_SLOTS, COLUMN_TYPES, columnPercents, equalWidths, insertColumn, isColumns, removeColumn, rowLike, type ColumnsProps } from "./columns";
import { assetsUsed, type CmsAsset } from "./assets";
import { applyTableEdit, normalizeDesign, parseClipboardTable, spanCells, type TableEdit } from "./grid";
import { applyPrintOptions, buildIndex, exampleValues, formatValue, isEmpty, optionDefaults, optionUsage, optionVariables, OPTION_PREFIX, TYPE_QUANTITY, splitApplicable, variablesUsed, withDependencies, type RenderMode } from "./values";
import type {
  CmsComponentData,
  CmsDesignContent,
  CmsPagePart,
  CmsPrintOption,
  CmsSampleRecord,
  CmsTemplateBuilderProps,
  CmsValues,
  CmsVariable,
} from "./types";

const READ_ONLY = { drag: false, duplicate: false, delete: false, edit: false, insert: false };
const ROOT_ZONE = "root:default-zone";
const NONE: never[] = [];
const NO_LETTERHEADS = {};
const usePuckState = createUsePuck();

const ICONS: Record<string, string> = {
  Header: "M3 4h18v16H3zM3 9h18",
  Footer: "M3 4h18v16H3zM3 15h18",
  Table: "M3 5h18v14H3zM3 10h18M3 15h18M9 5v14",
  Divider: "M3 12h18",
  Spacer: "M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4",
  PageBreak: "M4 4v5h16V4M4 20v-5h16v5M2 12h3M9 12h2M13 12h2M19 12h3",
  Image: "M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M15.5 9.5h.01",
  Stamp: "M12 3a5 5 0 0 0-3 9v3h6v-3a5 5 0 0 0-3-9zM5 19h14v2H5z",
  Watermark: "M5 19 19 5M8 5h11v11",
  Text: "M4 6h16M4 12h16M4 18h10",
  Field: "M8 4c-2 0-2 2-2 4s-2 4-2 4 2 0 2 4 0 4 2 4M16 4c2 0 2 2 2 4s2 4 2 4-2 0-2 4 0 4-2 4",
  Checkbox: "M4 4h16v16H4zM8 12l3 3 5-6",
  Terms: "M5 6h14M5 10h14M5 14h14M5 18h9",
  Route: "M5 12a2 2 0 1 0 0 .01M19 12a2 2 0 1 0 0 .01M7 12h10M14 9l3 3-3 3",
  Qr: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2",
  Signature: "M3 17c3-6 5-6 6-2s3 2 4-1 3-3 4 0M3 21h18",
  PageNo: "M6 3h9l4 4v14H6zM9 13h6M9 17h4",
  Letterhead: "M3 4h18v6H3zM6 7h5M3 14h18M3 18h12",
  Badges: "M4 8h7v8H4zM13 8h7v8h-7z",
  MarginText: "M4 3v18M8 7v10M12 5h8M12 19h8",
  Columns1: "M3 5h18v14H3z",
  Columns2: "M3 5h18v14H3zM12 5v14",
  Columns3: "M3 5h18v14H3zM9 5v14M15 5v14",
  Columns37: "M3 5h18v14H3zM8.4 5v14",
};

const PALETTE: [string, string[]][] = [
  ["Layout", ["Columns1", "Columns2", "Columns3", "Columns37", "Header", "Footer", "Table", "Divider", "Spacer", "PageBreak"]],
  ["Branding", ["Letterhead", "Image", "Stamp", "Watermark", "MarginText"]],
  ["Content", ["Text", "Field", "Checkbox", "Terms", "Badges"]],
  ["Data", ["Route"]],
  ["Utility", ["Qr", "Signature", "PageNo"]],
];

function Icon({ path }: { path: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

const SLOT = "items";
const newId = (type: string) => `${type}-${Math.random().toString(36).slice(2, 10)}`;
// Clicked without a band selected, these go into the first Header / Footer (made if there is none).
const BAND_HOME: Record<string, "Header" | "Footer"> = { Letterhead: "Header", PageNo: "Footer" };

// Finds a component anywhere in the design, including inside bands and columns.
function findComponent(list: CmsComponentData[], id: string): CmsComponentData | undefined {
  for (const c of list) {
    if (c.props.id === id) return c;
    for (const v of Object.values(c.props)) {
      if (Array.isArray(v) && v.length && typeof v[0] === "object" && v[0] && "type" in v[0]) {
        const found = findComponent(v as CmsComponentData[], id);
        if (found) return found;
      }
    }
  }
  return undefined;
}

// Puts item at index in the slot of the component with this id, wherever it sits in the design.
function insertInto(list: CmsComponentData[], id: string, slot: string, index: number, item: CmsComponentData): CmsComponentData[] {
  return list.map((c) => {
    if (c.props.id === id) {
      const items = ((c.props[slot] as CmsComponentData[]) || []).slice();
      items.splice(Math.min(index, items.length), 0, item);
      return { ...c, props: { ...c.props, [slot]: items } };
    }
    let changed = false;
    const props = Object.fromEntries(
      Object.entries(c.props).map(([k, v]) => {
        if (!Array.isArray(v) || !v.length || typeof v[0] !== "object" || !v[0] || !("type" in v[0])) return [k, v];
        const next = insertInto(v as CmsComponentData[], id, slot, index, item);
        if (next.some((x, i) => x !== (v as CmsComponentData[])[i])) changed = true;
        return [k, next];
      })
    );
    return changed ? ({ ...c, props } as CmsComponentData) : c;
  });
}

function useInsert() {
  const getPuck = useGetPuck();
  const { letterheads } = useFields();
  return useCallback(
    (componentType: string, props?: Record<string, unknown>) => {
      const { appState, dispatch, config } = getPuck();
      const content = appState.data.content as unknown as CmsComponentData[];
      const make = (type: string, extra?: Record<string, unknown>): CmsComponentData => {
        const defaults = config.components[type]?.defaultProps ?? {};
        const preset = type === "Letterhead" ? letterheads.company ?? letterheads.branch : undefined;
        const source = preset ? (letterheads.company ? "company" : "branch") : undefined;
        return { type, props: { ...structuredClone(defaults), ...(preset ? { ...preset, source, show: { ...(defaults as any).show, ...preset.show } } : {}), ...extra, id: newId(type) } };
      };
      // New Text blocks start with formatting on. It is not a default prop, because Puck fills default props into
      // blocks of older designs too, and their text must keep printing exactly as typed.
      const item = make(componentType, componentType === "Text" ? { rich: true, ...props } : props);
      const sel = appState.ui.itemSelector;
      const zone = sel?.zone ?? ROOT_ZONE;
      const select = (index: number, z: string) => dispatch({ type: "setUi", ui: { itemSelector: { index, zone: z } } });
      const commit = (next: CmsComponentData[]) => dispatch({ type: "setData", recordHistory: true, data: (prev) => ({ ...prev, content: next as never }) });

      if (BAND_TYPES.includes(componentType)) {
        const index = componentType === "Header" ? content.filter((c) => c.type === "Header").length : content.length;
        commit([...content.slice(0, index), item, ...content.slice(index)]);
        select(index, ROOT_ZONE);
        return;
      }
      // Inside a row of columns (at any depth, e.g. columns inside a Header): insert into that column.
      const [ownerId, slot] = zone.split(":");
      const owner = zone !== ROOT_ZONE ? findComponent(content, ownerId) : undefined;
      if (owner && isColumns(owner.type) && !isColumns(componentType) && sel) {
        commit(insertInto(content, ownerId, slot, sel.index + 1, item));
        select(sel.index + 1, zone);
        return;
      }
      const selectedTop = sel && zone === ROOT_ZONE ? content[sel.index] : undefined;
      // A row of columns is selected (on the page or inside a Header / Footer): the block goes into the column that was
      // clicked, else into the first empty column.
      const selectedRow = getPuck().selectedItem as unknown as CmsComponentData | null;
      if (selectedRow && isColumns(selectedRow.type) && !isColumns(componentType)) {
        const rowId = selectedRow.props.id;
        const focus = columnFocus.get();
        const count = columnPercents(selectedRow.props as unknown as ColumnsProps).length;
        const target =
          focus?.id === rowId && focus.c < count
            ? COLUMN_SLOTS[focus.c]
            : COLUMN_SLOTS.slice(0, count).find((s) => !((selectedRow.props[s] as unknown[]) || []).length) ?? COLUMN_SLOTS[0];
        const at = ((selectedRow.props[target] as unknown[]) || []).length;
        commit(insertInto(content, rowId, target, at, item));
        select(at, `${rowId}:${target}`);
        return;
      }
      let band = selectedTop && BAND_TYPES.includes(selectedTop.type) ? selectedTop : zone !== ROOT_ZONE ? content.find((c) => `${c.props.id}:${SLOT}` === zone) : undefined;
      let at = band && zone !== ROOT_ZONE && sel ? sel.index + 1 : undefined;
      let next = content;
      if (!band && BAND_HOME[componentType]) {
        const home = BAND_HOME[componentType];
        band = content.find((c) => c.type === home);
        if (!band) {
          band = make(home);
          next = home === "Header" ? [band, ...content] : [...content, band];
        }
        at = home === "Header" ? 0 : undefined;
      }
      if (band) {
        const items = ((band.props[SLOT] as CmsComponentData[]) || []).slice();
        const index = at ?? items.length;
        items.splice(index, 0, item);
        const bandId = band.props.id;
        commit(next.map((c) => (c.props.id === bandId ? { ...c, props: { ...c.props, [SLOT]: items } } : c)));
        select(index, `${bandId}:${SLOT}`);
        return;
      }
      const footer = content.findIndex((_, i) => content.slice(i).every((x) => x.type === "Footer"));
      const index = sel && zone === ROOT_ZONE ? sel.index + 1 : footer >= 0 ? footer : content.length;
      commit([...content.slice(0, index), item, ...content.slice(index)]);
      select(index, ROOT_ZONE);
    },
    [getPuck, letterheads]
  );
}

// ---- Editing on the canvas

// Inside Puck: lets a table on the canvas take clicks on its cells and still become the selected block.
function CanvasBridge({ readOnly, children }: { readOnly: boolean; children: ReactNode }) {
  const getPuck = useGetPuck();
  const value = useMemo<CanvasApi>(() => {
    // Replaces one block's props through Puck, so the change is a single undo step.
    const replace = (id: string, next: (props: Record<string, unknown>) => Record<string, unknown> | null) => {
      const { getItemById, getSelectorForId, dispatch } = getPuck();
      const item = getItemById(id);
      const at = getSelectorForId(id);
      const patch = item && next(item.props as Record<string, unknown>);
      if (item && at && patch) dispatch({ type: "replace", destinationIndex: at.index, destinationZone: at.zone, data: { ...item, props: { ...item.props, ...patch } } as never });
    };
    const build = (type: string, props?: Record<string, unknown>): CmsComponentData => {
      const defaults = getPuck().config.components[type]?.defaultProps ?? {};
      // New Text blocks start with formatting on, as from the palette.
      return { type, props: { ...structuredClone(defaults), ...(type === "Text" ? { rich: true } : {}), ...props, id: (props?.id as string | undefined) ?? newId(type) } };
    };
    // Puts the block at index in zone ("<owner id>:<slot>" or the page) as one undo step, and selects it.
    const place = (zone: string, index: number, item: CmsComponentData) => {
      const { dispatch } = getPuck();
      const [ownerId, slot] = zone.split(":");
      dispatch({
        type: "setData",
        recordHistory: true,
        data: (prev) => {
          const list = prev.content as unknown as CmsComponentData[];
          const next = zone === ROOT_ZONE ? [...list.slice(0, index), item, ...list.slice(index)] : insertInto(list, ownerId, slot, index, item);
          return { ...prev, content: next as never };
        },
      });
      dispatch({ type: "setUi", ui: { itemSelector: { index, zone } } });
      return item.props.id;
    };
    return {
      attach: (el: HTMLElement) => registerOverlayPortal(el, { disableDragOnFocus: true }),
      attachHandle: (el: HTMLElement) => registerOverlayPortal(el, { disableDrag: true }),
      editTable: (tableId: string, e: TableEdit) => replace(tableId, (props) => applyTableEdit(props as unknown as TableProps, e)),
      patchProps: (id: string, patch: Record<string, unknown>) => replace(id, () => patch),
      editProps: (id, edit) => replace(id, edit),
      insertIn: (ownerId, slot, index, type, props) => place(`${ownerId}:${slot}`, index, build(type, props)),
      insertAfter: (id, type, props) => {
        const at = getPuck().getSelectorForId(id);
        return at ? place(at.zone, at.index + 1, build(type, props)) : undefined;
      },
      select: (id: string) => {
        const { getSelectorForId, dispatch, appState } = getPuck();
        const at = getSelectorForId(id);
        const cur = appState.ui.itemSelector;
        if (at && (cur?.index !== at.index || cur?.zone !== at.zone)) dispatch({ type: "setUi", ui: { itemSelector: at } });
      },
    };
  }, [getPuck]);
  // A clicked column stays the target while its row (or a block in it) is selected; selecting anything else clears it.
  const selectedId = usePuckState((s) => (s.selectedItem?.props as { id?: string } | undefined)?.id);
  const zone = usePuckState((s) => s.appState.ui.itemSelector?.zone);
  useEffect(() => {
    const f = columnFocus.get();
    if (f && selectedId !== f.id && !(zone ?? "").startsWith(`${f.id}:`)) columnFocus.set(null);
  }, [selectedId, zone]);
  return <CanvasContext.Provider value={readOnly ? null : value}>{children}</CanvasContext.Provider>;
}

// The bar over the selected block; for a table it adds row, column and cell actions on the focused cell (click a cell
// on the page, or in the panel's cell grid). Each action is one undo step.
function CanvasActionBar({ label, children, parentAction }: { label?: string; children: ReactNode; parentAction: ReactNode }) {
  const selected = usePuckState((s) => s.selectedItem);
  const { readOnly } = useFields();
  const focus = useSyncExternalStore(cellFocus.subscribe, cellFocus.get, cellFocus.get);
  const table = selected?.type === "Table" && !readOnly ? (selected.props as unknown as TableProps & { id: string }) : null;
  const cell = table && focus?.tableId === table.id ? focus : null;
  const canvas = useContext(CanvasContext);
  const run = (e: TableEdit) => table && canvas?.editTable(table.id, e);
  const rows = table?.grid.rows.length ?? 0;
  const cols = table?.grid.columns ?? 0;
  const span = cell && table ? spanCells(table.grid.rows[cell.r] ?? { cells: [] }, cols).find((s) => s.c === cell.c)?.span ?? 1 : 1;
  const colFocus = useSyncExternalStore(columnFocus.subscribe, columnFocus.get, columnFocus.get);
  const row = selected && isColumns(selected.type) && !readOnly ? (selected.props as unknown as ColumnsProps & { id: string }) : null;
  return (
    <ActionBar>
      <ActionBar.Group>
        {parentAction}
        {label && <ActionBar.Label label={label} />}
      </ActionBar.Group>
      {row && selected && <ColumnsBar row={row} type={selected.type} focus={colFocus?.id === row.id ? colFocus.c : null} />}
      {table && (
        <ActionBar.Group>
          <ActionBar.Action label="Add a row below the cell (or at the end)" onClick={() => run({ kind: "addRow", at: cell ? cell.r + 1 : rows })}>
            +Row
          </ActionBar.Action>
          <ActionBar.Action label="Add a column right of the cell (or at the end)" onClick={() => run({ kind: "addCol", at: cell ? cell.c + 1 : cols })}>
            +Col
          </ActionBar.Action>
          <ActionBar.Action label="Remove the cell's row" disabled={!cell || rows <= 1} onClick={() => cell && run({ kind: "removeRow", at: cell.r })}>
            −Row
          </ActionBar.Action>
          <ActionBar.Action label="Remove the cell's column" disabled={!cell || cols <= 1} onClick={() => cell && run({ kind: "removeCol", at: cell.c })}>
            −Col
          </ActionBar.Action>
          <ActionBar.Action label="Bold" disabled={!cell} onClick={() => cell && run({ kind: "bold", r: cell.r, c: cell.c })}>
            <b>B</b>
          </ActionBar.Action>
          <ActionBar.Action label="Align left / centre / right" disabled={!cell} onClick={() => cell && run({ kind: "align", r: cell.r, c: cell.c })}>
            ⇔
          </ActionBar.Action>
          <ActionBar.Action label="Span one more column" disabled={!cell || !table || cell.c + span >= cols} onClick={() => cell && run({ kind: "span", r: cell.r, c: cell.c, n: span + 1 })}>
            ⇥
          </ActionBar.Action>
          <ActionBar.Action label="Back to one column" disabled={!cell || span <= 1} onClick={() => cell && run({ kind: "span", r: cell.r, c: cell.c, n: 1 })}>
            ⇤
          </ActionBar.Action>
          <TableBarExtras table={table} cell={cell} run={(e) => run(e)} />
        </ActionBar.Group>
      )}
      <ActionBar.Group>{children}</ActionBar.Group>
    </ActionBar>
  );
}

// The bar's actions for a row of columns, on the column that was clicked (or the last one). Each is one undo step.
function ColumnsBar({ row, type, focus }: { row: ColumnsProps & { id: string }; type: string; focus: number | null }) {
  const canvas = useContext(CanvasContext);
  if (!canvas) return null;
  const count = columnPercents(row).length;
  const at = focus !== null && focus < count ? focus : null;
  const apply = (edit: (p: ColumnsProps) => Partial<ColumnsProps> | null, next?: number) => {
    canvas.editProps(row.id, (props) => edit(props as unknown as ColumnsProps) as Record<string, unknown> | null);
    if (next !== undefined) columnFocus.set({ id: row.id, c: next });
  };
  return (
    <ActionBar.Group>
      <ActionBar.Action label="Add a column right of the selected column (or at the end)" disabled={count >= COLUMN_SLOTS.length} onClick={() => apply((p) => insertColumn(p, at !== null ? at + 1 : count), at !== null ? at + 1 : count)}>
        +Col
      </ActionBar.Action>
      <ActionBar.Action label="Remove the selected column (its blocks move to the column next to it)" disabled={at === null || count <= 1} onClick={() => at !== null && apply((p) => removeColumn(p, at), Math.max(0, at - 1))}>
        −Col
      </ActionBar.Action>
      <ActionBar.Action label="Make all columns the same width" disabled={count <= 1} onClick={() => apply(equalWidths)}>
        =
      </ActionBar.Action>
      <ActionBar.Action label="Add a row of columns below, with the same widths" onClick={() => canvas.insertAfter(row.id, type, rowLike(row) as unknown as Record<string, unknown>)}>
        +Row
      </ActionBar.Action>
    </ActionBar.Group>
  );
}

// The blue + under the selected block: pick a block to add right after it (inside its Header, Footer or column).
function CanvasOverlay({ children, isSelected }: { children: ReactNode; isSelected: boolean; hover: boolean; componentId: string; componentType: string }) {
  const { readOnly } = useFields();
  const insert = useInsert();
  const [open, setOpen] = useState(false);
  const attach = useCallback((el: HTMLElement | null) => {
    registerOverlayPortal(el, { disableDrag: true });
  }, []);
  useEffect(() => {
    if (!isSelected) setOpen(false);
  }, [isSelected]);
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();
  return (
    <>
      {children}
      {isSelected && !readOnly && (
        // Clicks here must not reach Puck, which would take them as a click on the page and drop the selection.
        <div className="cms-insert" ref={attach} onPointerDown={stop} onMouseDown={stop} onClick={stop}>
          <button type="button" className="cms-insert__btn" title="Add a block below" onClick={() => setOpen(!open)}>
            +
          </button>
          {open && (
            <div className="cms-quickinsert" role="menu">
              {PALETTE.map(([group, types]) => (
                <div key={group} className="cms-quickinsert__group">
                  <div className="cms-quickinsert__title">{group}</div>
                  {types
                    .filter((t) => !BAND_TYPES.includes(t))
                    .map((t) => (
                      <button
                        key={t}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setOpen(false);
                          insert(t);
                        }}
                      >
                        {COLUMN_TYPES[t]?.tile ?? COMPONENT_LABELS[t] ?? t}
                      </button>
                    ))}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
}

const OVERRIDES = { actionBar: CanvasActionBar, componentOverlay: CanvasOverlay };

function TableSizePicker({ onPick, onClose }: { onPick: (rows: string[][]) => void; onClose: () => void }) {
  const { Button } = useUi();
  const [hover, setHover] = useState({ r: 2, c: 3 });
  const [paste, setPaste] = useState("");
  const blank = (r: number, c: number) => Array.from({ length: r }, (_, i) => Array.from({ length: c }, (_, j) => (i === 0 ? `Column ${j + 1}` : "")));
  return (
    <div className="cms-sizepick" role="dialog" aria-label="Table size">
      <div className="cms-row__label">
        New table · {hover.r} × {hover.c}
      </div>
      <div className="cms-sizepick__grid" onMouseLeave={() => setHover({ r: 2, c: 3 })}>
        {Array.from({ length: 8 }, (_, r) =>
          Array.from({ length: 8 }, (_, c) => (
            <button
              key={`${r}-${c}`}
              type="button"
              aria-label={`${r + 1} rows by ${c + 1} columns`}
              className={r < hover.r && c < hover.c ? "is-on" : ""}
              onMouseEnter={() => setHover({ r: r + 1, c: c + 1 })}
              onFocus={() => setHover({ r: r + 1, c: c + 1 })}
              onClick={() => onPick(blank(r + 1, c + 1))}
            />
          ))
        )}
      </div>
      <div className="cms-row__label">Or paste from Excel / Sheets</div>
      <textarea
        className="cms-input"
        rows={3}
        placeholder="Copy cells in Excel or Sheets and paste here"
        value={paste}
        onChange={(e) => setPaste(e.target.value)}
        onPaste={(e) => {
          const text = e.clipboardData.getData("text/plain");
          if (text.includes("\t") || text.includes("\n")) {
            e.preventDefault();
            onPick(parseClipboardTable(text));
          }
        }}
      />
      <div className="cms-rule__line">
        <Button size="small" disabled={!paste.trim()} onClick={() => onPick(parseClipboardTable(paste))}>
          Make table from pasted cells
        </Button>
        <Button size="small" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

function Palette({ readOnly, isPart }: { readOnly: boolean; isPart: boolean }) {
  const insert = useInsert();
  const [sizing, setSizing] = useState(false);
  const addTable = (rows: string[][]) => {
    const columns = Math.max(...rows.map((r) => r.length));
    insert("Table", { grid: { columns, rows: rows.map((cells) => ({ cells: [...cells, ...Array(columns - cells.length).fill("")] }))} });
    setSizing(false);
  };
  return (
    <div className="cms-tb-palette">
      <p className="cms-tb-hint">Click to add below the selected block, or drag onto the page. With a Header, Footer or a row of columns selected, components go into it (into a column: the first empty one, or the column of the selected block).</p>
      {PALETTE.map(([group, all]) => {
        const types = isPart ? all.filter((t) => !BAND_TYPES.includes(t)) : all;
        return (
        <div key={group}>
          <div className="cms-tb-data__title">{group}</div>
          <div className="cms-tb-palette__grid">
            <Drawer>
              {types.map((type) => (
                <Drawer.Item key={type} name={type} isDragDisabled={readOnly}>
                  {() => (
                    // Not a <button>: Puck's drag sensor ignores presses that start on buttons, which would stop drag-and-drop.
                    <div
                      role="button"
                      tabIndex={readOnly ? -1 : 0}
                      aria-disabled={readOnly}
                      className={`cms-tb-tile${type === "Table" ? " is-star" : ""}${readOnly ? " is-disabled" : ""}`}
                      onClick={() => !readOnly && (type === "Table" ? setSizing(!sizing) : insert(type))}
                      onKeyDown={(e) => {
                        if (readOnly || (e.key !== "Enter" && e.key !== " ")) return;
                        e.preventDefault();
                        if (type === "Table") setSizing(!sizing);
                        else insert(type);
                      }}
                    >
                      <Icon path={ICONS[type]} />
                      <span>{COLUMN_TYPES[type]?.tile ?? COMPONENT_LABELS[type]}</span>
                    </div>
                  )}
                </Drawer.Item>
              ))}
            </Drawer>
          </div>
          {group === "Layout" && sizing && <TableSizePicker onPick={addTable} onClose={() => setSizing(false)} />}
        </div>
        );
      })}
      <div className="cms-tb-fold">
        <b>Folded into Table:</b> fixed grid, rows, numbered boxes, repeating block, label : value, totals, formulas and amount in words.
      </div>
      <div className="cms-tb-data__title cms-tb-outline__title">Page outline</div>
      <div className="cms-tb-outline">
        <Puck.Outline />
      </div>
    </div>
  );
}

function listTable(list: CmsVariable): Partial<TableProps> {
  const fields = (list.fields || []).filter((f) => f.type !== "list").slice(0, 6);
  return {
    grid: { columns: fields.length || 1, rows: [{ cells: fields.map((f) => f.label) }, { cells: fields.map((f) => `{${f.key}}`) }]},
    format: "rows",
    repeat_list: list.key,
    repeat_from: 1,
    repeat_to: 1,
    header_rows: 1,
  };
}

const ORIGIN_LABEL: Record<string, string> = { print_form: "Typed at print", calculated: "Calculated", external: "From another system" };

function DataTab({ readOnly }: { readOnly: boolean }) {
  const insert = useInsert();
  const { groups, system, hidden = NONE } = useFields();
  const [showHidden, setShowHidden] = useState(false);
  const hiddenVars = hidden.flatMap((g) => g.variables.map((v) => ({ ...v, groupLabel: g.label })));
  const { Button } = useUi();
  const [query, setQuery] = useState("");
  const [asWhat, setAsWhat] = useState<Record<string, boolean>>({});
  const q = query.trim().toLowerCase();
  const match = (v: CmsVariable) =>
    !q || v.label.toLowerCase().includes(q) || v.key.toLowerCase().includes(q) || (v.aliases || []).some((a) => a.toLowerCase().includes(q));
  const all = [...groups, ...(system.length ? [{ id: "system", label: "Document", variables: system }] : [])];
  const addList = (v: CmsVariable, as: "table" | "block" | "sentence") => {
    const fields = (v.fields || []).filter((f) => f.type !== "list");
    if (as === "table") insert("Table", listTable(v));
    else if (as === "block")
      insert("Table", {
        ...tableDefaults(),
        format: "block",
        repeat_list: v.key,
        header_rows: 0,
        repeat_from: 0,
        repeat_to: 0,
        hide_empty_lines: true,
        grid: { columns: 1, rows: [{ cells: [fields.slice(0, 6).map((f) => `${f.label}: {${f.key}}`).join("\n")] }]},
      });
    else insert("Text", { text: `${v.label}: {=count(${v.key})} — ${fields.slice(0, 2).map((f) => f.label).join(", ")}` });
    setAsWhat({});
  };
  return (
    <div className="cms-tb-data">
      <input className="cms-input" placeholder="Search fields (also old names)" value={query} onChange={(e) => setQuery(e.target.value)} />
      <p className="cms-tb-hint">Click a field to add it to the page. A list can go in as a table, a repeating block or a sentence.</p>
      {all.map((g) => {
        const vars = g.variables.filter((v) => match(v) || (v.fields || []).some(match));
        if (!vars.length) return null;
        return (
          <div key={g.id} className="cms-tb-data__group">
            <div className="cms-tb-data__title">{g.label}</div>
            {vars.map((v) => (
              <div key={v.key}>
                <button
                  type="button"
                  className="cms-tb-var"
                  disabled={readOnly}
                  title={[v.key, ...(v.aliases || []).map((a) => `was: ${a}`)].join("\n")}
                  onClick={() => (v.type === "list" ? setAsWhat({ [v.key]: !asWhat[v.key] }) : insert("Field", { label: v.label, values: [{ key: v.key }] }))}
                >
                  <span>
                    {v.label}
                    {v.permission && <span className="cms-badge cms-badge--lock">Needs {v.permission}</span>}
                    {v.origin && v.origin !== "record" && <span className="cms-badge">{ORIGIN_LABEL[v.origin]}</span>}
                    {v.status === "sometimes" && <span className="cms-badge cms-badge--warn">Sometimes empty</span>}
                  </span>
                  <span className={`cms-tb-var__type${v.type === "list" ? " is-list" : ""}`}>{v.type === "list" ? `List · ${(v.fields || []).length}` : v.type}</span>
                </button>
                {asWhat[v.key] && (
                  <div className="cms-tb-as">
                    <span>Add {v.label} as</span>
                    <Button size="small" onClick={() => addList(v, "table")}>
                      Table
                    </Button>
                    <Button size="small" onClick={() => addList(v, "block")}>
                      Repeating block
                    </Button>
                    <Button size="small" onClick={() => addList(v, "sentence")}>
                      Sentence
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        );
      })}
      {hiddenVars.length > 0 && (
        <div className="cms-tb-data__group cms-tb-data__na">
          <button type="button" className="cms-tb-na-toggle" onClick={() => setShowHidden(!showHidden)} aria-expanded={showHidden}>
            {showHidden ? "Hide" : "Show"} {hiddenVars.length} not applicable
          </button>
          {showHidden && (
            <>
              <p className="cms-tb-hint">These fields cannot apply to this template's filters, so they would always print empty.</p>
              {hiddenVars.filter(match).map((v) => (
                <div key={v.key} className="cms-tb-var is-na" title={v.key}>
                  <span>
                    {v.label}
                    <span className="cms-badge cms-badge--na">Not applicable</span>
                  </span>
                  <span className="cms-tb-var__type">{v.groupLabel}</span>
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function PrintOptionsTab() {
  const root = usePuckState((s) => s.appState.data.root.props) as RootProps | undefined;
  const data = usePuckState((s) => s.appState.data);
  const dispatch = usePuckState((s) => s.dispatch);
  const { readOnly } = useFields();
  const options = root?.print_options ?? [];
  const setRoot = (patch: Partial<RootProps>) => !readOnly && dispatch({ type: "replaceRoot", root: { props: { ...rootDefaults(), ...root, ...patch } as Record<string, unknown> } });
  return (
    <>
      <PrintOptionsEditor options={options} usage={(id) => optionUsage(data as unknown as CmsDesignContent, id).length} onChange={(print_options) => setRoot({ print_options })} />
      <RequiredFieldsEditor keys={root?.required_keys ?? []} onChange={(required_keys) => setRoot({ required_keys })} />
    </>
  );
}

function RequiredFieldsEditor({ keys, onChange }: { keys: string[]; onChange: (keys: string[]) => void }) {
  const { index, readOnly } = useFields();
  const { Button } = useUi();
  return (
    <div className="cms-required-fields">
      <div className="cms-tb-data__title">Required fields</div>
      <p className="cms-tb-hint">The document cannot print while one of these is empty on the record. Empty ones show in orange in the preview.</p>
      {keys.map((k) => (
        <div key={k} className="cms-required-fields__row">
          <span className={index[k] ? "" : "cms-chip cms-chip--unknown"}>{index[k]?.label ?? k}</span>
          {!readOnly && (
            <Button kind="text" size="small" aria-label={`Remove ${index[k]?.label ?? k}`} onClick={() => onChange(keys.filter((x) => x !== k))}>
              ×
            </Button>
          )}
        </div>
      ))}
      {!keys.length && <div className="cms-row__hint">None. Everything may print empty.</div>}
      {!readOnly && (
        <VariableSelect
          value=""
          filter={(v) => v.type !== "list" && !keys.includes(v.key) && !v.key.startsWith(OPTION_PREFIX)}
          onChange={(k) => k && onChange([...keys, k])}
          placeholder="+ Add a required field"
        />
      )}
    </div>
  );
}

function FieldsPanel({ readOnly, guides, onGuides }: { readOnly: boolean; guides: boolean; onGuides: (on: boolean) => void }) {
  const selected = usePuckState((s) => s.selectedItem);
  const root = usePuckState((s) => s.appState.data.root.props) as RootProps | undefined;
  const dispatch = usePuckState((s) => s.dispatch);
  const getPuck = useGetPuck();
  const [tab, setTab] = useState<"content" | "style" | "rules">("content");
  const lastId = useRef<string | undefined>();
  if (selected?.props.id !== lastId.current) {
    lastId.current = selected?.props.id;
    if (tab !== "content") setTab("content");
  }
  const fullRoot = { ...rootDefaults(), ...root } as RootProps;
  if (!selected) return <RootPanel root={fullRoot} guides={guides} onGuides={onGuides} set={(patch) => !readOnly && dispatch({ type: "replaceRoot", root: { props: { ...fullRoot, ...patch } } })} />;
  const props = selected.props as Record<string, any>;
  // Patches the block's props as they are when the change lands (found by id), so a change that completes later,
  // such as an upload, does not undo edits made meanwhile, and is dropped if the block is gone.
  const set = (patch: Record<string, unknown>) => {
    if (readOnly) return;
    const { getItemById, getSelectorForId } = getPuck();
    const item = getItemById(props.id);
    const at = getSelectorForId(props.id);
    if (!item || !at) return;
    dispatch({ type: "replace", destinationIndex: at.index, destinationZone: at.zone ?? ROOT_ZONE, data: { ...item, props: { ...item.props, ...patch, id: props.id } } as never });
  };
  const content = CONTENT[selected.type];
  return (
    <>
      <PanelTabs
        tabs={[
          { id: "content", label: "Content" },
          { id: "style", label: selected.type === "Table" ? "Style & table" : "Style" },
          { id: "rules", label: "Rules" },
        ]}
        value={tab}
        onChange={(t) => setTab(t as typeof tab)}
      />
      <div className="cms-panel-body" key={props.id}>
        {tab === "content" && content?.(props, set)}
        {tab === "style" && (
          <StyleTab style={props.style} set={(style) => set({ style })} table={selected.type === "Table" ? { p: props as TableProps, set } : undefined} />
        )}
        {tab === "rules" && <RulesTab rules={props.rules} set={(rules) => set({ rules })} type={selected.type} />}
      </div>
    </>
  );
}

const MM_TO_PX = 96 / 25.4;
const PAGE_GUTTER_PX = 48;

// Scales the canvas so the whole page width fits the middle column; the iframe keeps the real page width.
function FitCanvas({ root }: { root?: Partial<RootProps> }) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let frame = 0;
    // Next frame, not inside the callback: resizing there makes the browser report a "ResizeObserver loop" error.
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setBox((old) => (old.width === width && old.height === height ? old : { width, height })));
    });
    observer.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);
  const pageWidth = pageSize(root ?? {}).width * MM_TO_PX + PAGE_GUTTER_PX;
  const scale = box.width ? Math.min(1, box.width / pageWidth) : 1;
  return (
    <div ref={ref} className="cms-tb-canvas">
      <div className="cms-tb-canvas__inner" style={{ width: Math.max(pageWidth, box.width / scale), height: box.height / scale, transform: `scale(${scale})` }}>
        <Puck.Preview />
      </div>
      {scale < 1 && <span className="cms-tb-zoom">{Math.round(scale * 100)}%</span>}
    </div>
  );
}

type Sample = "names" | "dummy" | string;
type Parts = { headers: CmsPagePart[]; footers: CmsPagePart[] };

type ShellProps = {
  readOnly: boolean;
  records: CmsSampleRecord[];
  sample: Sample;
  onSample: (s: Sample) => void;
  examples: CmsTemplateBuilderProps["examples"];
  onOutput: (purpose: "view" | "pdf" | "word") => void;
  modeLabel?: string;
  guides: boolean;
  onGuides: (on: boolean) => void;
};

function Shell({ readOnly, records, sample, onSample, examples, onOutput, modeLabel, guides, onGuides }: ShellProps) {
  const { index, naUsed = NONE } = useFields();
  const { Button, Select } = useUi();
  const [tab, setTab] = useState<"components" | "data" | "options">("components");
  const selected = usePuckState((s) => s.selectedItem);
  const root = usePuckState((s) => s.appState.data.root.props) as Partial<RootProps> | undefined;
  const count = usePuckState((s) => s.appState.data.content.length);
  const hasPast = usePuckState((s) => s.history.hasPast);
  const back = usePuckState((s) => s.history.back);
  const dispatch = usePuckState((s) => s.dispatch);
  const zone = usePuckState((s) => s.appState.ui.itemSelector?.zone);
  const bandType = usePuckState((s) => (zone && zone !== ROOT_ZONE ? s.appState.data.content.find((c) => `${c.props.id}:${SLOT}` === zone)?.type : undefined));
  const label = selected
    ? `${bandType ? `${COMPONENT_LABELS[bandType]} › ` : ""}${COMPONENT_LABELS[selected.type] ?? selected.type}`
    : modeLabel
      ? "Part setup"
      : "Page setup";
  const historyIndex = usePuckState((s) => s.history.index);
  const pages = usePuckState((s) => pageCount(s.appState.data.content as unknown as CmsComponentData[]));
  const sheets = useSyncExternalStore(canvasSheets.subscribe, canvasSheets.get);
  const selectedPage = usePuckState((s) =>
    pageOfBlock(s.appState.data.content as unknown as CmsComponentData[], (s.selectedItem?.props as { id?: string } | undefined)?.id)
  );
  const [deleting, setDeleting] = useState<number | null>(null);
  const editContent = (fn: (content: CmsComponentData[]) => CmsComponentData[]) =>
    dispatch({ type: "setData", recordHistory: true, data: (prev) => ({ ...prev, content: fn(prev.content as unknown as CmsComponentData[]) as never }) });
  const [loaded, setLoaded] = useState<LoadedExample | null>(null);
  useEffect(() => {
    const next = trackExample(loaded, historyIndex);
    if (next !== loaded) setLoaded(next);
  }, [loaded, historyIndex]);
  const exampleId = loaded?.id ?? "";
  const loadExample = (id: string) => {
    const example = examples?.find((e) => e.id === id);
    if (!example) return;
    setLoaded(startExample(id, historyIndex));
    dispatch({ type: "setData", recordHistory: true, data: normalizeDesign(example.design.content) as Data });
  };
  return (
    <PageCountContext.Provider value={pages}>
    <div className="cms-tb">
      <div className="cms-tb-toolbar">
        <Button disabled={!hasPast || readOnly} onClick={back}>
          Undo
        </Button>
        <Select
          className="cms-tb-sample"
          width={260}
          value={sample}
          onChange={onSample}
          aria-label="Show on the page"
          options={[
            { value: "names", label: "Show field names" },
            { value: "dummy", label: "Show dummy data" },
            ...(records.length
              ? [{ label: "Sample record", options: records.map((r) => ({ value: r.id, label: `${r.label}${r.sublabel ? ` · ${r.sublabel}` : ""}` })) }]
              : []),
          ]}
        />
        <Button onClick={() => onOutput("view")}>Preview</Button>
        <Button onClick={() => onOutput("pdf")}>Test PDF</Button>
        <Button active={!selected} onClick={() => dispatch({ type: "setUi", ui: { itemSelector: null } })}>
          Page setup · {root?.paper ?? "A4"} · {root?.orientation === "landscape" ? "Landscape" : "Portrait"} · {root?.margin_mm ?? 12} mm
        </Button>
        {!!examples?.length && !readOnly && (
          <Select
            className="cms-tb-example"
            width={260}
            value={exampleId}
            onChange={loadExample}
            placeholder="Example…"
            aria-label="Load an example"
            options={[...(exampleId ? [] : [{ value: "", label: "Example…" }]), ...examples.map((e) => ({ value: e.id, label: `Example: ${e.label}` }))]}
          />
        )}
        {!readOnly && (
          <span className="cms-tb-pages">
            <Button
              onClick={() => {
                editContent((content) => addPage(content, newId("PageBreak")));
                dispatch({ type: "setUi", ui: { itemSelector: null } });
              }}
            >
              Add page
            </Button>
            {pages > 1 &&
              (deleting ? (
                <span className="cms-tb-confirm">
                  Delete page {deleting} and its content? Header, footer and letterhead stay.
                  <Button
                    kind="primary"
                    onClick={() => {
                      editContent((content) => deletePage(content, deleting));
                      dispatch({ type: "setUi", ui: { itemSelector: null } });
                      setDeleting(null);
                    }}
                  >
                    Delete
                  </Button>
                  <Button onClick={() => setDeleting(null)}>Cancel</Button>
                </span>
              ) : (
                <Select
                  className="cms-tb-delete-page"
                  width={150}
                  value=""
                  placeholder="Delete page…"
                  aria-label="Delete a page"
                  onChange={(v) => v && setDeleting(Number(v))}
                  options={[{ value: "", label: "Delete page…" }, ...Array.from({ length: pages }, (_, i) => ({ value: String(i + 1), label: `Delete page ${i + 1}` }))]}
                />
              ))}
            <span className="cms-tb-hint" title="Pages are the ones added with Add page. A page that runs long fills more than one sheet.">
              {pages === 1 ? "1 page" : `${pages} pages`}
              {sheets > pages ? ` · ${sheets} sheets on the canvas` : ""}
            </span>
          </span>
        )}
        {readOnly && <span className="cms-tb-badge">Read only</span>}
      </div>
      <div className="cms-tb-body">
        <aside className="cms-tb-left">
          <div className="cms-tb-tabs" role="tablist">
            {(
              [
                ["components", "Components"],
                ["data", "Data"],
                ["options", "Print options"],
              ] as const
            ).map(([id, text]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "is-on" : ""} onClick={() => setTab(id)}>
                {text}
              </button>
            ))}
          </div>
          {tab === "components" && <Palette readOnly={readOnly} isPart={!!modeLabel} />}
          {tab === "data" && <DataTab readOnly={readOnly} />}
          {tab === "options" && <PrintOptionsTab />}
        </aside>
        <main className="cms-tb-center">
          <div className="cms-tb-crumb">
            {modeLabel ? `${modeLabel} › ` : selectedPage === "all" ? "All pages › " : `Page ${selectedPage ?? 1} › `}
            <strong>{label}</strong>
            {!count && <span className="cms-tb-empty"> · Add your first component from the left. Start with a Table for boxes and lists, or load an example.</span>}
          </div>
          {naUsed.length > 0 && (
            <div className="cms-tb-warnline" role="status">
              Not applicable to this template's filters, so they will print empty:{" "}
              {naUsed
                // A list that cannot apply is named once, not with each of its fields.
                .filter((k) => !(index[k]?.listKey && naUsed.includes(index[k]!.listKey!)))
                .map((k) => index[k]?.label ?? k)
                .join(", ")}
            </div>
          )}
          <FitCanvas root={root} />
        </main>
        <aside className="cms-tb-right">
          <div className="cms-tb-right__head">
            <div className="cms-tb-right__title">{label}</div>
            <div className="cms-tb-right__sub">
              {selected
                ? "Click anything on the page to set it up."
                : modeLabel
                ? "A change here applies at once to every template that uses this part."
                : "Applies to every page of this template."}
            </div>
          </div>
          <FieldsPanel readOnly={readOnly} guides={guides} onGuides={onGuides} />
        </aside>
      </div>
    </div>
    </PageCountContext.Provider>
  );
}

function OptionInputs({
  options,
  values,
  onChange,
  sourceItems,
  parts,
}: {
  options: CmsPrintOption[];
  values: Record<string, unknown>;
  onChange: (v: Record<string, unknown>) => void;
  sourceItems: (key: string) => CmsValues[];
  parts: Parts;
}) {
  const { Select } = useUi();
  const { index } = useFields();
  // An item is named by its list's own fields, never by one that needs a permission.
  const itemLabel = (source: string, item: CmsValues) =>
    Object.values(index)
      .filter((f) => f.listKey === source && f.type !== "list" && !f.permission && !isEmpty(item[f.key]) && typeof item[f.key] !== "object")
      .slice(0, 2)
      .map((f) => formatValue(item[f.key], f, "auto", item))
      .join(" · ");
  const set = (id: string, v: unknown) => onChange({ ...values, [id]: v });
  if (!options.length) return <p className="cms-tb-hint">This template has no print options. Add them on the Print options tab.</p>;
  return (
    <div className="cms-optinputs">
      {options.map((o) => {
        const v = values[o.id];
        const missing = !!o.required && isEmpty(v);
        return (
          <div key={o.id} className={`cms-row${missing ? " cms-row--required" : ""}`}>
            <div className="cms-row__label">
              {o.label}
              {o.required && <span className="cms-required"> · required</span>}
            </div>
            {(o.type === "yes_no" || o.type === "landscape") && (
              <label className="cms-toggle">
                <input type="checkbox" checked={!!v} onChange={(e) => set(o.id, e.target.checked)} />
                <span>{v ? "Yes" : "No"}</span>
              </label>
            )}
            {o.type === "text" &&
              (o.multiline ? (
                <textarea className="cms-input" rows={3} value={String(v ?? "")} onChange={(e) => set(o.id, e.target.value)} />
              ) : (
                <input className="cms-input" value={String(v ?? "")} onChange={(e) => set(o.id, e.target.value)} />
              ))}
            {o.type === "select" && (
              <Select
                value={String(v ?? "")}
                onChange={(x) => set(o.id, x)}
                options={[{ value: "", label: "—" }, ...(o.options || []).map((x) => ({ value: x, label: x }))]}
              />
            )}
            {o.type === "record_picker" && (
              <div className="cms-clauses">
                {sourceItems(o.source || "").map((item, i) => {
                  const picked = (v as number[]) || [];
                  return (
                    <label key={i} className="cms-toggle">
                      <input
                        type="checkbox"
                        checked={!picked.length || picked.includes(i)}
                        onChange={(e) => {
                          const all = sourceItems(o.source || "").map((_, j) => j);
                          const base = picked.length ? picked : all;
                          const next = e.target.checked ? [...base, i] : base.filter((x) => x !== i);
                          set(o.id, next.length === all.length ? [] : next.sort((a, b) => a - b));
                        }}
                      />
                      <span>{itemLabel(o.source || "", item) || `Item ${i + 1}`}</span>
                    </label>
                  );
                })}
                {!sourceItems(o.source || "").length && <span className="cms-row__hint">No items on this record.</span>}
              </div>
            )}
            {(o.type === "table_input" || o.type === "type_quantity") && (
              <TableInput columns={o.type === "type_quantity" ? TYPE_QUANTITY : o.columns || []} rows={(v as Record<string, string>[]) || []} id={o.id} onChange={(rows) => set(o.id, rows)} />
            )}
            {o.type === "letter_head" && (
              <Select
                value={String(v ?? "")}
                onChange={(x) => set(o.id, x)}
                options={[{ value: "", label: "Template default" }, ...parts.headers.map((h) => ({ value: h.id, label: h.label }))]}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

function TableInput({ columns, rows, id, onChange }: { columns: string[]; rows: Record<string, string>[]; id: string; onChange: (r: Record<string, string>[]) => void }) {
  const { Button } = useUi();
  const col = (i: number) => `${OPTION_PREFIX}${id}.c${i + 1}`;
  return (
    <div className="cms-tinput">
      {rows.map((row, r) => (
        <div key={r} className="cms-rule__line">
          {columns.map((c, i) => (
            <input key={c} className="cms-input" placeholder={c} value={row[col(i)] ?? ""} onChange={(e) => onChange(rows.map((x, j) => (j === r ? { ...x, [col(i)]: e.target.value } : x)))} />
          ))}
          <Button kind="text" size="small" aria-label="Remove row" onClick={() => onChange(rows.filter((_, j) => j !== r))}>
            ×
          </Button>
        </div>
      ))}
      <Button kind="link" size="small" onClick={() => onChange([...rows, {}])}>
        + Add a row
      </Button>
    </div>
  );
}

export function CmsTemplateBuilder({
  value,
  onChange,
  variables,
  systemVariables = NONE,
  sampleRecords,
  assets: assetSource,
  recordValues,
  previewUsers = NONE,
  pageParts = EMPTY_PARTS,
  letterheads = NO_LETTERHEADS,
  mode = "template",
  examples,
  onTestRender,
  readOnly = false,
  invalidVariables = NONE,
  filterFacts,
  currencies,
  height = "100%",
  ui,
}: CmsTemplateBuilderProps): ReactElement {
  const uiCtx = useMemo(() => uiState(ui), [ui?.Button, ui?.Select]);
  const { Button, Select } = uiCtx;
  // Old saved designs with merged cells are converted on load.
  const content = useMemo(() => normalizeDesign(value.content), [value.content]);
  const [data, setData] = useState<CmsDesignContent>(content);
  const root = resolveRoot(data.root.props as Partial<RootProps>);
  const printOptions = root.print_options;
  const optionsKey = JSON.stringify(printOptions);
  const index = useMemo(
    () => buildIndex(variables, systemVariables, printOptions),
    [variables, systemVariables, optionsKey]
  );
  const factsKey = JSON.stringify(filterFacts || {});
  const applicable = useMemo(() => splitApplicable(variables, filterFacts), [variables, factsKey]);
  const groups = useMemo(
    () =>
      printOptions.length
        ? [...applicable.usable, { id: "print_options", label: "Print options", variables: optionVariables(printOptions) }]
        : applicable.usable,
    [applicable, optionsKey]
  );
  const dummy = useMemo(() => exampleValues(index), [index]);
  const used = useMemo(() => withDependencies(variablesUsed(data), index).join("|"), [data, index]);
  const notApplicableUsed = useMemo(() => {
    const out = new Set(applicable.keys);
    return variablesUsed(data).filter((k) => out.has(k));
  }, [data, applicable]);
  const invalid = useMemo(() => [...invalidVariables, ...notApplicableUsed], [invalidVariables, notApplicableUsed]);
  const requiredKeys = root.required_keys || NONE;
  const [records, setRecords] = useState<CmsSampleRecord[]>([]);
  const [sample, setSample] = useState<Sample>("names");
  const [userId, setUserId] = useState("");
  // The values last loaded, and the record they belong to: another record's values never show.
  const [loaded, setLoaded] = useState<{ sample: Sample; values: CmsValues } | null>(null);
  // How the last request for values ended.
  const [answered, setAnswered] = useState<{ request: object; ok: boolean } | null>(null);
  const [chosen, setChosen] = useState<Record<string, unknown>>({});
  const [guides, setGuides] = useState(false);
  const [output, setOutput] = useState<{ purpose: "view" | "pdf" | "word"; win?: Window | null; data: CmsDesignContent; request: number } | null>(null);

  useEffect(() => {
    let live = true;
    sampleRecords?.("").then((r) => live && setRecords(r));
    return () => {
      live = false;
    };
  }, [sampleRecords]);

  useEffect(() => setChosen({}), [optionsKey]);

  const optionValues = useMemo(() => ({ ...optionDefaults(printOptions), ...chosen }), [optionsKey, chosen]);

  // A new object for each record, field list or print option change: values answer the request they were asked with.
  const request = useMemo(() => ({}), [sample, used, recordValues, optionValues]);
  const onRecord = sample !== "names" && sample !== "dummy";
  useEffect(() => {
    if (!onRecord || !recordValues) return;
    let live = true;
    recordValues(sample, used ? used.split("|") : [], optionValues).then(
      (v) => {
        if (!live) return;
        setLoaded({ sample, values: v });
        setAnswered({ request, ok: true });
      },
      () => live && setAnswered({ request, ok: false })
    );
    return () => {
      live = false;
    };
  }, [request]);
  const recordStatus = !onRecord || !recordValues ? "ready" : answered?.request !== request ? "loading" : answered.ok ? "ready" : "error";

  const mode2: RenderMode = sample === "names" ? "names" : "values";
  const user = previewUsers.find((u) => u.id === userId);
  // values: what prints. pickable: the same before record pickers narrow their lists, so a pick's position stays the same.
  const { values, pickable } = useMemo(() => {
    const base = !onRecord ? dummy : loaded?.sample === sample ? loaded.values : {};
    return {
      values: applyPrintOptions(base, printOptions, optionValues),
      pickable: applyPrintOptions(base, printOptions.filter((o) => o.type !== "record_picker"), optionValues),
    };
  }, [sample, dummy, loaded, optionValues, optionsKey]);
  const sourceItems = (key?: string) => (key && Array.isArray(pickable[key]) ? (pickable[key] as CmsValues[]) : []);

  const [assetList, setAssetList] = useState<CmsAsset[]>([]);
  useEffect(() => {
    let live = true;
    assetSource?.list().then((list) => live && setAssetList(list));
    return () => {
      live = false;
    };
  }, [assetSource]);
  const assetUrls = useMemo(() => Object.fromEntries(assetList.map((a) => [a.id, a.url])), [assetList]);
  const upload = useMemo(
    () =>
      assetSource
        ? async (file: File) => {
            const asset = await assetSource.upload(file);
            setAssetList((list) => [...list.filter((a) => a.id !== asset.id), asset]);
            return asset;
          }
        : undefined,
    [assetSource]
  );
  const renderState = useMemo<RenderState>(
    () => ({ mode: mode2, values: mode2 === "names" ? {} : values, index, invalid, user, unrestricted: !user, parts: pageParts, content: data.content, guides, required: requiredKeys, assets: assetUrls, grouping: root.number_grouping }),
    [mode2, values, index, invalid, user, pageParts, data.content, guides, requiredKeys, assetUrls, root.number_grouping]
  );
  const letterHead = String(printOptions.find((o) => o.type === "letter_head") ? optionValues[printOptions.find((o) => o.type === "letter_head")!.id] ?? "" : "");
  const landscape = printOptions.some((o) => o.type === "landscape" && !!optionValues[o.id]);
  // A record picker saves [] for "all items", so a required one is missing only when the list has no items.
  const missingRequired = [
    ...printOptions.filter((o) => o.required && (o.type === "record_picker" ? !sourceItems(o.source).length : isEmpty(optionValues[o.id]))).map((o) => o.label),
    ...(mode2 === "values" ? requiredKeys.filter((k) => isEmpty(values[k])).map((k) => index[k]?.label ?? k) : []),
  ];
  const previewState = useMemo<RenderState>(() => ({ ...renderState, mode: "values", values, guides: false, letterHead }), [renderState, values, letterHead]);
  const basePt = Number(data.root?.props?.base_pt) || 9;
  const fieldsState = useMemo<FieldsState>(
    () => ({ groups, system: systemVariables, index, readOnly, users: previewUsers, parts: pageParts, letterheads, hidden: applicable.hidden, naUsed: notApplicableUsed, assets: assetList, upload, basePt, currencies }),
    [groups, systemVariables, index, readOnly, previewUsers, pageParts, letterheads, applicable, notApplicableUsed, assetList, upload, basePt, currencies]
  );

  const [schema] = useState(() => schemaToSave(value));
  const handleChange = useCallback(
    (next: Data) => {
      const content = next as unknown as CmsDesignContent;
      setData(content);
      const keys = withDependencies(variablesUsed(content), index);
      onChange({ engine: "puck", engine_version: PUCK_VERSION, schema_version: schema, content }, { variablesUsed: keys, assetIds: assetsUsed(content) });
    },
    [onChange, index, schema]
  );

  const recordBlock = recordStatus === "error" ? "The record's values could not be loaded" : recordStatus === "loading" ? "Loading the record…" : null;
  const blocked = missingRequired.length > 0 || !!recordBlock;
  const startOutput = (purpose: "view" | "pdf" | "word") => {
    if (purpose !== "view" && blocked) {
      setOutput((prev) => ({ purpose: "view", data, request: (prev?.request ?? 0) + 1 }));
      return;
    }
    if (purpose !== "view" && onTestRender) return onTestRender(purpose);
    const win = purpose === "pdf" ? window.open("", "_blank") : undefined;
    setOutput((prev) => ({ purpose, win, data, request: (prev?.request ?? 0) + 1 }));
  };

  const cancelOutput = () => {
    output?.win?.close();
    setOutput((prev) => prev && { ...prev, purpose: "view", win: undefined });
  };
  // A test print still waiting when a print option changes waits for the new values too; it stops when they fail to load.
  useEffect(() => {
    if (output && output.purpose !== "view" && recordStatus === "error") cancelOutput();
  }, [output, recordStatus]);

  const onPagesReady = (el: HTMLDivElement) => {
    if (!output) return;
    if (output.purpose !== "view" && recordStatus !== "ready") return;
    if (output.purpose !== "view" && blocked) return cancelOutput();
    const outRoot = outputRoot(output.data);
    if (output.purpose === "pdf" && output.win) printPages(output.win, el, outRoot);
    if (output.purpose === "word") void downloadWord(el, outRoot, (outRoot.title || "cms-template").replace(/[^\w-]+/g, "-").toLowerCase()).catch((e) => console.error("Test Word failed", e));
    if (output.purpose !== "view") setOutput({ ...output, purpose: "view", win: undefined });
  };

  function outputRoot(content: CmsDesignContent): RootProps {
    const base = resolveRoot(content.root.props as Partial<RootProps>);
    return landscape ? { ...base, orientation: "landscape" } : base;
  }

  const modeLabel = mode === "header" ? "Editing a header" : mode === "footer" ? "Editing a footer" : undefined;
  const sampleLabel = sample === "names" || sample === "dummy" ? "dummy data" : records.find((r) => r.id === sample)?.label;

  return (
    <UiContext.Provider value={uiCtx}>
      <FieldsContext.Provider value={fieldsState}>
        <RenderContext.Provider value={renderState}>
          <div className="cms-tb-root" style={{ height }}>
            <Puck config={builderConfig as Config} data={content as Data} onChange={handleChange} permissions={readOnly ? READ_ONLY : undefined} overrides={OVERRIDES as never}>
              <CanvasBridge readOnly={readOnly}>
              <Shell
                readOnly={readOnly}
                records={records}
                sample={sample}
                onSample={setSample}
                examples={mode === "template" ? examples : undefined}
                onOutput={startOutput}
                modeLabel={modeLabel}
                guides={guides}
                onGuides={setGuides}
              />
              </CanvasBridge>
            </Puck>
            {output && (
              <div className="cms-tb-preview" role="dialog" aria-label="Preview">
                <div className="cms-tb-preview__bar">
                  <span>
                    Preview · {sampleLabel}
                    {user ? ` · as ${user.name}` : ""}
                  </span>
                  <span className="cms-tb-preview__actions">
                    {recordBlock ? (
                      <span className="cms-required">{recordBlock}</span>
                    ) : (
                      missingRequired.length > 0 && <span className="cms-required">Fill {missingRequired.join(", ")} to print</span>
                    )}
                    <Button disabled={blocked} onClick={() => startOutput("pdf")}>
                      Test PDF
                    </Button>
                    <Button disabled={blocked} onClick={() => startOutput("word")}>
                      Test Word
                    </Button>
                    <Button onClick={() => setOutput(null)}>Close</Button>
                  </span>
                </div>
                <div className="cms-tb-preview__body">
                  <aside className="cms-tb-preview__side">
                    {previewUsers.length > 0 && (
                      <div className="cms-row">
                        <div className="cms-row__label">Preview as</div>
                        <Select
                          value={userId}
                          onChange={setUserId}
                          aria-label="Preview as"
                          options={[{ value: "", label: "All fields (no restrictions)" }, ...previewUsers.map((u) => ({ value: u.id, label: u.name }))]}
                        />
                      </div>
                    )}
                    <div className="cms-tb-data__title">Print options</div>
                    <OptionInputs
                      options={printOptions}
                      values={optionValues}
                      onChange={setChosen}
                      sourceItems={sourceItems}
                      parts={pageParts}
                    />
                  </aside>
                  <div className="cms-tb-preview__page">
                    <RenderContext.Provider value={previewState}>
                      <PagedView
                        content={output.data.content}
                        root={outputRoot(output.data)}
                        onReady={onPagesReady}
                        requestId={output.request}
                      />
                    </RenderContext.Provider>
                  </div>
                </div>
              </div>
            )}
          </div>
        </RenderContext.Provider>
      </FieldsContext.Provider>
    </UiContext.Provider>
  );
}
