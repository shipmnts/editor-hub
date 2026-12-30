import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { PagesPicker } from "./pagesUi";
import { columnFocus } from "./cellFocus";
import { letterheadDefaults, PINNED_TYPES, type LetterheadLine, type RootProps } from "./config";
import { plainToRich, richToPlain } from "./rich";
import { shiftWidths } from "./grid";
import { letterAt } from "./pager";
import { AssetPicker, FormatEditor, NumberInput, PxRange, Row, RuleGroupEditor, RulesEditor, Seg, Select, TableGridEditor, TextInput, TextSizeRange, TextWithVariables, toPx, Toggle, useFields, VariableSelect } from "./fields";
import type { BlockStyle } from "./render";
import { annexureDefaults, CARRY_LABELS, TABLE_FORMATS, type TableProps } from "./table";
import {
  COLUMN_PRESETS,
  COLUMN_TYPES,
  columnPercents,
  equalWidths,
  insertColumn,
  keepColumns,
  MAX_COLUMNS,
  parseWidths,
  removeColumn,
  setColumnStyle,
  type ColumnsLayout,
  type ColumnStyle,
} from "./columns";
import { useUi } from "./ui";
import { VALUE_FORMATS, type Rules } from "./values";
import type { FieldProps, FieldValue } from "./blocks";

type Props = Record<string, any>;
type SetProps = (patch: Props) => void;

const ALIGN = [
  { value: "left", label: "Left" },
  { value: "center", label: "Center" },
  { value: "right", label: "Right" },
] as const;

function FieldValues({ p, set }: { p: FieldProps; set: SetProps }) {
  const { readOnly } = useFields();
  const { Button } = useUi();
  const values: FieldValue[] = p.values?.length ? p.values : [{ key: "" }];
  const update = (i: number, patch: Partial<FieldValue>) => set({ values: values.map((v, j) => (j === i ? { ...v, ...patch } : v)) });
  return (
    <div className="cms-values">
      {values.map((v, i) => (
        <div key={i} className="cms-values__item">
          <VariableSelect value={v.key} onChange={(key) => update(i, { key })} />
          {i > 0 && (
            <div className="cms-rule__line">
              <TextInput value={v.prefix ?? ""} placeholder="Before, e.g. “ / ”" onChange={(prefix) => update(i, { prefix })} />
              {!readOnly && (
                <Button kind="text" size="small" aria-label="Remove value" onClick={() => set({ values: values.filter((_, j) => j !== i) })}>
                  ×
                </Button>
              )}
            </div>
          )}
        </div>
      ))}
      {!readOnly && (
        <Button kind="link" size="small" onClick={() => set({ values: [...values, { key: "", prefix: " " }] })}>
          + Add another value
        </Button>
      )}
    </div>
  );
}

function LabelRules({ p, set }: { p: FieldProps; set: SetProps }) {
  const { readOnly } = useFields();
  const { Button } = useUi();
  const rules = p.label_rules || [];
  return (
    <div className="cms-values">
      {rules.map((r, i) => (
        <div key={i} className="cms-values__item">
          <RuleGroupEditor
            value={{ match: "all", rules: [r.when] }}
            max={1}
            onChange={(g) => set({ label_rules: rules.map((x, j) => (j === i ? { ...x, when: g.rules[0] ?? { key: "", op: "is" } } : x)) })}
          />
          <div className="cms-rule__line">
            <TextInput value={r.label} placeholder="Label to print" onChange={(label) => set({ label_rules: rules.map((x, j) => (j === i ? { ...x, label } : x)) })} />
            {!readOnly && (
              <Button kind="text" size="small" aria-label="Remove label rule" onClick={() => set({ label_rules: rules.filter((_, j) => j !== i) })}>
                ×
              </Button>
            )}
          </div>
        </div>
      ))}
      {!readOnly && (
        <Button kind="link" size="small" onClick={() => set({ label_rules: [...rules, { when: { key: "", op: "is", value: "" }, label: "" }] })}>
          + Label depends on data
        </Button>
      )}
    </div>
  );
}

