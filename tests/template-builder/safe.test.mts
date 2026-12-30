import assert from "node:assert/strict";
import test from "node:test";
import { cleanDesign, safeColor } from "../../src/template-builder/safe.ts";
import { assetMap } from "../../src/template-builder/assets.ts";

test("colours that are not plain colours are dropped, so they cannot add CSS", () => {
  assert.equal(safeColor("#1a2b3c"), "#1a2b3c");
  assert.equal(safeColor(" rgb(10, 20, 30) "), "rgb(10, 20, 30)");
  assert.equal(safeColor("navy"), "navy");
  assert.equal(safeColor("red;background:url(http://169.254.169.254/)"), undefined);
  assert.equal(safeColor("url(http://x)"), undefined);
  assert.equal(safeColor(12), undefined);
});

test("a design keeps its own values and loses style values that could fetch or inject", () => {
  const design = {
    root: { props: { accent: "#123456", margin_mm: "12" } },
    content: [
      { type: "Text", props: { text: "url(http://x) stays as text", style: { color: "red;background:url(http://x)", fill: "#eee", align: "left;x:y", padding_mm: "2;background:url(x)" } } },
      { type: "Stamp", props: { color: "url(http://x)", rotate: "-12", opacity_pct: 40, size_mm: 30 } },
      { type: "Table", props: { header_fill: "expression(alert(1))", rows: [{ cells: [{ style: { fill: "#fff", color: "blue", valign: "middle" } }] }] } },
      { type: "MarginText", props: { side: "left;top:0", position: "middle", line: "solid" } },
    ],
  };
  const out = cleanDesign(design) as any;
  assert.equal(out.root.props.accent, "#123456");
  assert.equal(out.root.props.margin_mm, 12);
  const text = out.content[0].props;
  assert.equal(text.text, "url(http://x) stays as text");
  assert.deepEqual(text.style, { fill: "#eee" });
  assert.deepEqual(out.content[1].props, { rotate: -12, opacity_pct: 40, size_mm: 30 });
  assert.equal(out.content[2].props.header_fill, undefined);
  assert.deepEqual(out.content[2].props.rows[0].cells[0].style, { fill: "#fff", color: "blue", valign: "middle" });
  assert.deepEqual(out.content[3].props, { position: "middle", line: "solid" });
  assert.equal(design.content[0].props.style.color, "red;background:url(http://x)", "the saved design is not changed");
});

test("a list or object where a colour, size or word belongs is dropped, so it cannot reach CSS", () => {
  const out = cleanDesign({
    style: { fill: ["url(https://example.invalid/pixel)"], color: { a: "red" }, padding_mm: [2], align: ["left"], valign: "top" },
    rotate: { deg: 5 },
  }) as any;
  assert.deepEqual(out, { style: { valign: "top" } });
});

test("asset links that are not http(s) or data: images are left out", () => {
  assert.deepEqual(
    assetMap([
      { id: "a", url: "data:image/png;base64,AAAA", name: "a", bytes: 3 },
      { id: "b", url: "javascript:alert(1)", name: "b", bytes: 1 },
      { id: "c", url: "https://example.org/c.png", name: "c", bytes: 1 },
    ]),
    { a: "data:image/png;base64,AAAA", c: "https://example.org/c.png" },
  );
  assert.deepEqual(assetMap(undefined), {});
});
