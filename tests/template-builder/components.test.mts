import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import test from "node:test";

// Every component, as a new block with its default settings, rendered by the server entry with neutral sample
// values. The HTML is compared with the stored snapshot; UPDATE_SNAPSHOTS=1 writes new ones after a deliberate change.
const require = createRequire(import.meta.url);
const bundle = new URL("../../dist/template-builder/server.cjs", import.meta.url).pathname;
let server: any = null;
let why = "";
try {
  if (!existsSync(bundle)) why = "dist/template-builder/server.cjs is not built";
  else server = require(bundle);
} catch (e) {
  why = `cannot load the server entry: ${(e as Error).message.split("\n")[0]}`;
}
const opts = { skip: server ? false : why };
const SNAP = new URL("./__snapshots__/components.json", import.meta.url).pathname;

const values = { "order.number": "SO-1", "order.date": "2026-01-15", "order.total": 1250.5, "order.items": [{ "item.name": "Bolts", "item.qty": 40 }] };

function render(type: string): string {
  const props = { id: "x", ...server.componentDefaults(type) };
  const design = { engine: "puck", engine_version: "0.23.0", content: { root: { props: { paper: "A4", orientation: "portrait", margin_mm: 12 } }, content: [{ type, props }] } };
  // Generated ids (React's useId) would make snapshots unstable; nothing else varies between runs.
  return server.renderHtml(design, values, { fragment: true }).replace(/:r[0-9a-z]+:/g, ":r:");
}

test("every component renders without errors and matches its snapshot", opts, () => {
  const stored: Record<string, string> = existsSync(SNAP) ? JSON.parse(readFileSync(SNAP, "utf8")) : {};
  const now: Record<string, string> = {};
  for (const type of server.COMPONENT_TYPES as string[]) {
    const html = render(type);
    now[type] = html;
    assert.doesNotMatch(html, /undefined|NaN|\[object Object\]|#ERR/, `${type} printed a broken value`);
    if (!process.env.UPDATE_SNAPSHOTS && stored[type] !== undefined) assert.equal(html, stored[type], `${type} changed; rerun with UPDATE_SNAPSHOTS=1 if that is intended`);
  }
  if (process.env.UPDATE_SNAPSHOTS || Object.keys(stored).length === 0) writeFileSync(SNAP, `${JSON.stringify(now, null, 1)}\n`);
  assert.deepEqual(Object.keys(stored).length ? Object.keys(stored).sort() : Object.keys(now).sort(), Object.keys(now).sort(), "a component was added or removed: update the snapshots");
});

// editor-hub is public: its tests, snapshots and source hold no Shipmnts object names or entity catalogues.
test("tests, snapshots and source use neutral names only", () => {
  const banned = /\b(shipments?|inquir(y|ies)|service_contracts?|shipmnts)\b|\b(shipment|inquiry|inquiry_option|service_contract)\./i;
  const root = new URL("../../", import.meta.url).pathname;
  const dirs = ["tests/template-builder/", "tests/template-builder/__snapshots__/", "src/template-builder/", "playground/", "dist/template-builder/", "scripts/", ".github/workflows/"].map((d) => root + d);
  const files = ["webpack.config.js", "webpack.playground.js"].map((f) => root + f);
  const self = new URL(import.meta.url).pathname;
  const hits: string[] = [];
  const scan = (path: string) => {
    if (path === self) return;
    readFileSync(path, "utf8")
      .split("\n")
      .forEach((line, i) => banned.test(line) && hits.push(`${path.slice(root.length)}:${i + 1}: ${line.trim().slice(0, 80)}`));
  };
  for (const dir of dirs) if (existsSync(dir)) readdirSync(dir).filter((f) => /\.(mts|ts|tsx|json|css|js|cjs|mjs|mts|yml|map)$/.test(f)).forEach((f) => scan(dir + f));
  files.filter(existsSync).forEach(scan);
  assert.deepEqual(hits, []);
});