function TableContent({ p, set }: { p: TableProps; set: SetProps }) {
  const { index } = useFields();
  const rows = p.grid?.rows?.length ?? 1;
  const rowOptions = Array.from({ length: rows }, (_, i) => ({ value: i, label: `Row ${i + 1}` }));
  const repeating = p.format !== "fixed";
  const listFields = (index[p.repeat_list]?.fields || []).filter((f) => f.type === "list");
  const fmt = TABLE_FORMATS.find((f) => f.value === p.format);
  return (
    <>
      <Row label="Format" hint={fmt?.hint}>
        <Select value={p.format} options={TABLE_FORMATS} onChange={(format) => set({ format, header_rows: format === "grouped" ? 2 : p.header_rows, repeat_from: format === "grouped" ? Math.max(2, p.repeat_from) : p.repeat_from, repeat_to: format === "grouped" ? Math.max(2, p.repeat_to) : p.repeat_to })} />
      </Row>
      {repeating && (
        <>
          <Row label="Repeat for each">
            <VariableSelect value={p.repeat_list} onChange={(repeat_list) => set({ repeat_list })} filter={(v) => v.type === "list"} placeholder="Pick a list" />
          </Row>
          {p.format !== "transposed" && (
            <Row label="Rows that repeat" hint="A group of rows repeats together for each item.">
              <div className="cms-rule__line">
                <Select value={p.repeat_from} options={rowOptions} onChange={(repeat_from) => set({ repeat_from, repeat_to: Math.max(repeat_from, p.repeat_to) })} />
                <span className="cms-row__hint">to</span>
                <Select value={p.repeat_to} options={rowOptions.filter((o) => o.value >= p.repeat_from)} onChange={(repeat_to) => set({ repeat_to })} />
              </div>
            </Row>
          )}
          {p.format === "subtable" && (
            <>
              <Row label="Sub-items from" hint="A list inside each item, e.g. the cargo lines of a container.">
                <Select value={p.sub_list} options={[{ value: "", label: "Pick a list" }, ...listFields.map((f) => ({ value: f.key, label: f.label }))]} onChange={(sub_list) => set({ sub_list })} />
              </Row>
              <Row label="Sub-item row">
                <Select value={p.sub_row} options={rowOptions.filter((o) => o.value >= p.repeat_from && o.value <= p.repeat_to)} onChange={(sub_row) => set({ sub_row })} />
              </Row>
              <Toggle checked={!!p.hide_empty_parents} onChange={(hide_empty_parents) => set({ hide_empty_parents })} label="Hide items that have no sub-items" />
              <Toggle
                checked={!!p.parent_beside}
                onChange={(parent_beside) => set({ parent_beside })}
                label="Put each item's cells beside its sub-items (spanning down)"
              />
              {p.parent_beside && !(p.repeat_from + 1 === p.sub_row && p.repeat_to === p.sub_row) && (
                <div className="cms-row__hint cms-hint--warn">Works when the item row is directly above the sub-item row and they are the only repeating rows, with no cells spanning columns.</div>
              )}
            </>
          )}
          <Row label="Only where" hint="Print only the items that match.">
            <RuleGroupEditor value={p.only_where} onChange={(only_where) => set({ only_where })} listKey={p.repeat_list} emptyText="Every item" />
          </Row>
          <Row label="Sort by">
            <div className="cms-rule__line">
              <VariableSelect value={p.sort_by} onChange={(sort_by) => set({ sort_by })} listKey={p.repeat_list} itemsOnly allowNone />
              <Select
                value={p.sort_dir}
                options={[
                  { value: "asc", label: "A → Z" },
                  { value: "desc", label: "Z → A" },
                ]}
                onChange={(sort_dir) => set({ sort_dir })}
              />
            </div>
          </Row>
          {p.format !== "transposed" && (
            <Row label="Group by" hint="Adds a group heading row whenever the value changes. Sort by the same field so each group comes together.">
              <VariableSelect value={p.group_by} onChange={(group_by) => set({ group_by })} listKey={p.repeat_list} itemsOnly allowNone />
            </Row>
          )}
          {p.group_by && p.format !== "transposed" && (
            <>
              <Row label="Group heading" hint="Empty prints the group's value. Fields of the group's first item can be used.">
                <TextWithVariables value={p.group_heading ?? ""} onChange={(group_heading) => set({ group_heading })} listKey={p.repeat_list} />
              </Row>
              <Row label="Subtotal row after each group" hint="A row outside the repeating rows; its totals, e.g. {=sum(field)}, add up only that group's items.">
                <Select
                  value={p.group_total_row ?? -1}
                  options={[
                    { value: -1, label: "None" },
                    ...rowOptions.filter((o) => o.value >= p.header_rows && (o.value < p.repeat_from || o.value > p.repeat_to)),
                  ]}
                  onChange={(group_total_row) => set({ group_total_row })}
                />
              </Row>
            </>
          )}
          {p.format !== "transposed" && (
            <>
              <Toggle checked={!!p.hide_empty_rows} onChange={(hide_empty_rows) => set({ hide_empty_rows })} label="Hide rows with nothing to print" />
              <Row label="If the list is empty, print">
                <TextInput value={p.if_none} placeholder="Nothing" onChange={(if_none) => set({ if_none })} />
              </Row>
            </>
          )}
        </>
      )}
      <Row label="Header rows">
        <Seg
          value={p.header_rows}
          onChange={(header_rows) => set({ header_rows })}
          options={[
            { value: 0, label: "None" },
            { value: 1, label: "1" },
            { value: 2, label: "2" },
          ]}
        />
      </Row>
      <Row label="Cells" hint="Type text, or { to add a field. Totals: {=sum(field)}; formulas: {=a * b}; words: {=words(field)}.">
        <TableGridEditor
          grid={p.grid}
          tableId={(p as TableProps & { id?: string }).id}
          onChange={(grid, rowIndexes, column) =>
            set({ grid, ...rowIndexes, ...(column && p.widths ? { widths: shiftWidths(p.widths, Math.max(1, p.grid.columns), column.at, column.delta) } : {}) })
          }
          headerRows={p.header_rows}
          repeatList={repeating ? p.repeat_list : ""}
          repeatFrom={p.repeat_from}
          repeatTo={p.repeat_to}
          subList={p.format === "subtable" ? p.sub_list : undefined}
          subRow={p.sub_row}
          groupTotalRow={p.group_total_row}
        />
      </Row>
      <Toggle checked={p.hide_empty_lines} onChange={(hide_empty_lines) => set({ hide_empty_lines })} label="Hide lines whose fields are empty (label : value cells)" />
      <Toggle checked={p.hide_empty_columns} onChange={(hide_empty_columns) => set({ hide_empty_columns })} label="Hide columns that are empty for every row" />
      <Toggle checked={!!p.close_up_empty} onChange={(close_up_empty) => set({ close_up_empty })} label="Close up empty cells (a cell with nothing to print gives its width to the cell before it)" />
    </>
  );
}

const LETTERHEAD_LINES: [LetterheadLine, string][] = [
  ["name", "Company name"],
  ["address", "Address"],
  ["tax", "Tax IDs"],
  ["phone", "Phone / email"],
];

function LetterheadContent({ p, set }: { p: Props; set: SetProps }) {
  const { parts, letterheads } = useFields();
  const show = { ...letterheadDefaults().show, ...p.show };
  const sources = [
    ...(letterheads.company ? [{ value: "company", label: "Company" }] : []),
    ...(letterheads.branch ? [{ value: "branch", label: "Branch" }] : []),
    ...(parts.headers.length ? [{ value: "library", label: "Saved letterhead" }] : []),
  ];
  const pickSource = (source: string) => {
    const preset = letterheads[source as "company" | "branch"];
    set(preset ? { source, ...preset, show: { ...show, ...preset.show } } : { source });
  };
  return (
    <>
      {sources.length > 1 && (
        <Row label="Source" hint={p.source === "library" ? "A letterhead saved in the library. A change to it applies to every template using it." : "Fills the lines below from the record's company or branch. You can still edit each line."}>
          <Seg value={p.source} options={sources} onChange={pickSource} />
        </Row>
      )}
      {p.source === "library" ? (
        <Row label="Letterhead">
          <Select value={p.part_id} options={[{ value: "", label: "Default letterhead" }, ...parts.headers.map((h) => ({ value: h.id, label: h.label }))]} onChange={(part_id) => set({ part_id })} />
        </Row>
      ) : (
        <>
          <Row label="Layout">
            <Seg
              value={p.layout}
              onChange={(layout) => set({ layout })}
              options={[
                { value: "left", label: "Logo left" },
                { value: "center", label: "Logo centre" },
                { value: "right", label: "Logo right" },
              ]}
            />
          </Row>
          <Row label="Logo">
            <Seg
              value={p.logo}
              onChange={(logo) => set({ logo })}
              options={[
                { value: "field", label: "From a field" },
                { value: "upload", label: "Upload" },
                { value: "url", label: "Image link" },
                { value: "none", label: "No logo" },
              ]}
            />
          </Row>
          {p.logo === "upload" && (
            <Row label="Logo">
              <AssetPicker value={p.logo_asset_id} onChange={(logo_asset_id) => set({ logo_asset_id })} />
            </Row>
          )}
          {p.logo === "field" && (
            <Row label="Logo field">
              <VariableSelect value={p.logo_key} onChange={(logo_key) => set({ logo_key })} filter={(v) => v.type === "image_url"} />
            </Row>
          )}
          {p.logo === "url" && (
            <Row label="Image link">
              <TextInput value={p.logo_url} placeholder="https://…/logo.png" onChange={(logo_url) => set({ logo_url })} />
            </Row>
          )}
          {p.logo !== "none" && (
            <Row label="Logo width (px)">
              <PxRange value={p.logo_mm} unit="mm" min={6} max={80} label="Logo width" onChange={(logo_mm) => set({ logo_mm })} />
            </Row>
          )}
          <div className="cms-row__label">Show</div>
          {LETTERHEAD_LINES.map(([k, label]) => (
            <div key={k} className="cms-lh-line">
              <Toggle checked={show[k]} onChange={(on) => set({ show: { ...show, [k]: on } })} label={label} />
              {show[k] && <TextWithVariables value={p[k] ?? ""} onChange={(text) => set({ [k]: text })} />}
            </div>
          ))}
          <div className="cms-row__hint">Type {"{"} to add a field. A line whose fields are all empty does not print.</div>
        </>
      )}
      <Row label="Show on">
        <Seg
          value={p.rules?.print_on === "first" ? "first" : "every"}
          onChange={(v) => set({ rules: { ...(p.rules || {}), print_on: v } })}
          options={[
            { value: "every", label: "Every page" },
            { value: "first", label: "First page only" },
          ]}
        />
      </Row>
      <PagesPicker rules={p.rules} set={(rules) => set({ rules })} />
      <Row label="Height (px)" hint="0 = as tall as its content.">
        <PxRange value={p.height_mm ?? 0} unit="mm" min={0} max={80} label="Height" onChange={(height_mm) => set({ height_mm })} />
      </Row>
      <Row label="Divider under it">
        <Seg value={p.divider ?? "thin"} onChange={(divider) => set({ divider })} options={DIVIDERS} />
      </Row>
      <p className="cms-tb-hint">Ops can switch to another saved letterhead when they print if the template has a Letter head print option.</p>
    </>
  );
}

