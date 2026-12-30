import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { PUCK_VERSION } from "../../src/template-builder/version.ts";
import { bundle, server } from "./serverEntry.mts";

const design = {
  engine: "puck",
  engine_version: "0.23.0",
  content: {
    root: { props: { paper: "A4", orientation: "landscape", margin_mm: 10 } },
    content: [
      { type: "Header", props: { id: "h", items: [{ type: "Text", props: { id: "ht", text: "ACME ORDERS", rules: { print_on: "every" } } }], divider: "none", style: {}, rules: { print_on: "every" } } },
      { type: "Text", props: { id: "t1", text: "Order {order.number}", rich: true, hide_empty_lines: false, style: {}, rules: { print_on: "once" } } },
      { type: "Text", props: { id: "t2", text: "Hidden", style: {}, rules: { print_on: "once", show_when: { match: "all", rules: [{ key: "order.number", op: "is_empty" }] } } } },
      {
        type: "Table",
        props: {
          id: "items",
          format: "rows",
          header_rows: 1,
          repeat_list: "order.items",
          repeat_from: 1,
          repeat_to: 1,
          grid: { columns: 2, rows: [{ cells: ["Item", "Qty"] }, { cells: ["{item.name}", "{item.qty}"] }], merges: [{ r: 0, c: 0, rs: 1, cs: 1 }] },
          only_where: { match: "all", rules: [] },
          borders: "all",
          widths: "",
          rules: { print_on: "once" },
        },
      },
      { type: "Columns2", props: { id: "c2", layout: "3/7", widths: "", gap_mm: 3, valign: "top", lines: "between", col1: [{ type: "Text", props: { id: "l", text: "Left" } }], col2: [{ type: "Text", props: { id: "r", text: "Right" } }], col3: [], col4: [], style: {}, rules: { print_on: "once" } } },
    ],
  },
};
const values = { "order.number": "SO-1", "order.items": [{ "item.name": "Bolts", "item.qty": 40 }, { "item.name": "Nuts", "item.qty": 60 }] };

test("renders a design to a printable HTML document without a DOM", () => {
  assert.equal(typeof (globalThis as any).document, "undefined");
  assert.equal(readFileSync(bundle, "utf8").includes("@puckeditor"), false);
  const html: string = server.renderHtml(design, values, { css: ".cms-page{}" });
  assert.match(html, /^<!doctype html>/);
  assert.match(html, /@page\{size:297mm 210mm;margin:10mm\}/);
  const text = html.replace(/<[^>]+>/g, "");
  assert.match(text, /ACME ORDERS/);
  assert.match(text, /Order SO-1/);
  assert.doesNotMatch(text, /Hidden/);
  assert.equal((html.match(/data-row=/g) || []).length, 2);
  assert.match(html, /Bolts/);
  assert.match(html, /width:30%/);
  assert.doesNotMatch(html, /cms-chip|data-puck/);
});

test("a fragment has no html shell; old merged-cell designs still render", () => {
  const frag: string = server.renderHtml(design, values, { fragment: true });
  assert.doesNotMatch(frag, /<html/);
  assert.equal("merges" in server.migrateDesign(design).content.content[3].props.grid, false);
});

test("with a page plan, each planned page prints as one sheet with its bands", () => {
  const plan = {
    bodyEnd: 1,
    pages: [
      { items: [{ id: "t1" }, { id: "items", slice: { from: 0, to: 1, continued: false, continues: true } }] },
      { items: [{ id: "items", slice: { from: 1, to: 2, continued: true, continues: false } }, { id: "c2" }, { id: "gone" }] },
    ],
  };
  const html: string = server.renderHtml(design, values, { css: "", plan });
  const pages = html.split('class="cms-page cms-page--paged"').slice(1);
  assert.equal(pages.length, 2);
  assert.match(html, /@page\{size:297mm 210mm;margin:0\}/);
  assert.match(html, /break-after:page/);
  for (const page of pages) assert.match(page, /ACME ORDERS/);
  assert.match(pages[0], /Bolts/);
  assert.doesNotMatch(pages[0], /Nuts/);
  assert.match(pages[1], /Nuts/);
  assert.match(pages[1], /Right/);
});

test("a header limited to some pages (Apply to all pages off) prints only on those pages' sheets", () => {
  const limited = structuredClone(design);
  limited.content.content[0].props.rules = { print_on: "every", pages: [1] };
  const plan = {
    bodyEnd: 1,
    pages: [
      { designPage: 1, items: [{ id: "t1" }] },
      { designPage: 2, items: [{ id: "c2" }] },
    ],
  };
  const pages = server.renderHtml(limited, values, { css: "", plan }).split('class="cms-page cms-page--paged"').slice(1);
  assert.equal(pages.length, 2);
  assert.match(pages[0], /ACME ORDERS/);
  assert.doesNotMatch(pages[1], /ACME ORDERS/);
});

test("record values are escaped, never run or re-read as tokens", () => {
  const evil = { "order.number": '<script>alert(1)</script> ${1+1} {order.number} "quoted"', "order.items": [{ "item.name": "<img src=x onerror=alert(1)>", "item.qty": 1 }] };
  const html: string = server.renderHtml(design, evil, { css: "", title: "</title><script>x()</script>" });
  assert.doesNotMatch(html, /<script>/);
  assert.doesNotMatch(html, /<img src=x/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /\$\{1\+1\}/);
  assert.match(html, /&lt;\/script&gt; \$\{1\+1\} \{order\.number\} &quot;quoted&quot;/);
});

