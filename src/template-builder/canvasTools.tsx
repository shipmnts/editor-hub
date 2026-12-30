// Canvas-only tools (no effect on print): drag column borders, and the right-click menu of a table cell.
// They only render while editing on the canvas (CanvasContext is set); server and preview never see them.
import { useContext, useEffect, useLayoutEffect, useRef, useState, type ReactElement, type RefObject } from "react";
import { createPortal } from "react-dom";
import { resizeWidths, type TableEdit } from "./grid";
import { letterAt } from "./pager";
import { CanvasContext } from "./render";

// Handles on the borders between columns. edges: the column borders in px from the left of the box (first = 0,
// last = full width), read after each render; onCommit gets the new widths in px when the drag ends.
export function ColumnResizer({ box, edges, onCommit }: { box: RefObject<HTMLElement | null>; edges: () => number[] | null; onCommit: (widths: number[]) => void }): ReactElement | null {
  const canvas = useContext(CanvasContext);
  const [pos, setPos] = useState<number[] | null>(null);
  const [drag, setDrag] = useState<{ index: number; startX: number; delta: number } | null>(null);
  const refresh = () => {
    const next = edges();
    setPos((old) => (JSON.stringify(next) === JSON.stringify(old) ? old : next));
  };
  useLayoutEffect(refresh);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let frame = 0;
    // Updating state inside the observer's callback resizes in the same frame and makes the browser report a
    // "ResizeObserver loop" error; the next frame is soon enough.
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(refresh);
    });
    observer.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [box.current]);
  const layer = useRef<HTMLDivElement>(null);
  // Puck's canvas stops pointerdown before it reaches the handle, and would start dragging the whole block, so the
  // press is taken at the window's capture phase, ahead of everything else.
  useEffect(() => {
    const win = layer.current?.ownerDocument.defaultView;
    if (!win || !canvas) return;
    const down = (e: PointerEvent) => {
      const handle = (e.target as HTMLElement | null)?.closest?.("[data-resize-index]") as HTMLElement | null;
      if (!handle || e.button !== 0 || handle.parentElement !== layer.current) return;
      e.preventDefault();
      e.stopPropagation();
      setDrag({ index: Number(handle.dataset.resizeIndex), startX: e.clientX, delta: 0 });
    };
    win.addEventListener("pointerdown", down, true);
    return () => win.removeEventListener("pointerdown", down, true);
  }, [canvas, !!pos]);
  const latest = useRef({ drag, pos, onCommit });
  latest.current = { drag, pos, onCommit };
  useEffect(() => {
    if (!drag) return;
    const doc = box.current?.ownerDocument ?? document;
    const move = (e: PointerEvent) => setDrag((d) => (d ? { ...d, delta: e.clientX - d.startX } : d));
    const up = (e: PointerEvent) => {
      const { drag: d, pos: edgesNow, onCommit: commit } = latest.current;
      setDrag(null);
      const delta = d ? e.clientX - d.startX : 0;
      if (d && edgesNow && Math.abs(delta) > 1) {
        const widths = edgesNow.slice(1).map((x, i) => x - edgesNow[i]);
        commit(resizeWidths(widths, d.index, delta));
      }
    };
    doc.addEventListener("pointermove", move);
    doc.addEventListener("pointerup", up);
    return () => {
      doc.removeEventListener("pointermove", move);
      doc.removeEventListener("pointerup", up);
    };
  }, [!!drag]);
  if (!canvas || !pos || pos.length < 3) return null;
  return (
    <div ref={layer} className="cms-colresize" aria-hidden="true">
      {pos.slice(1, -1).map((x, i) => {
        const index = i + 1;
        const shift = drag?.index === index ? drag.delta : 0;
        return <Handle key={index} index={index} left={x + shift - 3} active={drag?.index === index} />;
      })}
    </div>
  );
}

// One border handle, marked so the press can be caught before Puck sees it (see ColumnResizer).
function Handle({ left, index, active }: { left: number; index: number; active: boolean }): ReactElement {
  return <span data-resize-index={index} className={`cms-colresize__handle${active ? " is-dragging" : ""}`} style={{ left: `${left}px` }} title="Drag to change the column widths" />;
}

// Borders of a row of columns (or <col> elements), in px from the left of `box`.
export function edgesOf(box: HTMLElement | null, cells: Element[]): number[] | null {
  if (!box || !cells.length) return null;
  const left = box.getBoundingClientRect().left;
  const edges = [Math.round(cells[0].getBoundingClientRect().left - left), ...cells.map((c) => Math.round(c.getBoundingClientRect().right - left))];
  return edges.every((e, i) => i === 0 || e > edges[i - 1]) ? edges : null;
}

type MenuState = { x: number; y: number; r: number; c: number; span: number; columns: number; rows: number };