const DIVIDERS = [
  { value: "none", label: "None" },
  { value: "thin", label: "Thin line" },
  { value: "thick", label: "Thick line" },
];

function BandContent({ p, set, kind }: { p: Props; set: SetProps; kind: "header" | "footer" }) {
  return (
    <>
      <p className="cms-tb-hint">
        Everything inside the {kind} prints at the {kind === "header" ? "top" : "bottom"} of every page. Drag components into it, or select it and click a component on the left. Select a component inside to edit it; its <b>Rules › Print on</b> can limit it to the first or last page.
      </p>
      <Row label="Show on">
        <Select
          value={p.rules?.print_on && p.rules.print_on !== "once" ? p.rules.print_on : "every"}
          onChange={(print_on) => set({ rules: { ...(p.rules || {}), print_on } })}
          options={[
            { value: "every", label: "Every page" },
            { value: "first", label: "First page only" },
            { value: "not_first", label: "Pages 2 onwards" },
            { value: "last", label: "Last page only" },
          ]}
        />
      </Row>
      <PagesPicker rules={p.rules} set={(rules) => set({ rules })} />
      <Row label={kind === "header" ? "Line under the header" : "Line above the footer"}>
        <Seg value={p.divider ?? "none"} onChange={(divider) => set({ divider })} options={DIVIDERS} />
      </Row>
    </>
  );
}

function BadgesContent({ p, set }: { p: Props; set: SetProps }) {
  const { readOnly } = useFields();
  const { Button } = useUi();
  const items: { label: string; when?: { key: string; op: string; value?: string } }[] = p.items || [];
  return (
    <>
      <Row label="Badges" hint="Each badge prints only when its condition is met.">
        <div className="cms-values">
          {items.map((b, i) => (
            <div key={i} className="cms-values__item">
              <div className="cms-rule__line">
                <TextInput value={b.label} placeholder="Badge text" onChange={(label) => set({ items: items.map((x, j) => (j === i ? { ...x, label } : x)) })} />
                {!readOnly && (
                  <Button kind="text" size="small" aria-label="Remove badge" onClick={() => set({ items: items.filter((_, j) => j !== i) })}>
                    ×
                  </Button>
                )}
              </div>
              <RuleGroupEditor
                // A condition whose field is not chosen yet stays in the editor (it prints as always shown).
                value={{ match: "all", rules: b.when ? [b.when as never] : [] }}
                emptyText="Always shown"
                max={1}
                onChange={(g) => set({ items: items.map((x, j) => (j === i ? { ...x, when: g.rules[0] } : x)) })}
              />
            </div>
          ))}
          {!readOnly && (
            <Button kind="link" size="small" onClick={() => set({ items: [...items, { label: "Badge" }] })}>
              + Add a badge
            </Button>
          )}
        </div>
      </Row>
      <Row label="Look">
        <Seg
          value={p.look}
          onChange={(look) => set({ look })}
          options={[
            { value: "pill", label: "Pill" },
            { value: "box", label: "Box" },
          ]}
        />
      </Row>
    </>
  );
}

// A row of columns: how many, how wide, the gap and the lines between them. Blocks are dropped into the columns.
function ColumnsContent({ p, set }: { p: Props & { layout: ColumnsLayout; widths: string }; set: SetProps }) {
  const [text, setText] = useState<string>(p.layout === "custom" ? p.widths : columnPercents(p).join(", "));
  // Widths changed somewhere else (dragged on the canvas, undo): show them, unless the text already means the same.
  useEffect(() => {
    if (p.layout === "custom" && (parseWidths(text) ?? []).join(",") !== (parseWidths(p.widths) ?? []).join(",")) setText((p.widths || "").replace(/\s*,\s*/g, ", "));
  }, [p.layout, p.widths]);
  const count = columnPercents(p).length;
  const setLayout = (layout: ColumnsLayout, widths = p.widths) => {
    const n = columnPercents({ layout, widths }).length;
    set({ layout, widths, ...keepColumns(p as Record<string, unknown>, n) });
  };
  return (
    <>
      <Row label="Columns" hint="Drop any block into a column, or select a column's block and click a block in the list to add it there.">
        <Select
          value={p.layout as ColumnsLayout}
          options={[...COLUMN_PRESETS.map((x) => ({ value: x.value, label: x.label })), { value: "custom" as ColumnsLayout, label: "Custom widths…" }]}
          onChange={(layout) => {
            if (layout === "custom") {
              const widths = columnPercents(p).join(",");
              setText(widths.replace(/,/g, ", "));
              setLayout("custom", widths);
            } else setLayout(layout);
          }}
        />
      </Row>
      {p.layout === "custom" && (
        <Row label="Widths" hint="One number per column (up to 6), e.g. 28, 28, 44. They are shares of the row's width.">
          <input
            className={`cms-input${parseWidths(text) ? "" : " is-invalid"}`}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              const w = parseWidths(e.target.value);
              if (w) setLayout("custom", w.join(","));
            }}
          />
        </Row>
      )}
      <div className="cms-row__hint">
        {count} column{count > 1 ? "s" : ""}: {columnPercents(p).map((w) => `${Math.round(w)}%`).join(" · ")}. Fewer columns move the blocks of the removed ones into the last column.
      </div>
      <Row label="Gap between columns (px)">
        <PxRange value={p.gap_mm ?? 3} unit="mm" min={0} max={20} label="Gap between columns" onChange={(gap_mm) => set({ gap_mm })} />
      </Row>
      <Row label="Vertical align">
        <Seg
          value={p.valign ?? "top"}
          onChange={(valign) => set({ valign })}
          options={[
            { value: "top", label: "Top" },
            { value: "middle", label: "Middle" },
            { value: "bottom", label: "Bottom" },
          ]}
        />
      </Row>
      <Row label="Lines">
        <Seg
          value={p.lines ?? "none"}
          onChange={(lines) => set({ lines })}
          options={[
            { value: "none", label: "None" },
            { value: "between", label: "Between" },
            { value: "all", label: "Box + between" },
          ]}
        />
      </Row>
      <Toggle checked={!!p.word_stack} onChange={(word_stack) => set({ word_stack: word_stack || undefined })} label="In Word, print the columns one under the other" />
      <div className="cms-row__hint">A row of columns stays on one page; put long lists in a Table outside the columns so they can run onto the next page.</div>
      <OneColumn p={p} set={set} count={count} />
    </>
  );
}

