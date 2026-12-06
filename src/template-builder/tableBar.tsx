// The rest of the table bar on the canvas (the panel has the same settings): text size, fill, borders and row height
// for the cell the cursor is in, a field inserted into that cell, and "repeat this row for each …".
import { useContext, useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { BORDER_PRESETS, FieldPopover, useFields } from "./fields";
import type { TableEdit } from "./grid";
import { CanvasContext, type Size } from "./render";
import type { CellStyle, TableProps } from "./table";

type Cell = { r: number; c: number };
type Props = { table: TableProps & { id: string }; cell: Cell | null; run: (e: TableEdit) => void };

const SIZES: { value: Size | ""; label: string }[] = [
  { value: "S", label: "Small" },
  { value: "", label: "Normal" },
  { value: "L", label: "Large" },
  { value: "XL", label: "Larger" },
];
const FILLS = ["", "#f2f3f5", "#e8f0fe", "#e6f4ea", "#fff3cd", "#fde8e8", "#1f3a5f"];

// A button in the table bar that opens a small panel under it. The panel is marked as part of the canvas tools so
// Puck does not treat clicks in it as clicks on the page.
function BarMenu({ label, title, disabled, children, open, setOpen }: { label: ReactNode; title: string; disabled?: boolean; children: ReactNode; open: boolean; setOpen: (v: boolean) => void }) {
  const canvas = useContext(CanvasContext);
  const panel = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLSpanElement>(null);
  useEffect(() => (open && canvas && panel.current ? canvas.attachHandle(panel.current) : undefined), [open, canvas]);
  useEffect(() => {
    if (!open) return;
    const doc = wrap.current?.ownerDocument;
    const away = (e: Event) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    doc?.addEventListener("pointerdown", away, true);
    doc?.addEventListener("keydown", esc);
    return () => {
      doc?.removeEventListener("pointerdown", away, true);
      doc?.removeEventListener("keydown", esc);
    };
  }, [open]);
  return (
    <span ref={wrap} className="cms-tbar-menu">
      <button type="button" className="cms-tbar-btn" title={title} aria-label={title} aria-expanded={open} disabled={disabled} onClick={() => setOpen(!open)}>
        {label}
      </button>
      {open && (
        <div ref={panel} className="cms-tbar-panel" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
          {children}
        </div>
      )}
    </span>
  );
}

export function TableBarExtras({ table, cell, run }: Props): ReactElement {
  const canvas = useContext(CanvasContext);
  const { groups, index } = useFields();
  const [menu, setMenu] = useState<"" | "look" | "repeat">("");
  const [picking, setPicking] = useState(false);
  const fieldBtn = useRef<HTMLButtonElement>(null);
  const style: CellStyle = (cell && (table.grid.rows[cell.r]?.styles?.[cell.c] as CellStyle | null)) || {};
  const height = cell ? table.grid.rows[cell.r]?.height_mm ?? 0 : 0;
  const lists = groups.flatMap((g) => g.variables.filter((v) => v.type === "list"));
  const repeating = cell && table.repeat_list && cell.r >= table.repeat_from && cell.r <= table.repeat_to ? table.repeat_list : "";
  const setStyle = (patch: Partial<CellStyle>) => cell && run({ kind: "style", r: cell.r, c: cell.c, patch });
  const insertField = (key: string) => {
    setPicking(false);
    if (!cell) return;
    const text = table.grid.rows[cell.r]?.cells[cell.c] ?? "";
    const insert = index[key]?.type === "list" && !key.startsWith("=") ? `=count(${key})` : key;
    run({ kind: "text", r: cell.r, c: cell.c, text: `${text}${text && !/\s$/.test(text) ? " " : ""}{${insert}}` });
  };
  // The cell's list for the field search: a repeating row also offers the item's fields.
  const listKey = repeating || undefined;
  return (
    <>
      <BarMenu label="Aa ▾" title="Text size, fill, borders and row height" disabled={!cell} open={menu === "look"} setOpen={(v) => setMenu(v ? "look" : "")}>
        <div className="cms-tbar-panel__label">Text size</div>
        <div className="cms-tbar-panel__row">
          {SIZES.map((s) => (
            <button key={s.label} type="button" className={!style.size_px && (style.size ?? "") === s.value ? "is-on" : ""} onClick={() => setStyle({ size: (s.value || undefined) as Size | undefined, size_px: undefined })}>
              {s.label}
            </button>
          ))}
        </div>
        <div className="cms-tbar-panel__label">Fill</div>
        <div className="cms-tbar-panel__row">
          {FILLS.map((f) => (
            <button
              key={f || "none"}
              type="button"
              className={`cms-tbar-swatch${(style.fill ?? "") === f ? " is-on" : ""}`}
              title={f ? f : "No fill"}
              aria-label={f ? `Fill ${f}` : "No fill"}
              style={f ? { background: f } : undefined}
              onClick={() => setStyle({ fill: f || undefined })}
            >
              {f ? "" : "∅"}
            </button>
          ))}
        </div>
        <div className="cms-tbar-panel__label">Borders</div>
        <select
          className="cms-tbar-select"
          value={!style.border ? "" : BORDER_PRESETS.find((b) => b.border && JSON.stringify(b.border) === JSON.stringify(style.border))?.value ?? "custom"}
          onChange={(e) => setStyle({ border: BORDER_PRESETS.find((b) => b.value === e.target.value)?.border })}
        >
          {BORDER_PRESETS.map((b) => (
            <option key={b.value} value={b.value}>
              {b.label}
            </option>
          ))}
          {style.border && !BORDER_PRESETS.some((b) => b.border && JSON.stringify(b.border) === JSON.stringify(style.border)) && <option value="custom">Custom (set in the panel)</option>}
        </select>
        <div className="cms-tbar-panel__label">Row height (mm, 0 = as tall as the text)</div>
        <div className="cms-tbar-panel__row">
          <button type="button" aria-label="Lower the row" onClick={() => cell && run({ kind: "height", r: cell.r, mm: Math.max(0, height - 1) })}>
            −
          </button>
          <input
            className="cms-tbar-num"
            type="number"
            min={0}
            max={200}
            value={height}
            aria-label="Row height in mm"
            onChange={(e) => cell && run({ kind: "height", r: cell.r, mm: Number(e.target.value) || 0 })}
            onKeyDown={(e) => e.stopPropagation()}
          />
          <button type="button" aria-label="Raise the row" onClick={() => cell && run({ kind: "height", r: cell.r, mm: (height || 5) + 1 })}>
            +
          </button>
        </div>
      </BarMenu>
      <button ref={fieldBtn} type="button" className="cms-tbar-btn" title="Insert a field into the cell" aria-label="Insert a field into the cell" disabled={!cell} onClick={() => setPicking(!picking)}>
        {"{ }"}
      </button>
      {picking && cell && (
        <FieldPopover listKey={listKey} anchor={fieldBtn.current} attach={canvas?.attachHandle} onPick={insertField} onExit={() => setPicking(false)} onDismiss={() => setPicking(false)} />
      )}
      <BarMenu label="↻ ▾" title="Repeat this row for each item of a list" disabled={!cell} open={menu === "repeat"} setOpen={(v) => setMenu(v ? "repeat" : "")}>
        <div className="cms-tbar-panel__label">Repeat row {cell ? cell.r + 1 : ""} for each</div>
        <select
          className="cms-tbar-select"
          value={repeating}
          onChange={(e) => {
            if (cell) run({ kind: "repeat", r: cell.r, list: e.target.value });
            setMenu("");
          }}
        >
          <option value="">Don't repeat</option>
          {lists.map((l) => (
            <option key={l.key} value={l.key}>
              {l.label}
            </option>
          ))}
        </select>
        <div className="cms-tbar-panel__hint">More (Only where, sort, group, several rows) in the panel under Content.</div>
      </BarMenu>
    </>
  );
}