// The right-click menu of a table cell: insert or delete rows and columns, span, bold, alignment.
export function CellMenu({ tableId, menu, doc, onClose }: { tableId: string; menu: MenuState; doc: Document; onClose: () => void }): ReactElement | null {
  const canvas = useContext(CanvasContext);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => (canvas && ref.current ? canvas.attachHandle(ref.current) : undefined), [canvas]);
  useEffect(() => {
    const away = (e: Event) => !ref.current?.contains(e.target as Node) && onClose();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    doc.addEventListener("pointerdown", away, true);
    doc.addEventListener("keydown", esc);
    return () => {
      doc.removeEventListener("pointerdown", away, true);
      doc.removeEventListener("keydown", esc);
    };
  }, [doc, onClose]);
  if (!canvas) return null;
  const run = (e: TableEdit) => {
    canvas.editTable(tableId, e);
    onClose();
  };
  const { r, c } = menu;
  const items: { label: string; edit: TableEdit; disabled?: boolean }[] = [
    { label: "Insert row above", edit: { kind: "addRow", at: r } },
    { label: "Insert row below", edit: { kind: "addRow", at: r + 1 } },
    { label: "Insert column left", edit: { kind: "addCol", at: c } },
    { label: "Insert column right", edit: { kind: "addCol", at: c + menu.span } },
    { label: "Delete row", edit: { kind: "removeRow", at: r }, disabled: menu.rows <= 1 },
    { label: "Delete column", edit: { kind: "removeCol", at: c }, disabled: menu.columns <= 1 },
    { label: "Span one more column", edit: { kind: "span", r, c, n: menu.span + 1 }, disabled: c + menu.span >= menu.columns },
    { label: "Back to one column", edit: { kind: "span", r, c, n: 1 }, disabled: menu.span <= 1 },
    { label: "Bold", edit: { kind: "bold", r, c } },
    { label: "Align left / centre / right", edit: { kind: "align", r, c } },
  ];
  return createPortal(
    <div ref={ref} className="cms-cellmenu" role="menu" style={{ left: menu.x, top: menu.y }} onContextMenu={(e) => e.preventDefault()}>
      {items.map((it) => (
        <button key={it.label} type="button" role="menuitem" disabled={it.disabled} onClick={() => run(it.edit)}>
          {it.label}
        </button>
      ))}
    </div>,
    doc.body
  );
}

export type { MenuState };

export type MenuItem = { label: string; run: () => void; disabled?: boolean };

// A right-click menu of plain actions (a row of columns uses it), styled as the table cell menu.
export function ActionMenu({ at, doc, items, onClose }: { at: { x: number; y: number }; doc: Document; items: MenuItem[]; onClose: () => void }): ReactElement | null {
  const canvas = useContext(CanvasContext);
  const ref = useRef<HTMLDivElement>(null);
  // Opens left of / above the pointer when it would run past the edge of the page view.
  const [pos, setPos] = useState(at);
  useLayoutEffect(() => {
    const el = ref.current;
    const view = doc.defaultView;
    if (!el || !view) return;
    const { width, height } = el.getBoundingClientRect();
    setPos({ x: at.x + width > view.innerWidth ? Math.max(0, at.x - width) : at.x, y: at.y + height > view.innerHeight ? Math.max(0, at.y - height) : at.y });
  }, [at.x, at.y, doc]);
  useEffect(() => (canvas && ref.current ? canvas.attachHandle(ref.current) : undefined), [canvas]);
  useEffect(() => {
    const away = (e: Event) => !ref.current?.contains(e.target as Node) && onClose();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    doc.addEventListener("pointerdown", away, true);
    doc.addEventListener("keydown", esc);
    return () => {
      doc.removeEventListener("pointerdown", away, true);
      doc.removeEventListener("keydown", esc);
    };
  }, [doc, onClose]);
  if (!canvas) return null;
  return createPortal(
    <div ref={ref} className="cms-cellmenu" role="menu" style={{ left: pos.x, top: pos.y }} onContextMenu={(e) => e.preventDefault()}>
      {items.map((it) => (
        <button
          key={it.label}
          type="button"
          role="menuitem"
          disabled={it.disabled}
          onClick={() => {
            onClose();
            it.run();
          }}
        >
          {it.label}
        </button>
      ))}
    </div>,
    doc.body
  );
}

// Row numbers and column letters around a table on the canvas, as in the panel's cell grid (so "row 3, column B"
// means the same in both). Read from the rendered cells after each render; nothing here prints.
// cells: which cells to read (a row of columns reads only its own, not those of a table inside a column); rows: false
// leaves out the row numbers (a row of columns has one row).
export function GridLabels({ box, table, cells = "[data-cell]", rows = true }: { box: RefObject<HTMLElement | null>; table: RefObject<HTMLTableElement | null>; cells?: string; rows?: boolean }): ReactElement | null {
  const [labels, setLabels] = useState<{ text: string; x: number; y: number }[]>([]);
  useLayoutEffect(() => {
    const el = box.current;
    const t = table.current;
    if (!el || !t) return;
    const origin = el.getBoundingClientRect();
    const out: { text: string; x: number; y: number }[] = [];
    // Letters sit on the top border, so they cover as little as possible of a title just above the table.
    const top = t.getBoundingClientRect().top - origin.top;
    const seenCols = new Set<number>();
    const seenRows = new Set<number>();
    t.querySelectorAll<HTMLElement>(cells).forEach((cell) => {
      const [r, c] = (cell.dataset.cell || "").split(":").map(Number);
      const rect = cell.getBoundingClientRect();
      if (rows && !seenRows.has(r)) {
        seenRows.add(r);
        out.push({ text: String(r + 1), x: rect.left - origin.left - 9, y: rect.top - origin.top + Math.min(rect.height / 2, 9) });
      }
      // A spanning cell would put its letter between two columns; only single cells name a column.
      if (!seenCols.has(c) && (cell as HTMLTableCellElement).colSpan === 1) {
        seenCols.add(c);
        out.push({ text: letterAt(c), x: rect.left - origin.left + rect.width / 2, y: top });
      }
    });
    setLabels((old) => (JSON.stringify(old) === JSON.stringify(out) ? old : out));
  });
  if (!labels.length) return null;
  return (
    <div className="cms-gridlabels" aria-hidden="true">
      {labels.map((l) => (
        <span key={`${l.text}-${Math.round(l.x)}-${Math.round(l.y)}`} style={{ left: l.x, top: l.y }}>
          {l.text}
        </span>
      ))}
    </div>
  );
}