// One column of the row: picked here or by clicking it on the page. Insert, delete and its own look.
function OneColumn({ p, set, count }: { p: Props; set: SetProps; count: number }) {
  const focus = useSyncExternalStore(columnFocus.subscribe, columnFocus.get, columnFocus.get);
  const c = focus && focus.id === p.id && focus.c < count ? focus.c : 0;
  const pick = (next: number) => columnFocus.set({ id: p.id, c: next });
  const style: ColumnStyle = p.col_styles?.[c] ?? {};
  const look = (patch: Partial<ColumnStyle>) => set(setColumnStyle(p as never, c, patch));
  const change = (patch: Record<string, unknown> | null, next: number) => {
    if (!patch) return;
    set(patch);
    pick(next);
  };
  return (
    <>
      <div className="cms-panel-sub">Column {letterAt(c)}</div>
      {count > 1 && (
        <Row label="Column" hint="Or click a column on the page.">
          <Seg value={String(c)} onChange={(v) => pick(Number(v))} options={Array.from({ length: count }, (_, i) => ({ value: String(i), label: letterAt(i) }))} />
        </Row>
      )}
      <div className="cms-btnrow">
        <button type="button" className="cms-btn" disabled={count >= MAX_COLUMNS} onClick={() => change(insertColumn(p as never, c), c)}>
          Insert left
        </button>
        <button type="button" className="cms-btn" disabled={count >= MAX_COLUMNS} onClick={() => change(insertColumn(p as never, c + 1), c + 1)}>
          Insert right
        </button>
        <button type="button" className="cms-btn" disabled={count <= 1} onClick={() => change(removeColumn(p as never, c), Math.max(0, c - 1))}>
          Delete
        </button>
        <button type="button" className="cms-btn" disabled={count <= 1} onClick={() => set(equalWidths(p as never))}>
          Same widths
        </button>
      </div>
      <div className="cms-row__hint">Up to {MAX_COLUMNS} columns. A deleted column's blocks move to the column next to it.</div>
      <Row label="Fill">
        <span className="cms-inline">
          <input type="color" className="cms-color" value={style.fill ?? "#ffffff"} onChange={(e) => look({ fill: e.target.value === "#ffffff" ? undefined : e.target.value })} />
          {style.fill && (
            <button type="button" className="cms-linkbtn" onClick={() => look({ fill: undefined })}>
              No fill
            </button>
          )}
        </span>
      </Row>
      <Row label="Padding (px)" hint="0 = the row's gap.">
        <PxRange value={style.padding_mm ?? 0} unit="mm" min={0} max={20} label="Padding" onChange={(padding_mm) => look({ padding_mm: padding_mm || undefined })} />
      </Row>
      <Row label="Vertical align">
        <Seg
          value={style.valign ?? "row"}
          onChange={(v) => look({ valign: v === "row" ? undefined : (v as ColumnStyle["valign"]) })}
          options={[
            { value: "row", label: "As row" },
            { value: "top", label: "Top" },
            { value: "middle", label: "Middle" },
            { value: "bottom", label: "Bottom" },
          ]}
        />
      </Row>
      <Row label="Border">
        <Seg
          value={style.border ?? "none"}
          onChange={(v) => look({ border: v === "box" ? "box" : undefined })}
          options={[
            { value: "none", label: "As row" },
            { value: "box", label: "Box" },
          ]}
        />
      </Row>
    </>
  );
}

// Converting the currency is offered when a value of the Field is an amount.
function FieldFormat({ p, set }: { p: Props; set: SetProps }) {
  const { index } = useFields();
  const amounts = (p.values || []).some((v: FieldValue) => index[v.key]?.type === "amount") || String(p.format ?? "").startsWith("amount");
  return <FormatEditor format={p.format} options={p.format_options} amounts={amounts} onChange={(format, format_options) => set({ format, format_options })} />;
}