test("the CSS and the printed HTML load nothing from another domain and run no script", () => {
  const css = readFileSync(new URL("../../dist/template-builder/style.css", import.meta.url), "utf8");
  for (const file of ["index.mjs", "index.cjs", "server.cjs"])
    assert.doesNotMatch(readFileSync(new URL(`../../dist/template-builder/${file}`, import.meta.url), "utf8"), /@import\s+(url\()?\\?["']https?:/i, file);
  assert.doesNotMatch(css, /@import\s+(url\()?["']?https?:/i);
  assert.doesNotMatch(css, /url\(\s*["']?https?:/i);
  const html: string = server.renderHtml(design, values);
  assert.doesNotMatch(html, /<script|javascript:|\son[a-z]+=|<iframe|<link\b|<base\b|http-equiv/i);
  // Only XML namespace names (never fetched) may look like URLs.
  const urls = (html.match(/https?:\/\/[^\s"')]+/g) || []).filter((u) => !u.startsWith("http://www.w3.org/"));
  assert.deepEqual(urls, []);
});

test("a record picker prints only the items picked; the page setup is on the markup for the Word script", () => {
  const picked = {
    ...design,
    content: { ...design.content, root: { props: { ...design.content.root.props, print_options: [{ id: "pick", label: "Items", type: "record_picker", source: "order.items" }] } } },
  };
  const all: string = server.renderHtml(picked, values, { css: "" });
  assert.match(all, /Bolts/);
  assert.match(all, /Nuts/);
  const one: string = server.renderHtml(picked, values, { css: "", printOptions: { pick: [1] } });
  assert.doesNotMatch(one, /Bolts/);
  assert.match(one, /Nuts/);
  const numbered = (html: string) => html.replace(/<[^>]+>/g, "").match(/\d · (Bolts|Nuts)/g);
  const withNo = { ...picked, content: { ...picked.content, content: picked.content.content.map((c: any) =>
    c.props.id === "items" ? { ...c, props: { ...c.props, grid: { ...c.props.grid, rows: [c.props.grid.rows[0], { cells: ["{row.no} · {item.name}", "{item.qty}"] }] } } } : c) } };
  assert.deepEqual(numbered(server.renderHtml(withNo, values, { css: "" })), ["1 · Bolts", "2 · Nuts"]);
  assert.deepEqual(numbered(server.renderHtml(withNo, values, { css: "", printOptions: { pick: [1] } })), ["1 · Nuts"]);
  const setup = JSON.parse((one.match(/data-cms-page="([^"]+)"/)![1]).replace(/&quot;/g, '"'));
  assert.deepEqual({ paper: setup.paper, orientation: setup.orientation, margin_mm: setup.margin_mm }, { paper: "A4", orientation: "landscape", margin_mm: 10 });
});

test("the Word script for the print service has no React, no Puck and no network calls", () => {
  const js = readFileSync(new URL("../../dist/template-builder/docx-page.js", import.meta.url), "utf8");
  assert.match(js, /cmsTemplateDocx/);
  assert.doesNotMatch(js, /puckeditor|react-dom|XMLHttpRequest|\bfetch\(|WebSocket|sendBeacon/);
});

// docgen inlines print-page.js in the page it gives Grover, so it must carry its own React and close no <script> tag.
test("the print page for docgen's Grover carries React, no Puck, no network calls and no closing script tag", () => {
  const js = readFileSync(new URL("../../dist/template-builder/print-page.js", import.meta.url), "utf8");
  assert.match(js, /cmsDone/);
  assert.match(js, /cms-input/);
  assert.match(js, /reactjs\.org/);
  assert.doesNotMatch(js, /puckeditor|XMLHttpRequest|\bfetch\(|WebSocket|sendBeacon|<\/script/i);
});

test("rule evaluator: every operator, AND / OR groups, missing values, unknown operators", () => {
  const { evaluateCondition: c, evaluateGroup: g } = server;
  const v = { mode: "ocean", n: 12, empty: "", yes: true, word: "Yes", list: [1] };
  assert.equal(c({ key: "mode", op: "is", value: "OCEAN" }, v), true);
  assert.equal(c({ key: "mode", op: "is_not", value: "air" }, v), true);
  assert.equal(c({ key: "mode", op: "in", value: "air, ocean" }, v), true);
  assert.equal(c({ key: "mode", op: "in", value: "air, road" }, v), false);
  assert.equal(c({ key: "empty", op: "is_empty" }, v), true);
  assert.equal(c({ key: "missing", op: "is_empty" }, v), true);
  assert.equal(c({ key: "list", op: "is_not_empty" }, v), true);
  assert.equal(c({ key: "n", op: "greater_than", value: "10" }, v), true);
  assert.equal(c({ key: "n", op: "less_than", value: "10" }, v), false);
  assert.equal(c({ key: "yes", op: "is_true" }, v), true);
  assert.equal(c({ key: "word", op: "is_true" }, v), true);
  assert.equal(c({ key: "missing", op: "is_false" }, v), true);
  // Missing facts: not more or less than anything, "is not" holds, "is" does not.
  assert.equal(c({ key: "missing", op: "less_than", value: "5" }, v), false);
  assert.equal(c({ key: "empty", op: "greater_than", value: "-1" }, v), false);
  assert.equal(c({ key: "missing", op: "is_not", value: "x" }, v), true);
  assert.equal(c({ key: "missing", op: "is", value: "x" }, v), false);
  assert.equal(c({ key: "mode", op: "matches_regex", value: ".*" } as never, v), false);
  // A condition with no field is "always".
  assert.equal(c({ key: "", op: "is", value: "x" }, v), true);
  const yes = { key: "mode", op: "is", value: "ocean" };
  const no = { key: "mode", op: "is", value: "air" };
  assert.equal(g({ match: "all", rules: [yes, no] }, v), false);
  assert.equal(g({ match: "any", rules: [yes, no] }, v), true);
  assert.equal(g({ match: "all", rules: [] }, v), true);
  assert.equal(g(undefined, v), true);
  // Item fields win over record fields inside a repeating row.
  assert.equal(c({ key: "mode", op: "is", value: "air" }, v, { mode: "air" }), true);
});

test("a column's own fill, box, padding and alignment print; the other columns keep the row's look", () => {
  const cols = {
    engine: "puck",
    content: {
      root: { props: {} },
      content: [
        {
          type: "Columns3",
          props: {
            id: "c3",
            layout: "3",
            widths: "",
            gap_mm: 3,
            valign: "top",
            lines: "none",
            col_styles: [null, { fill: "#f2f3f5", border: "box", padding_mm: 2, valign: "middle" }],
            col1: [{ type: "Text", props: { id: "a", text: "A" } }],
            col2: [{ type: "Text", props: { id: "b", text: "B" } }],
            col3: [{ type: "Text", props: { id: "c", text: "C" } }],
            col4: [],
            col5: [],
            col6: [],
            style: {},
            rules: { print_on: "once" },
          },
        },
      ],
    },
  };
  const html: string = server.renderHtml(cols, {}, { fragment: true });
  const tds = html.match(/<td class="cms-cols__col"[^>]*>/g) || [];
  assert.equal(tds.length, 3);
  assert.match(tds[1], /vertical-align:middle/);
  assert.match(tds[1], /padding-left:2mm;padding-right:2mm;padding-top:2mm;padding-bottom:2mm/);
  assert.match(tds[1], /border:var\(--cms-box-border, 0.6pt\) solid #333/);
  assert.match(tds[1], /background:#f2f3f5/);
  assert.doesNotMatch(tds[0] + tds[2], /background|border:/);
});

test("a several-lines text option prints with its line breaks", () => {
  const ml = {
    engine: "puck",
    engine_version: "0.23.0",
    content: {
      root: { props: { paper: "A4", print_options: [{ id: "to", label: "To", type: "text", multiline: true, default: "The Manager\nICD Khodiyar" }] } },
      content: [{ type: "Text", props: { id: "t", text: "To,\n{option.to}", hide_empty_lines: true, style: {}, rules: { print_on: "once" } } }],
    },
  };
  const html: string = server.renderHtml(ml, {}, { css: "", fragment: true });
  assert.match(html, /The Manager\nICD Khodiyar/);
  assert.match(server.renderHtml(ml, {}, { css: "", fragment: true, printOptions: { to: "Customs\nMundra" } }), /Customs\nMundra/);
});

test("a text size set with the px slider prints in px, in blocks and table cells; presets stay relative", () => {
  const sized = {
    engine: "puck",
    engine_version: "0.23.0",
    content: {
      root: { props: { paper: "A4", base_pt: 9 } },
      content: [
        { type: "Text", props: { id: "px", text: "Big", style: { size_px: 22 }, rules: { print_on: "once" } } },
        { type: "Text", props: { id: "preset", text: "Large", style: { size: "L" }, rules: { print_on: "once" } } },
        {
          type: "Table",
          props: {
            id: "tb",
            grid: { columns: 1, rows: [{ cells: ["Cell"], styles: [{ size_px: 15 }] }] },
            format: "fixed",
            header_rows: 0,
            repeat_list: "",
            style: {},
            rules: { print_on: "once" },
          },
        },
      ],
    },
  };
  const html: string = server.renderHtml(sized, {}, { css: "", fragment: true });
  assert.match(html, /font-size:22px[^>]*>[\s\S]*?Big/);
  assert.match(html, /font-size:1\.3em[^>]*>[\s\S]*?Large/);
  assert.match(html, /font-size:15px[^>]*>[\s\S]*?Cell/);
});

test("a transposed table set to hide empty lines leaves out a cell's lines whose fields are all empty", () => {
  const compare = {
    engine: "puck",
    engine_version: "0.23.0",
    content: {
      root: { props: { paper: "A4", base_pt: 9 } },
      content: [
        {
          type: "Table",
          props: {
            id: "cmp",
            grid: { columns: 2, rows: [{ cells: ["Quote", "{q.no}"] }, { cells: ["Valid till", "{q.valid}\nBasis: {q.basis}"] }] },
            format: "transposed",
            header_rows: 1,
            repeat_list: "quotes",
            hide_empty_lines: true,
            style: {},
            rules: { print_on: "once" },
          },
        },
      ],
    },
  };
  const values = { quotes: [{ "q.no": "Q1", "q.valid": "31-Dec", "q.basis": "Sailing" }, { "q.no": "Q2", "q.valid": "30-Dec" }] };
  const html: string = server.renderHtml(compare, values, { css: "", fragment: true });
  assert.match(html, /Basis: <\/span><span>Sailing/);
  assert.equal((html.match(/Basis:/g) || []).length, 1);
});

const withContent = (content: unknown[], root: Record<string, unknown> = {}) => ({
  ...design,
  content: { root: { props: { paper: "A4", orientation: "portrait", margin_mm: 12, ...root } }, content },
});

test("root props cannot break out of the page CSS", () => {
  const d = withContent([], { margin_mm: "0mm}</style><img src=x onerror=alert(1)><style>", paper: "constructor", font: "x;}</style><b>", accent: "red;}</style><i>" });
  const html: string = server.renderHtml(d, values);
  assert.doesNotMatch(html, /<img src=x|<b>|<i>|onerror/);
  assert.match(html, /@page\{size:210mm 297mm;margin:12mm\}/);
  assert.match(server.renderHtml(withContent([], { margin_mm: "20" }), values), /margin:20mm\}/);
  assert.match(server.renderHtml(withContent([], { margin_mm: 9999 }), values), /margin:100mm\}/);
});

const secret = (permission?: string) => ({ type: "Text", props: { id: "p", text: "SECRET", style: {}, rules: permission ? { permission } : {} } });

test("a block that needs a permission is left out for a user without it", () => {
  const d = withContent([secret("rates.view")]);
  assert.doesNotMatch(server.renderHtml(d, {}, { fragment: true, user: { id: "u", name: "U", permissions: [] } }), /SECRET/);
  assert.match(server.renderHtml(d, {}, { fragment: true, user: { id: "u", name: "U", permissions: ["rates.view"] } }), /SECRET/);
});

test("a Letterhead from the library prints the page parts it is given", () => {
  const lh = { type: "Letterhead", props: { id: "lh", source: "library", part_id: "lh1", divider: "none", style: {}, rules: {} } };
  const parts = { headers: [{ id: "lh1", label: "L", height_mm: 20, content: [{ type: "Text", props: { id: "pt", text: "ACME HEADER", style: {}, rules: {} } }] }], footers: [] };
  assert.doesNotMatch(server.renderHtml(withContent([lh]), {}, { fragment: true }), /ACME HEADER/);
  assert.match(server.renderHtml(withContent([lh]), {}, { fragment: true, pageParts: parts }), /ACME HEADER/);
});

const besideTable = (cols: unknown, extra: Record<string, unknown> = {}) =>
  withContent([
    {
      type: "Table",
      props: {
        id: "t", format: "subtable", header_rows: 1, repeat_list: "o.items", repeat_from: 1, repeat_to: 2, sub_list: "o.subs", sub_row: 2, parent_beside: true,
        only_where: { match: "all", rules: [] }, sort_by: "", sort_dir: "asc", group_by: "", if_none: "", hide_empty_lines: false, hide_empty_columns: false,
        repeat_header: true, widths: "", borders: "all", zebra: false, header_fill: "", end_text: "", top_text: "", style: {}, rules: { print_on: "once" },
        grid: { columns: 3, rows: [{ cells: ["H0", "H1", "H2"] }, { cells: ["", "{item.name}", ""] }, { cells: ["{sub.x}", "", "{sub.b}"] }], ...(cols ? { cols } : {}) },
        ...extra,
      },
    },
  ]);
const rowsOf = (html: string) =>
  [...html.matchAll(/<tr[^>]*>(.*?)<\/tr>/g)].map((m) => [...m[1].matchAll(/<(t[dh])([^>]*)>(.*?)<\/\1>/g)].map((c) => `${/rowspan="(\d+)"/.exec(c[2])?.[0] ?? ""}${c[3].replace(/<[^>]+>/g, "")}`));
const subValues = { flag: false, "o.items": [{ "item.name": "ITEM-A", "o.subs": [{ "sub.x": "X1", "sub.b": "B1" }, { "sub.x": "X2", "sub.b": "B2" }, { "sub.x": "X3", "sub.b": "B3" }] }] };
const secondPage = { bodyEnd: 1, pages: [{ items: [{ id: "t", slice: { from: 0, to: 1, continued: false, continues: true } }] }, { items: [{ id: "t", slice: { from: 1, to: 3, continued: true, continues: false } }] }] };
const hideWhen = { show_when: { match: "all", rules: [{ key: "flag", op: "is_true" }] } };
const secondTable = (d: unknown) => "<table" + server.renderHtml(d, subValues, { plan: secondPage, fragment: true }).split("<table")[2];

test("a continued page prints the repeated merged cell in its own column", () => {
  assert.deepEqual(rowsOf(secondTable(besideTable(null)))[1], ["X2", 'rowspan="2"ITEM-A', "B2"]);
  assert.deepEqual(rowsOf(secondTable(besideTable([hideWhen, null, null])))[1], ['rowspan="2"ITEM-A', "B2"]);
});

test("a continued page leaves out the repeated merged cell of a hidden column", () => {
  const rows = rowsOf(secondTable(besideTable([null, hideWhen, null])));
  assert.deepEqual(rows[0], ["H0", "H2"]);
  assert.deepEqual(rows[1], ["X2", "B2"]);
});

test("hide empty rows keeps the merged cell's rowspan equal to the rows left", () => {
  const v = { "o.items": [{ "item.name": "A", "o.subs": [{ "sub.x": "X1", "sub.b": "B1" }, { "sub.x": "", "sub.b": "" }, { "sub.x": "X3", "sub.b": "B3" }] }, { "item.name": "B", "o.subs": [{ "sub.x": "Y1", "sub.b": "C1" }] }] };
  const rows = rowsOf(server.renderHtml(besideTable(null, { hide_empty_rows: true }), v, { fragment: true }));
  assert.deepEqual(rows.slice(1), [["X1", 'rowspan="2"A', "B1"], ["X3", "B3"], ["Y1", "B", "C1"]]);
});

const rowsTable = (extra: Record<string, unknown> = {}) =>
  withContent([
    {
      type: "Table",
      props: {
        id: "t", format: "rows", header_rows: 1, repeat_list: "o.items", repeat_from: 1, repeat_to: 1, only_where: { match: "all", rules: [] }, sort_by: "", sort_dir: "asc",
        group_by: "", if_none: "", borders: "all", widths: "", style: {}, rules: { print_on: "once" },
        grid: { columns: 2, rows: [{ cells: ["Item", "Qty"] }, { cells: ["{item.name}", "{item.qty}"] }] },
        ...extra,
      },
    },
  ]);

for (const bad of [{ a: 1 }, "x", 5, [null, 3]])
  test(`a list value of ${JSON.stringify(bad)} prints an empty table`, () => {
    assert.doesNotThrow(() => server.renderHtml(rowsTable(), { "o.items": bad }, { fragment: true }));
    assert.doesNotThrow(() => server.renderHtml(rowsTable({ format: "transposed" }), { "o.items": bad }, { fragment: true }));
  });

test("a transposed table applies Only where, Sort by and the row number", () => {
  const d = withContent([
    {
      type: "Table",
      props: {
        id: "t", format: "transposed", header_rows: 1, repeat_list: "o.items", repeat_from: 1, repeat_to: 1,
        only_where: { match: "all", rules: [{ key: "item.keep", op: "is_true" }] }, sort_by: "item.n", sort_dir: "desc", group_by: "", if_none: "", borders: "all", widths: "", style: {}, rules: { print_on: "once" },
        grid: { columns: 2, rows: [{ cells: ["No", "{row.no}"] }, { cells: ["Name", "{item.name}"] }] },
      },
    },
  ]);
  const v = { "o.items": [{ "item.name": "a", "item.n": 1, "item.keep": true }, { "item.name": "b", "item.n": 2, "item.keep": false }, { "item.name": "c", "item.n": 3, "item.keep": true }] };
  assert.deepEqual(rowsOf(server.renderHtml(d, v, { fragment: true })), [["No", "1", "2"], ["Name", "c", "a"]]);
});

test("a value path named like an object property prints nothing", () => {
  const d = withContent([{ type: "Text", props: { id: "x", text: "[{constructor}][{__proto__}]", style: {}, rules: {} } }]);
  const html: string = server.renderHtml(d, {}, { fragment: true });
  assert.doesNotMatch(html, /native code|object Object/);
});

const amountVar = { key: "a", label: "A", type: "amount", currency_key: "cur" };
const num = { key: "n", label: "N", type: "number" };

test("odd option and value shapes print something sensible instead of throwing", () => {
  assert.doesNotThrow(() => server.formatValue(1.5, num, "auto", {}, undefined, { decimals: 101 }));
  assert.doesNotThrow(() => server.formatValue(1.5, num, "auto", {}, undefined, { decimals: -1 }));
  assert.equal(server.formatValue(1.5, num, "auto", {}, undefined, { decimals: 101 }), "1.5".padEnd(2 + 20, "0"));
  assert.equal(server.formatValue("false", { key: "b", label: "B", type: "boolean" }), "No");
  assert.equal(server.formatValue("true", { key: "b", label: "B", type: "boolean" }), "Yes");
  assert.equal(server.formatValue({ a: 1 }, num), "");
});

test("an amount converts with the record's exchange rates and prints unconverted without one", () => {
  const v = { cur: "USD", "company.default_currency": "INR", "company.exchange_rates": [{ "rate.currency": "USD", "rate.to_base": 80 }] };
  assert.equal(server.formatValue(10, amountVar, "auto", v, undefined, { convert: { to: "INR" } }), "INR 800.00");
  assert.equal(server.formatValue(10, amountVar, "auto", { cur: "USD" }, undefined, { convert: { to: "INR" } }), "USD 10.00");
});

const imageDesign = (props: Record<string, unknown>) => withContent([{ type: "Image", props: { id: "i", source: "field", image_key: "pic", width_mm: 20, style: {}, rules: {}, ...props } }]);

test("image addresses other than http(s) and data images print nothing", () => {
  for (const bad of ["javascript:alert(1)", "file:///etc/hosts", "//host/x.png", "x.png", "data:text/html;base64,AAAA"])
    assert.doesNotMatch(server.renderHtml(imageDesign({}), { pic: bad }, { fragment: true }), /<img/, bad);
  for (const good of ["https://example.org/a.png", "http://example.org/a.png", "data:image/png;base64,AAAA"])
    assert.match(server.renderHtml(imageDesign({}), { pic: good }, { fragment: true }), /<img/, good);
  assert.doesNotMatch(server.renderHtml(imageDesign({ source: "url", url: "file:///etc/hosts" }), {}, { fragment: true }), /<img/);
});

const codeDesign = (kind: string) => withContent([{ type: "Qr", props: { id: "q", kind, content: "{v}", size_mm: 20, caption: "", style: {}, rules: {} } }]);

test("a QR code that is too long and a barcode with unsupported characters print nothing instead of failing", () => {
  assert.doesNotThrow(() => server.renderHtml(codeDesign("qr"), { v: "x".repeat(3000) }, { fragment: true }));
  assert.match(server.renderHtml(codeDesign("qr"), { v: "x".repeat(3000) }, { fragment: true }), /too long for a QR code/);
  assert.match(server.renderHtml(codeDesign("barcode"), { v: "é" }, { fragment: true }), /Code 128 can hold only/);
  assert.match(server.renderHtml(codeDesign("barcode"), { v: "AB-12" }, { fragment: true }), /<svg/);
  assert.match(server.renderHtml(codeDesign("qr"), { v: "hello" }, { fragment: true }), /<svg/);
});

const designOf = (content: unknown[], root: Record<string, unknown> = {}) => ({ root: { props: root }, content, zones: {} });

test("the fields a design uses include a table's carry field and the required fields", () => {
  const used = server.variablesUsed(
    designOf([{ type: "Table", props: { id: "t", carry_field: "line.amount", grid: { rows: [{ cells: ["{line.name}"] }] } } }], { required_keys: ["order.number"] })
  );
  assert.deepEqual(used, ["line.amount", "line.name", "order.number"]);
});

test("a conversion in any case or spacing asks for the company's rates and base currency", () => {
  const used: string[] = server.variablesUsed(designOf([{ type: "Text", props: { id: "x", text: '{=CONVERT (order.total, "USD", "INR")}' } }]));
  assert.ok(used.includes("order.total"));
  assert.ok(used.includes("company.exchange_rates") && used.includes("company.default_currency"), used.join(","));
});

test("restricted fields stay hidden in images, signatures, terms, lookups, group headings, totals and fallback text", () => {
  const vars = [
    {
      label: "Order",
      variables: [
        { key: "order.logo", label: "Logo", type: "image_url", permission: "rates.view" },
        { key: "order.sign", label: "Sign", type: "image_url", permission: "rates.view" },
        { key: "order.terms", label: "Terms", type: "text", permission: "rates.view" },
        {
          key: "order.items",
          label: "Items",
          type: "list",
          fields: [
            { key: "item.name", label: "Name", type: "text" },
            { key: "item.cost", label: "Cost", type: "number", permission: "rates.view" },
          ],
        },
      ],
    },
  ];
  const withDefaults = (blocks: { type: string; props: Record<string, unknown> }[]) => blocks.map((b) => ({ type: b.type, props: { ...server.componentDefaults(b.type), ...b.props } }));
  const d = designOf(withDefaults([
    { type: "Image", props: { id: "i", source: "field", image_key: "order.logo", url: "", width_mm: 20 } },
    { type: "Signature", props: { id: "s", label: "", above: "", below: "", space_mm: 10, image_key: "order.sign" } },
    { type: "Terms", props: { id: "tm", heading: "", source: "field", text: "", text_key: "order.terms", numbered: false } },
    { type: "Text", props: { id: "lk", text: '{=lookup(order.items, "item.name", "Bolts", "item.cost")}' } },
    { type: "Text", props: { id: "fb", text: "x", rules: { permission: "rates.view", show_when: { match: "all", rules: [{ key: "item.name", op: "is_not_empty" }] }, otherwise: "FALLBACK" } } },
    {
      type: "Table",
      props: { id: "t", format: "rows", header_rows: 0, repeat_list: "order.items", repeat_from: 0, repeat_to: 0, group_by: "item.cost", carry_field: "item.cost", grid: { columns: 1, rows: [{ cells: ["{item.name}"] }] }, only_where: { match: "all", rules: [] }, widths: "" },
    },
  ]));
  const vals = { "order.logo": "data:image/png;base64,TOPLOGO", "order.sign": "data:image/png;base64,TOPSIGN", "order.terms": "TOPTERMS", "order.items": [{ "item.name": "Bolts", "item.cost": 4242 }] };
  const html = (permissions: string[]) => server.renderHtml({ engine: "puck", engine_version: "0.23.0", content: d }, vals, { fragment: true, variables: vars, user: { id: "u", name: "U", permissions } });
  const denied: string = html([]);
  for (const secret of ["TOPLOGO", "TOPSIGN", "TOPTERMS", "4242", "4,242", "FALLBACK"]) assert.doesNotMatch(denied, new RegExp(secret), secret);
  const allowed: string = html(["rates.view"]);
  for (const shown of ["TOPLOGO", "TOPSIGN", "TOPTERMS", "4242"]) assert.match(allowed, new RegExp(shown), shown);
});

test("a table cell's number options apply to a formula's result", () => {
  const d = {
    engine: "puck",
    engine_version: "0.23.0",
    content: designOf([
      {
        type: "Table",
        props: {
          ...server.componentDefaults("Table"),
          id: "t",
          header_rows: 0,
          repeat_list: "",
          grid: { columns: 2, rows: [{ cells: ["{=1-1}", "{=10/4}"], styles: [{ format_options: { zero: "empty" } }, { format: "number", format_options: { decimals: 3 } }] }] },
        },
      },
    ]),
  };
  const cells = [...server.renderHtml(d, {}, { fragment: true }).matchAll(/<td[^>]*>(.*?)<\/td>/g)].map((m: RegExpMatchArray) => m[1].replace(/<[^>]+>/g, ""));
  assert.deepEqual(cells, ["", "2.500"]);
});

test("{today} prints the host's print date, or the local date, never the UTC one", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-01-05T03:30:00Z") });
  const d = designOf([{ type: "PageNo", props: { ...server.componentDefaults("PageNo"), id: "p", text: "{today}" } }]);
  const text = (values: Record<string, unknown>) => (server.renderHtml({ content: d }, values, { fragment: true }) as string).match(/\d\d-[A-Z][a-z]{2}-\d{4}/)?.[0];
  // The tests run in Los Angeles, where it is still the 4th.
  assert.equal(text({}), "04-Jan-2026");
  assert.equal(text({ "document.printed_on": "2026-01-05" }), "05-Jan-2026");
});

test("designs are saved with the installed Puck version", () => {
  const { version } = JSON.parse(readFileSync(new URL("../../node_modules/@puckeditor/core/package.json", import.meta.url), "utf8"));
  assert.equal(PUCK_VERSION, version);
});

test("a descending sort keeps equal items in the record's order", () => {
  const vars = [{ label: "Order", variables: [{ key: "order.items", label: "Items", type: "list", fields: [{ key: "item.name", label: "Name", type: "text" }, { key: "item.qty", label: "Qty", type: "number" }] }] }];
  const grid = { columns: 1, rows: [{ cells: ["{item.name}"] }] };
  const d = designOf([{ type: "Table", props: { ...server.componentDefaults("Table"), id: "t", format: "rows", header_rows: 0, repeat_list: "order.items", repeat_from: 0, repeat_to: 0, grid, sort_by: "item.qty", sort_dir: "desc" } }]);
  const items = [["Ant", 1], ["Bee", 2], ["Cat", 1]].map(([name, qty]) => ({ "item.name": name, "item.qty": qty }));
  const html: string = server.renderHtml({ content: d }, { "order.items": items }, { fragment: true, variables: vars });
  assert.deepEqual(html.match(/Ant|Bee|Cat/g), ["Bee", "Ant", "Cat"]);
});

test("without a user, restricted fields and blocks are hidden", () => {
  const vars = [{ label: "Order", variables: [{ key: "order.cost", label: "Cost", type: "number", permission: "rates.view" }] }];
  const block = (type: string, props: Record<string, unknown>) => ({ type, props: { ...server.componentDefaults(type), ...props } });
  const d = designOf([
    block("Text", { id: "a", text: "Cost {order.cost}" }),
    block("Text", { id: "b", text: "RESTRICTED", rules: { print_on: "once", permission: "rates.view" } }),
    block("Watermark", { id: "w", text: "COSTCOPY", rules: { print_on: "every", permission: "rates.view" } }),
  ]);
  const html = (user?: unknown): string => server.renderHtml({ content: d }, { "order.cost": 4321 }, { fragment: true, variables: vars, user });
  assert.doesNotMatch(html(), /4,321|RESTRICTED|COSTCOPY/);
  const seen = html({ id: "u", name: "U", permissions: ["rates.view"] });
  ["4,321", "RESTRICTED", "COSTCOPY"].forEach((s) => assert.ok(seen.includes(s), s));
});

test("a field in a restricted list needs the list's permission, and convert() the rates' permission", () => {
  const vars = [
    {
      label: "Order",
      variables: [
        { key: "order.costs", label: "Costs", type: "list", permission: "rates.view", fields: [{ key: "cost.amount", label: "Amount", type: "number" }] },
        { key: "company.exchange_rates", label: "Rates", type: "list", permission: "rates.view", fields: [] },
      ],
    },
  ];
  const vals = { "order.costs": [{ "cost.amount": 777 }], "company.default_currency": "INR", "company.exchange_rates": [{ "rate.currency": "USD", "rate.to_base": 83 }] };
  const d = designOf([{ type: "Text", props: { id: "a", text: '{=sum(cost.amount)} | {=convert(1, "USD", "INR")}', rules: { print_on: "once" } } }]);
  const html = (permissions: string[]): string => server.renderHtml({ content: d }, vals, { fragment: true, variables: vars, user: { id: "u", name: "U", permissions } });
  assert.doesNotMatch(html([]), /777|83/);
  assert.match(html(["rates.view"]), /777.*83/s);
});

test("rules, filters, sorting and grouping do not tell the value of a field the user cannot see", () => {
  const vars = [
    {
      label: "Order",
      variables: [
        { key: "order.cost", label: "Cost", type: "number", permission: "rates.view" },
        {
          key: "order.items",
          label: "Items",
          type: "list",
          fields: [
            { key: "item.name", label: "Name", type: "text" },
            { key: "item.cost", label: "Cost", type: "number", permission: "rates.view" },
          ],
        },
      ],
    },
  ];
  const rule = (key: string, op: string, value?: string) => ({ match: "all", rules: [{ key, op, value }] });
  const table = (id: string, props: Record<string, unknown>) => ({
    type: "Table",
    props: { ...server.componentDefaults("Table"), id, format: "rows", header_rows: 0, repeat_list: "order.items", repeat_from: 0, repeat_to: 0, grid: { columns: 1, rows: [{ cells: ["{item.name}"] }] }, only_where: { match: "all", rules: [] }, ...props },
  });
  const render = (blocks: unknown[], cost: number | null, costs: number[], permissions: string[]): string =>
    server.renderHtml({ content: designOf(blocks) }, { "order.cost": cost, "order.items": costs.map((c, i) => ({ "item.name": `Item${i}`, "item.cost": c })) }, { fragment: true, variables: vars, user: { id: "u", name: "U", permissions } });
  const blocks = [
    { type: "Text", props: { id: "t", text: "HIGH", rules: { print_on: "once", show_when: rule("order.cost", "greater_than", "100") } } },
    { type: "Checkbox", props: { ...server.componentDefaults("Checkbox"), id: "c", label: "Loss", ticked_when: rule("order.cost", "is_not_empty") } },
    { type: "Text", props: { id: "l", text: "Cost: {order.cost}\nEnd", hide_empty_lines: true, rules: { print_on: "once" } } },
    table("f", { only_where: rule("item.cost", "greater_than", "5") }),
    table("s", { sort_by: "item.cost", sort_dir: "desc" }),
    table("g", { group_by: "item.cost" }),
  ];
  // The same page whatever the hidden values are.
  assert.equal(render(blocks, 500, [1, 9, 9], []), render(blocks, null, [9, 1, 5], []));
  assert.notEqual(render(blocks, 500, [1, 9, 9], ["rates.view"]), render(blocks, null, [9, 1, 5], ["rates.view"]));
  assert.match(render(blocks, 500, [1, 9, 9], ["rates.view"]), /HIGH/);
});

test("a collapsing spacer looks at the next block in its own column and at the block's permission; its style prints", () => {
  const spacer = (id: string, extra: Record<string, unknown> = {}) => ({ type: "Spacer", props: { ...server.componentDefaults("Spacer"), id, height_mm: 7, collapse_if_next_hidden: true, ...extra } });
  const hiddenByRule = { type: "Text", props: { id: "h", text: "H", rules: { show_when: { match: "all", rules: [{ key: "order.number", op: "is_empty" }] } } } };
  const needsRight = { type: "Text", props: { id: "r", text: "R", rules: { permission: "rates.view" } } };
  const d = {
    engine: "puck",
    engine_version: "0.23.0",
    content: designOf([
      { type: "Columns2", props: { ...server.componentDefaults("Columns2"), id: "c", col1: [spacer("s1"), hiddenByRule], col2: [] } },
      spacer("s2"),
      needsRight,
      spacer("s3", { collapse_if_next_hidden: false, style: { fill: "#eeeeee" } }),
    ]),
  };
  const html: string = server.renderHtml(d, { "order.number": "SO-1" }, { fragment: true, user: { id: "u", name: "U", permissions: [] } });
  assert.equal((html.match(/height:7mm/g) || []).length, 1, "only the spacer that does not collapse prints");
  assert.match(html, /background:#eeeeee/);
});

test("two record pickers on one list keep the items both picked, by position in the record's list", () => {
  const options = [
    { id: "a", type: "record_picker", label: "A", source: "order.items" },
    { id: "b", type: "record_picker", label: "B", source: "order.items" },
  ];
  const out = server.applyPrintOptions({ "order.items": ["A", "B", "C"] }, options, { a: [1, 2], b: [1] });
  assert.deepEqual(out["order.items"], ["B"]);
});

test("a record picker also narrows a list typed in another print option", () => {
  const options = [{ id: "p", label: "Pick", type: "record_picker", source: "option.rows" }, { id: "rows", label: "Rows", type: "table_input" }];
  assert.deepEqual(server.applyPrintOptions({}, options, { rows: ["A", "B"], p: [1] })["option.rows"], ["B"]);
});

test("only {page} and {pages} become page-number fields", () => {
  const d = { engine: "puck", engine_version: "0.23.0", content: designOf([{ type: "PageNo", props: { ...server.componentDefaults("PageNo"), id: "pn", text: "constructor {page}" } }]) };
  const html: string = server.renderHtml(d, {}, { fragment: true });
  assert.equal((html.match(/data-cms-field=/g) || []).length, 1);
  assert.match(html.replace(/<[^>]+>/g, ""), /constructor 1/);
});

test("a formula's number without a format follows the template's number grouping", () => {
  const print = (root: Record<string, unknown>) =>
    server.renderHtml({ ...design, content: designOf([{ type: "Text", props: { id: "x", text: "{=n.a + 0}", style: {}, rules: {} } }], root) }, { "n.a": 1234567 }, { fragment: true });
  assert.match(print({}), /12,34,567/);
  assert.match(print({ number_grouping: "indian" }), /12,34,567/);
  assert.match(print({ number_grouping: "international" }), /1,234,567/);
});

test("a design from a newer builder is refused, one without a version prints", () => {
  const hello = { ...design, content: designOf([{ type: "Text", props: { id: "x", text: "Hello", style: {}, rules: {} } }]) };
  assert.match(server.renderHtml(hello, {}, { fragment: true }), /Hello/);
  assert.match(server.renderHtml({ ...hello, schema_version: server.SCHEMA_VERSION }, {}, { fragment: true }), /Hello/);
  assert.throws(() => server.renderHtml({ ...hello, schema_version: server.SCHEMA_VERSION + 1 }, {}), /newer builder/);
});

test("a page number block that prints {today} asks for the host's print date", () => {
  const used = (text: string) => server.variablesUsed(designOf([{ type: "PageNo", props: { id: "p", text } }]));
  assert.ok(used("{today}").includes("document.printed_on"));
  assert.ok(!used("{page} / {pages}").includes("document.printed_on"));
  const footer = { type: "Footer", props: { id: "f", items: [{ type: "PageNo", props: { id: "p", text: "{today}" } }] } };
  assert.ok(server.variablesUsed(designOf([footer])).includes("document.printed_on"));
});

test("a restricted list hides its count and the lists inside it; a restricted unit or currency is left out", () => {
  const permission = "rates.view";
  const vars = [
    {
      label: "Order",
      variables: [
        { key: "order.jobs", label: "Jobs", type: "list", permission, fields: [{ key: "job.no", label: "No", type: "text" }, { key: "job.lines", label: "Lines", type: "list", fields: [{ key: "line.qty", label: "Qty", type: "number" }] }] },
        { key: "order.weight", label: "Weight", type: "number", unit_key: "order.unit" },
        { key: "order.unit", label: "Unit", type: "text", permission },
        { key: "order.total", label: "Total", type: "amount", currency_key: "order.currency" },
        { key: "order.currency", label: "Currency", type: "text", permission },
      ],
    },
  ];
  const vals = { "order.jobs": [{ "job.no": "J1", "job.lines": [] }, { "job.no": "J2", "job.lines": [] }], "line.qty": 777, "order.weight": 5, "order.unit": "KGS", "order.total": 1200, "order.currency": "EUR" };
  const text = (value: string, permissions: string[], props = {}) =>
    (server.renderHtml({ content: designOf([{ type: "Text", props: { ...server.componentDefaults("Text"), id: "x", text: value, ...props } }]) }, vals, { fragment: true, variables: vars, user: { id: "u", name: "U", permissions } }) as string).replace(/<[^>]+>/g, "").trim();
  assert.equal(text("{order.jobs.count}", [permission]), "2");
  assert.equal(text("{order.jobs.count}", []), "Ø");
  assert.equal(text("{line.qty}", [permission]), "777");
  assert.equal(text("{line.qty}", []), "Ø");
  assert.equal(text("{order.weight}", [permission]), "5 KGS");
  assert.equal(text("{order.weight}", []), "5");
  assert.equal(text("{order.total}", [permission]), "EUR 1,200.00");
  assert.equal(text("{order.total}", []), "1,200.00");
});

test("a formula converted to a currency the user cannot see prints unconverted", () => {
  const vars = [{ label: "Order", variables: [{ key: "order.currency", label: "Currency", type: "text", permission: "rates.view" }] }];
  const vals = { "order.currency": "USD", "company.default_currency": "INR", "company.exchange_rates": [{ "rate.currency": "USD", "rate.to_base": 80 }] };
  const styles = [{ format: "amount", format_options: { convert: { to_key: "order.currency" } } }];
  const table = { type: "Table", props: { ...server.componentDefaults("Table"), id: "t", header_rows: 0, repeat_list: "", grid: { columns: 1, rows: [{ cells: ["{=800}"], styles }] } } };
  const cell = (permissions: string[]) =>
    (server.renderHtml({ content: designOf([table]) }, vals, { fragment: true, variables: vars, user: { id: "u", name: "U", permissions } }) as string).match(/<td[^>]*>(.*?)<\/td>/)?.[1].replace(/<[^>]+>/g, "");
  assert.equal(cell(["rates.view"]), "USD 10.00");
  assert.equal(cell([]), "800.00");
});