export const CONTENT: Record<string, (p: Props, set: SetProps) => ReactNode> = {
  MarginText: (p, set) => (
    <>
      <Row label="Text" hint="Type { to add a field. {page} and {pages} also work.">
        <TextWithVariables value={p.text} onChange={(text) => set({ text })} />
      </Row>
      <Row label="Side">
        <Seg value={p.side} onChange={(side) => set({ side })} options={[{ value: "left", label: "Left" }, { value: "right", label: "Right" }]} />
      </Row>
      <Row label="Reads">
        <Seg value={p.direction} onChange={(direction) => set({ direction })} options={[{ value: "up", label: "Upwards" }, { value: "down", label: "Downwards" }]} />
      </Row>
      <Row label="Along the edge">
        <Seg
          value={p.position}
          onChange={(position) => set({ position })}
          options={[
            { value: "top", label: "Top" },
            { value: "middle", label: "Middle" },
            { value: "bottom", label: "Bottom" },
          ]}
        />
      </Row>
      <Row label="From the side edge (px)" hint="To the middle of the text. Keep it inside the page margin so it never covers the content.">
        <PxRange value={p.offset_mm} unit="mm" min={2} max={40} label="From the side edge" onChange={(offset_mm) => set({ offset_mm })} />
      </Row>
      <Row label="From the top and bottom edges (px)">
        <PxRange value={p.inset_mm} unit="mm" min={0} max={100} label="From the top and bottom edges" onChange={(inset_mm) => set({ inset_mm })} />
      </Row>
      <Row label="Size (px)">
        <PxRange value={p.size_pt} unit="pt" min={5} max={24} label="Size" onChange={(size_pt) => set({ size_pt })} />
      </Row>
      <Toggle checked={!!p.bold} onChange={(bold) => set({ bold })} label="Bold" />
      <Row label="Colour">
        <input type="color" className="cms-color" value={p.color || "#555555"} onChange={(e) => set({ color: e.target.value })} />
      </Row>
      <div className="cms-row__hint">Prints on every page by default (Rules › Print on).</div>
    </>
  ),
  ...Object.fromEntries(Object.keys(COLUMN_TYPES).map((type) => [type, (p: Props, set: SetProps) => <ColumnsContent p={p as Props & { layout: ColumnsLayout; widths: string }} set={set} />])),
  Header: (p, set) => <BandContent p={p} set={set} kind="header" />,
  Footer: (p, set) => <BandContent p={p} set={set} kind="footer" />,
  Letterhead: (p, set) => <LetterheadContent p={p} set={set} />,
  Badges: (p, set) => <BadgesContent p={p} set={set} />,
  Table: (p, set) => <TableContent p={p as TableProps} set={set} />,
  Text: (p, set) => (
    <>
      <Row
        label="Text"
        hint={p.rich ? "Select words, then B / I / U. Lists and alignment apply to whole lines. Type { to add a field, or {=…} for a formula." : "Type { to add a field, or {=…} for a formula."}
      >
        <TextWithVariables multiline rows={6} rich={!!p.rich} value={p.text} onChange={(text) => set({ text })} />
      </Row>
      <Toggle checked={!!p.rich} onChange={(rich) => set({ rich, text: rich ? plainToRich(p.text) : richToPlain(p.text) })} label="Formatting (bold, lists, alignment)" />
      <Toggle checked={p.hide_empty_lines} onChange={(hide_empty_lines) => set({ hide_empty_lines })} label="Hide lines whose fields are empty" />
    </>
  ),
  Field: (p, set) => (
    <>
      <Row label="Box no. · label">
        <div className="cms-rule__line">
          <span className="cms-input--xs">
            <TextInput value={p.box_no} placeholder="No." onChange={(box_no) => set({ box_no })} />
          </span>
          <TextInput value={p.label} onChange={(label) => set({ label })} />
        </div>
      </Row>
      <Row label="Label position">
        <Seg
          value={p.label_position}
          onChange={(label_position) => set({ label_position })}
          options={[
            { value: "top", label: "Top" },
            { value: "left", label: "Left" },
            { value: "none", label: "None" },
          ]}
        />
      </Row>
      <Row label="Value">
        <FieldValues p={p as FieldProps} set={set} />
      </Row>
      {(p.values || []).length > 1 && (
        <Row label="Join values with">
          <Select
            value={p.join}
            options={[
              { value: "comma", label: "Comma" },
              { value: "space", label: "Space" },
              { value: "slash", label: "Slash" },
              { value: "newline", label: "New line" },
            ]}
            onChange={(join) => set({ join })}
          />
        </Row>
      )}
      <FieldFormat p={p} set={set} />
      <Row label="If empty">
        <Seg
          value={p.if_empty}
          onChange={(if_empty) => set({ if_empty })}
          options={[
            { value: "hide", label: "Hide" },
            { value: "hide_value", label: "Label only" },
            { value: "dash", label: "Show –" },
          ]}
        />
      </Row>
      <Row label="Label depends on data" hint="E.g. “MAWB #” when freight type is air.">
        <LabelRules p={p as FieldProps} set={set} />
      </Row>
    </>
  ),
  Image: (p, set) => (
    <>
      <Row label="Image from">
        <Seg
          value={p.source}
          onChange={(source) => set({ source })}
          options={[
            { value: "upload", label: "Upload" },
            { value: "url", label: "Link" },
            { value: "field", label: "A field" },
          ]}
        />
      </Row>
      {p.source === "upload" ? (
        <Row label="Image">
          <AssetPicker value={p.asset_id} onChange={(asset_id) => set({ asset_id })} />
        </Row>
      ) : p.source === "field" ? (
        <Row label="Image field">
          <VariableSelect value={p.image_key} onChange={(image_key) => set({ image_key })} filter={(v) => v.type === "image_url"} />
        </Row>
      ) : (
        <Row label="Image link">
          <TextInput value={p.url} onChange={(url) => set({ url })} placeholder="https://… or data:image/…" />
        </Row>
      )}
      <Row label="Width (px)">
        <PxRange value={p.width_mm} unit="mm" min={5} max={190} label="Width" onChange={(width_mm) => set({ width_mm })} />
      </Row>
      <Row label="Height (px)" hint="0 = keep the image's own proportions.">
        <PxRange value={p.height_mm ?? 0} unit="mm" min={0} max={250} label="Height" onChange={(height_mm) => set({ height_mm: height_mm || undefined })} />
      </Row>
      {(p.height_mm ?? 0) > 0 && (
        <Row label="Fit in the box">
          <Seg
            value={p.fit ?? "contain"}
            onChange={(fit) => set({ fit })}
            options={[
              { value: "contain", label: "Whole image" },
              { value: "cover", label: "Fill (crop)" },
              { value: "fill", label: "Stretch" },
            ]}
          />
        </Row>
      )}
      <Toggle checked={!!p.border} onChange={(border) => set({ border })} label="Border around the image" />
      <Row label="If there is no image">
        <Seg
          value={p.if_missing ?? "nothing"}
          onChange={(if_missing) => set({ if_missing })}
          options={[
            { value: "nothing", label: "Print nothing" },
            { value: "text", label: "Print a text" },
          ]}
        />
      </Row>
      {p.if_missing === "text" && (
        <Row label="Text">
          <TextWithVariables value={p.missing_text ?? ""} onChange={(missing_text) => set({ missing_text })} />
        </Row>
      )}
    </>
  ),
  Signature: (p, set) => (
    <>
      <Row label="Print above">
        <TextWithVariables value={p.above} onChange={(above) => set({ above })} />
      </Row>
      <Row label="Space for signing (px)">
        <PxRange value={p.space_mm} unit="mm" min={0} max={50} label="Space for signing" onChange={(space_mm) => set({ space_mm })} />
      </Row>
      <Row label="Signature image">
        <VariableSelect value={p.image_key} onChange={(image_key) => set({ image_key })} filter={(v) => v.type === "image_url"} allowNone />
      </Row>
      <Row label="Caption">
        <TextInput value={p.label} onChange={(label) => set({ label })} />
      </Row>
      <Row label="Print below">
        <TextWithVariables value={p.below} onChange={(below) => set({ below })} />
      </Row>
    </>
  ),
  Stamp: (p, set) => (
    <>
      <Row label="Stamp">
        <Seg
          value={p.source}
          onChange={(source) => set({ source })}
          options={[
            { value: "text", label: "Text seal" },
            { value: "upload", label: "Uploaded image" },
            ...(p.source === "image" ? [{ value: "image", label: "Image link" }] : []),
          ]}
        />
      </Row>
      {p.source === "upload" ? (
        <Row label="Image">
          <AssetPicker value={p.asset_id} onChange={(asset_id) => set({ asset_id })} />
        </Row>
      ) : p.source === "image" ? (
        <Row label="Image link">
          <TextInput value={p.url} onChange={(url) => set({ url })} />
        </Row>
      ) : (
        <Row label="Text">
          <TextWithVariables value={p.text} onChange={(text) => set({ text })} />
        </Row>
      )}
      <Row label="Size (px)">
        <PxRange value={p.size_mm} unit="mm" min={10} max={80} label="Size" onChange={(size_mm) => set({ size_mm })} />
      </Row>
      <Row label="From the right (px)">
        <PxRange value={p.right_mm} unit="mm" min={0} max={200} label="From the right" onChange={(right_mm) => set({ right_mm })} />
      </Row>
      <Row label="From the bottom (px)">
        <PxRange value={p.bottom_mm} unit="mm" min={0} max={290} label="From the bottom" onChange={(bottom_mm) => set({ bottom_mm })} />
      </Row>
      <Row label="Tilt (degrees)">
        <NumberInput value={p.rotate} min={-45} max={45} onChange={(rotate) => set({ rotate })} />
      </Row>
      <Row label="Opacity (%)" hint="Lower lets the text under the stamp show through.">
        <NumberInput value={p.opacity_pct ?? 100} min={5} max={100} step={5} onChange={(opacity_pct) => set({ opacity_pct })} />
      </Row>
      <Row label="Colour">
        <input type="color" className="cms-color" value={p.color} onChange={(e) => set({ color: e.target.value })} />
      </Row>
    </>
  ),
  Watermark: (p, set) => (
    <>
      <Row label="Text">
        <TextWithVariables value={p.text} onChange={(text) => set({ text })} />
      </Row>
      <Row label="Strength (%)">
        <NumberInput value={p.opacity} min={3} max={40} onChange={(opacity) => set({ opacity })} />
      </Row>
      <Row label="Size (px)">
        <PxRange value={p.size_pt} unit="pt" min={24} max={200} label="Size" onChange={(size_pt) => set({ size_pt })} />
      </Row>
      <Row label="Tilt (degrees)">
        <NumberInput value={p.rotate} min={-90} max={90} onChange={(rotate) => set({ rotate })} />
      </Row>
    </>
  ),
  Terms: (p, set) => (
    <>
      <Row label="Heading">
        <TextInput value={p.heading} onChange={(heading) => set({ heading })} />
      </Row>
      <Row label="Text from">
        <Seg
          value={p.source}
          onChange={(source) => set({ source })}
          options={[
            { value: "text", label: "Typed here" },
            { value: "field", label: "A field" },
          ]}
        />
      </Row>
      {p.source !== "field" ? (
        <Row label="Terms" hint="One term per line. Type { to add a field.">
          <TextWithVariables multiline rows={6} value={p.text ?? ""} onChange={(text) => set({ text, source: "text" })} />
        </Row>
      ) : (
        <Row label="Field" hint="Each line of the field becomes one term.">
          <VariableSelect value={p.text_key} onChange={(text_key) => set({ text_key })} />
        </Row>
      )}
      <Toggle checked={p.numbered} onChange={(numbered) => set({ numbered })} label="Number the terms" />
      <Row label="Columns">
        <Seg
          value={p.columns ?? 1}
          onChange={(columns) => set({ columns })}
          options={[
            { value: 1, label: "One" },
            { value: 2, label: "Two" },
          ]}
        />
      </Row>
    </>
  ),
  Checkbox: (p, set) => (
    <>
      <Row label="Label">
        <TextWithVariables value={p.label} onChange={(label) => set({ label })} />
      </Row>
      <Row label="Ticked when">
        <RuleGroupEditor value={p.ticked_when} onChange={(ticked_when) => set({ ticked_when })} emptyText="Never ticked (an empty box to tick by hand)" />
      </Row>
      <Row label="Layout">
        <Seg
          value={p.layout}
          onChange={(layout) => set({ layout })}
          options={[
            { value: "box_first", label: "☐ Label" },
            { value: "label_first", label: "Label ☐" },
          ]}
        />
      </Row>
    </>
  ),
  Qr: (p, set) => (
    <>
      <Row label="Kind">
        <Seg
          value={p.kind}
          onChange={(kind) => set({ kind })}
          options={[
            { value: "qr", label: "QR code" },
            { value: "barcode", label: "Barcode (Code 128)" },
          ]}
        />
      </Row>
      <Row label="Content" hint="A link or number; type { to add a field, e.g. a tracking link with the job no.">
        <TextWithVariables value={p.content} onChange={(content) => set({ content })} />
      </Row>
      <Row label="Size (px)">
        <PxRange value={p.size_mm} unit="mm" min={10} max={80} label="Size" onChange={(size_mm) => set({ size_mm })} />
      </Row>
      <Row label="Caption">
        <TextWithVariables value={p.caption} onChange={(caption) => set({ caption })} />
      </Row>
    </>
  ),
  Route: (p, set) => (
    <>
      <Row label="Stops from">
        <VariableSelect value={p.stops_list} onChange={(stops_list) => set({ stops_list })} filter={(v) => v.type === "list"} placeholder="Pick a list" />
      </Row>
      <Row label="Each stop shows">
        <TextWithVariables value={p.stop_text} onChange={(stop_text) => set({ stop_text })} listKey={p.stops_list} />
      </Row>
      <Row label="Dates under each stop">
        <TextWithVariables value={p.date_text} onChange={(date_text) => set({ date_text })} listKey={p.stops_list} />
      </Row>
      <Row label="Wrap after (stops)">
        <NumberInput value={p.wrap_after} min={2} max={10} onChange={(wrap_after) => set({ wrap_after })} />
      </Row>
    </>
  ),
  PageNo: (p, set) => (
    <>
      <Row label="Text" hint="{page}, {pages} and {today} are filled in when printing.">
        <TextWithVariables value={p.text} onChange={(text) => set({ text })} />
      </Row>
      <Row label="Date format">
        <Select value={p.date_format} options={VALUE_FORMATS.filter((f) => f.value.startsWith("date"))} onChange={(date_format) => set({ date_format })} />
      </Row>
      <Row label="Start numbering at" hint="The number the first page shows.">
        <NumberInput value={p.start_at ?? 1} min={1} max={999} onChange={(start_at) => set({ start_at })} />
      </Row>
    </>
  ),
  Divider: (p, set) => (
    <>
      <Row label="Line style">
        <Seg
          value={p.line}
          onChange={(line) => set({ line })}
          options={[
            { value: "solid", label: "Solid" },
            { value: "dashed", label: "Dashed" },
            { value: "dotted", label: "Dotted" },
            { value: "double", label: "Double" },
          ]}
        />
      </Row>
      <Row label="Thickness (px)">
        <PxRange value={p.thickness_pt} unit="pt" min={0.25} max={4} label="Thickness" onChange={(thickness_pt) => set({ thickness_pt })} />
      </Row>
      <Row label="Length (% of the width)" hint="Position it with Style › Align. Colour and the space below are in Style too.">
        <NumberInput value={p.length_pct ?? 100} min={5} max={100} step={5} onChange={(length_pct) => set({ length_pct })} />
      </Row>
      <Row label="Space above (px)">
        <PxRange value={p.space_above_mm ?? 0} unit="mm" min={0} max={30} label="Space above" onChange={(space_above_mm) => set({ space_above_mm })} />
      </Row>
    </>
  ),
  Spacer: (p, set) => (
    <>
      <Row label="Height (px)" hint="Empty space between two blocks.">
        <PxRange value={p.height_mm} unit="mm" min={1} max={100} label="Height" onChange={(height_mm) => set({ height_mm })} />
      </Row>
      <Toggle
        checked={!!p.collapse_if_next_hidden}
        onChange={(collapse_if_next_hidden) => set({ collapse_if_next_hidden })}
        label="Leave out the space when the block after it is hidden"
      />
    </>
  ),
  PageBreak: () => <p className="cms-tb-hint">Everything after this block starts on a new page. Blocks set to print on every page still repeat at the top.</p>,
};

export function StyleTab({ style = {}, set, table }: { style?: BlockStyle; set: (s: BlockStyle) => void; table?: { p: TableProps; set: SetProps } }) {
  const up = (patch: Partial<BlockStyle>) => set({ ...style, ...patch });
  return (
    <>
      <Row label="Text size" hint="Slide or type a size in px, or pick a preset (relative to the base text size).">
        <TextSizeRange size={style.size} sizePx={style.size_px} onChange={(patch) => up(patch)} />
      </Row>
      <Row label="Align">
        <Seg value={style.align ?? "left"} onChange={(align) => up({ align })} options={[...ALIGN]} />
      </Row>
      <Toggle checked={!!style.bold} onChange={(bold) => up({ bold })} label="Bold" />
      <Row label="Border">
        <Seg
          value={style.border ?? "none"}
          onChange={(border) => up({ border })}
          options={[
            { value: "none", label: "None" },
            { value: "box", label: "Box" },
            { value: "top", label: "Top" },
            { value: "bottom", label: "Bottom" },
          ]}
        />
      </Row>
      <Row label="Padding (px)">
        <PxRange value={style.padding_mm ?? 0} unit="mm" min={0} max={10} label="Padding" onChange={(padding_mm) => up({ padding_mm })} />
      </Row>
      <Row label="Space after (px)">
        <PxRange value={style.space_after_mm ?? 2} unit="mm" min={0} max={20} label="Space after" onChange={(space_after_mm) => up({ space_after_mm })} />
      </Row>
      <Row label="Text colour · fill">
        <div className="cms-rule__line">
          <input type="color" className="cms-color" value={style.color ?? "#111111"} onChange={(e) => up({ color: e.target.value })} />
          <input type="color" className="cms-color" value={style.fill ?? "#ffffff"} onChange={(e) => up({ fill: e.target.value === "#ffffff" ? undefined : e.target.value })} />
        </div>
      </Row>
      <Toggle checked={!!style.keep_together} onChange={(keep_together) => up({ keep_together })} label="Keep on one page (never split)" />
      {table && (
        <>
          <div className="cms-panel-sub">Table look</div>
          <Row label="Borders">
            <Select
              value={table.p.borders}
              options={[
                { value: "all", label: "All lines" },
                { value: "outer", label: "Outer box only" },
                { value: "rows", label: "Row lines" },
                { value: "none", label: "None (pre-printed stock)" },
              ]}
              onChange={(borders) => table.set({ borders })}
            />
          </Row>
          <Row label="Table width">
            <Seg
              value={table.p.width ?? "full"}
              onChange={(width) => table.set({ width, width_value: width === "percent" ? table.p.width_value || 50 : width === "mm" ? table.p.width_value || 120 : 0 })}
              options={[
                { value: "full", label: "Full" },
                { value: "percent", label: "%" },
                { value: "mm", label: "px" },
                { value: "auto", label: "Fit content" },
              ]}
            />
          </Row>
          {(table.p.width === "percent" || table.p.width === "mm") && (
            <Row label={table.p.width === "percent" ? "Width (% of the space between the margins)" : "Width (px)"}>
              {table.p.width === "percent" ? (
                <NumberInput value={table.p.width_value ?? 0} min={1} max={100} step={1} onChange={(width_value) => table.set({ width_value })} />
              ) : (
                <PxRange value={table.p.width_value ?? 0} unit="mm" min={1} max={400} label="Table width" onChange={(width_value) => table.set({ width_value })} />
              )}
            </Row>
          )}
          {table.p.width === "mm" && mmColumns(table.p) > (table.p.width_value ?? 0) && (
            <div className="cms-row__hint cms-hint--warn">The column widths add up to {toPx(mmColumns(table.p), "mm")} px, wider than the table, so the table grows to fit them.</div>
          )}
          {table.p.width && table.p.width !== "full" && (
            <Row label="Position on the page">
              <Seg
                value={table.p.align ?? "left"}
                onChange={(align) => table.set({ align })}
                options={[
                  { value: "left", label: "Left" },
                  { value: "center", label: "Centre" },
                  { value: "right", label: "Right" },
                ]}
              />
            </Row>
          )}
          <Toggle checked={!!table.p.fit_columns} onChange={(fit_columns) => table.set({ fit_columns: fit_columns || undefined })} label="Size the columns to their content" />
          {!table.p.fit_columns && (
            <Row label="Column widths" hint="Relative widths, e.g. 40,30,30, as shares of the table width. To fix a column in mm, select a cell in it under Content › Cells. You can also drag the column borders on the page.">
              <TextInput value={table.p.widths} onChange={(widths) => table.set({ widths })} />
            </Row>
          )}
          <Row label="Header fill">
            <input type="color" className="cms-color" value={table.p.header_fill || "#f2f3f5"} onChange={(e) => table.set({ header_fill: e.target.value })} />
          </Row>
          <Toggle checked={table.p.zebra} onChange={(zebra) => table.set({ zebra })} label="Shade alternate items" />
          <div className="cms-panel-sub">When the table runs onto the next page</div>
          <Toggle checked={table.p.repeat_header} onChange={(repeat_header) => table.set({ repeat_header })} label="Repeat the header rows on each page" />
          <Row label="Most rows on the first page" hint="0 = as many as fit. The rest continue on the next page.">
            <NumberInput value={table.p.max_first_page ?? 0} min={0} max={500} onChange={(max_first_page) => table.set({ max_first_page })} />
          </Row>
          <Row label="Keep at least this many rows together" hint="At a page break, never leave fewer rows at the bottom of a page or carry fewer onto the next. 1 = no limit.">
            <NumberInput value={table.p.keep_rows ?? 1} min={1} max={20} onChange={(keep_rows) => table.set({ keep_rows: keep_rows > 1 ? keep_rows : undefined })} />
          </Row>
          {table.p.repeat_list && table.p.format !== "fixed" && table.p.format !== "transposed" && (
            <Row label="Carry a running total" hint="Prints Carried forward / Brought forward with the total so far when the table breaks.">
              <VariableSelect
                value={table.p.carry_field ?? ""}
                onChange={(carry_field) => table.set({ carry_field })}
                listKey={table.p.repeat_list}
                itemsOnly
                allowNone
                filter={(v) => ["number", "amount"].includes(v.type)}
              />
            </Row>
          )}
          {table.p.carry_field && (
            <>
              <Row label="Running total label at the end of the page">
                <TextInput value={table.p.carry_end_label ?? CARRY_LABELS.end} onChange={(carry_end_label) => table.set({ carry_end_label })} />
              </Row>
              <Row label="Running total label at the top of the next page">
                <TextInput value={table.p.carry_top_label ?? CARRY_LABELS.top} onChange={(carry_top_label) => table.set({ carry_top_label })} />
              </Row>
            </>
          )}
          <Row label="Text at the end of the page">
            <TextInput value={table.p.end_text} onChange={(end_text) => table.set({ end_text })} />
          </Row>
          <Row label="Text at the top of the next page">
            <TextInput value={table.p.top_text} onChange={(top_text) => table.set({ top_text })} />
          </Row>
          {table.p.repeat_list && table.p.format !== "fixed" && (
            <>
              <div className="cms-panel-sub">When the list is very long</div>
              <Row label="Move the table to an annexure">
                <Select
                  value={table.p.annexure?.when ?? "off"}
                  options={[
                    { value: "off", label: "Never" },
                    { value: "more_than", label: "When there are more than N items" },
                    { value: "overflows", label: "When it doesn't fit on the page" },
                  ]}
                  onChange={(when) => table.set({ annexure: { ...annexureDefaults(), ...table.p.annexure, when } })}
                />
              </Row>
              {table.p.annexure && table.p.annexure.when !== "off" && (
                <>
                  {table.p.annexure.when === "more_than" && (
                    <Row label="More items than" hint="Up to this many items print here as usual.">
                      <NumberInput value={table.p.annexure.max_items} min={0} max={500} onChange={(max_items) => table.set({ annexure: { ...table.p.annexure!, max_items } })} />
                    </Row>
                  )}
                  <Toggle
                    checked={!!table.p.annexure.keep_first}
                    onChange={(keep_first) => table.set({ annexure: { ...table.p.annexure!, keep_first } })}
                    label={table.p.annexure.when === "overflows" ? "Print the items that fit here, the rest in the annexure" : "Print the first items here, the rest in the annexure"}
                  />
                  <Row label="Text printed in its place" hint="{annexure} becomes A, B, C… in the order the annexures print.">
                    <TextWithVariables value={table.p.annexure.note} onChange={(note) => table.set({ annexure: { ...table.p.annexure!, note } })} />
                  </Row>
                  <Row label="Annexure heading" hint="Annexures print after the last block of the document, each from a new page, with the same header and footer.">
                    <TextWithVariables value={table.p.annexure.heading} onChange={(heading) => table.set({ annexure: { ...table.p.annexure!, heading } })} />
                  </Row>
                </>
              )}
            </>
          )}
          {table.p.format !== "transposed" && (
            <>
              <div className="cms-panel-sub">When the table is too wide</div>
              <Row label="If the columns are wider than the page" hint="For columns set in mm (Content › Cells › Column). Columns without mm count as 15 mm.">
                <Select
                  value={table.p.wide?.when_too_wide ?? "off"}
                  options={[
                    { value: "off", label: "Let it run over" },
                    { value: "shrink", label: "Shrink the text to fit" },
                    { value: "split", label: "Split the columns into parts" },
                  ]}
                  onChange={(when_too_wide) => table.set({ wide: { min_text_pt: 6.5, repeat_columns: 1, ...table.p.wide, when_too_wide } })}
                />
              </Row>
              <Row label="Show at most this many columns" hint="0 = all. When splitting, the most per part (repeated columns included); otherwise the columns after these are not printed.">
                <NumberInput
                  value={table.p.wide?.max_columns ?? 0}
                  min={0}
                  max={60}
                  onChange={(max_columns) => table.set({ wide: { min_text_pt: 6.5, repeat_columns: 1, when_too_wide: "off", ...table.p.wide, max_columns: max_columns > 0 ? max_columns : undefined } })}
                />
              </Row>
              {table.p.wide?.when_too_wide === "shrink" && (
                <Row label="Smallest text (px)">
                  <PxRange value={table.p.wide.min_text_pt} unit="pt" min={4} max={12} label="Smallest text" onChange={(min_text_pt) => table.set({ wide: { ...table.p.wide!, min_text_pt } })} />
                </Row>
              )}
              {table.p.wide?.when_too_wide === "split" && (
                <>
                  <Row label="Repeat the first columns on each part" hint="E.g. 1 repeats the description column.">
                    <NumberInput value={table.p.wide.repeat_columns ?? 1} min={0} max={5} onChange={(repeat_columns) => table.set({ wide: { ...table.p.wide!, repeat_columns } })} />
                  </Row>
                  <Row label="Part label" hint="{part} and {parts} are filled in. Each part after the first starts on a new page.">
                    <TextInput value={table.p.wide.part_label ?? "Part {part} of {parts}"} onChange={(part_label) => table.set({ wide: { ...table.p.wide!, part_label } })} />
                  </Row>
                </>
              )}
            </>
          )}
        </>
      )}
    </>
  );
}

export function RulesTab({ rules, set, type }: { rules?: Rules; set: (r: Rules) => void; type: string }) {
  return <RulesEditor value={rules} onChange={set} pinned={PINNED_TYPES.includes(type)} />;
}

export function RootPanel({
  root,
  set,
  guides,
  onGuides,
}: {
  root: RootProps;
  set: (patch: Partial<RootProps>) => void;
  guides: boolean;
  onGuides: (on: boolean) => void;
}) {
  const [tab, setTab] = useState<"page" | "breaks">("page");
  return (
    <>
      <PanelTabs tabs={[{ id: "page", label: "Page & theme" }, { id: "breaks", label: "Page breaks" }]} value={tab} onChange={(t) => setTab(t as "page" | "breaks")} />
      <div className="cms-panel-body">
        {tab === "page" ? (
          <>
            <Row label="Paper">
              <Seg
                value={root.paper}
                onChange={(paper) => set({ paper })}
                options={[
                  { value: "A4", label: "A4" },
                  { value: "A3", label: "A3" },
                  { value: "Letter", label: "Letter" },
                  { value: "Legal", label: "Legal" },
                ]}
              />
            </Row>
            <Row label="Orientation">
              <Seg
                value={root.orientation}
                onChange={(orientation) => set({ orientation })}
                options={[
                  { value: "portrait", label: "Portrait" },
                  { value: "landscape", label: "Landscape" },
                ]}
              />
            </Row>
            <Row label="Margins (px)">
              <PxRange value={root.margin_mm} unit="mm" min={0} max={40} label="Margins" onChange={(margin_mm) => set({ margin_mm })} />
            </Row>
            <Row label="Base text size (px)">
              <PxRange value={root.base_pt} unit="pt" min={6} max={14} label="Base text size" onChange={(base_pt) => set({ base_pt })} />
            </Row>
            <Row label="Font">
              <Select
                value={root.font || "Arial"}
                options={["Arial", "Helvetica", "Times New Roman", "Georgia", "Courier New"].map((f) => ({ value: f, label: f }))}
                onChange={(font) => set({ font })}
              />
            </Row>
            <Row label="Accent colour" hint="Headings, table header text and dividers.">
              <input type="color" className="cms-color" value={root.accent || "#1f3a5f"} onChange={(e) => set({ accent: e.target.value })} />
            </Row>
            <Row label="Box borders">
              <Seg
                value={root.box_border ?? "normal"}
                onChange={(box_border) => set({ box_border })}
                options={[
                  { value: "thin", label: "Thin" },
                  { value: "normal", label: "Normal" },
                  { value: "thick", label: "Thick" },
                  { value: "none", label: "None" },
                ]}
              />
            </Row>
            <Row label="Formula numbers" hint="Commas in a formula's result that has no format of its own.">
              <Seg
                value={root.number_grouping ?? "indian"}
                onChange={(number_grouping) => set({ number_grouping })}
                options={[
                  { value: "indian", label: "12,34,567" },
                  { value: "international", label: "1,234,567" },
                ]}
              />
            </Row>
            <Row label="Guides" hint="Margins and page edges on the canvas while you edit. They never print.">
              <label className="cms-toggle">
                <input type="checkbox" checked={guides} onChange={(e) => onGuides(e.target.checked)} />
                <span>Show guides</span>
              </label>
            </Row>
            <p className="cms-tb-hint">
              Letterhead, header and footer: add <b>Header</b> or <b>Footer</b> from Components › Layout, then put a Letterhead, Page no. or any field in it. They print on every page.
            </p>
          </>
        ) : (
          <>
            <Row label="Start a block on a new page when less than this is left (px)" hint="0 = fill each page.">
              <PxRange value={root.min_left_mm} unit="mm" min={0} max={150} label="Space left before a new page" onChange={(min_left_mm) => set({ min_left_mm })} />
            </Row>
            <p className="cms-tb-hint">
              Per block: <b>Rules › Print on</b> repeats a block at the top of every page, from page 2, or keeps it for the last page. Per table: <b>Style › When the table runs onto the next page</b>. Use a <b>Page break</b> block to force a new page. Page numbers: put a <b>Page no.</b> in the Footer. Open <b>Preview</b> to see the result.
            </p>
          </>
        )}
      </div>
    </>
  );
}

export function PanelTabs({ tabs, value, onChange }: { tabs: { id: string; label: string }[]; value: string; onChange: (id: string) => void }) {
  return (
    <div className="cms-tb-tabs cms-panel-tabs" role="tablist">
      {tabs.map((t) => (
        <button key={t.id} type="button" role="tab" aria-selected={t.id === value} className={t.id === value ? "is-on" : ""} onClick={() => onChange(t.id)}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

const mmColumns = (p: TableProps) => (p.grid.cols || []).reduce((sum, c) => sum + (c?.width_mm ?? 0), 0);
