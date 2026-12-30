import assert from "node:assert/strict";
import test from "node:test";
import { lineFormat, parseInline, parseRich, plainToRich, richToPlain, setAlign, setList, toggleMark } from "../../src/template-builder/rich.ts";

test("plain text reads as one plain paragraph per line", () => {
  assert.deepEqual(parseRich("Hello {order.number}\nSecond"), [
    { kind: "p", inlines: [{ text: "Hello {order.number}", marks: [] }] },
    { kind: "p", inlines: [{ text: "Second", marks: [] }] },
  ]);
});

test("bold, italic and underline, with fields kept whole", () => {
  assert.deepEqual(parseInline("**{a.b}** due *now* __x__"), [
    { text: "{a.b}", marks: ["b"] },
    { text: " due ", marks: [] },
    { text: "now", marks: ["i"] },
    { text: " ", marks: [] },
    { text: "x", marks: ["u"] },
  ]);
  assert.deepEqual(parseInline("{=a*b} total"), [{ text: "{=a*b} total", marks: [] }]);
});

test("unpaired and escaped markers stay as typed; HTML is only text", () => {
  assert.deepEqual(parseInline("5 * 3"), [{ text: "5 * 3", marks: [] }]);
  assert.deepEqual(parseInline("\\*not\\*"), [{ text: "*not*", marks: [] }]);
  assert.deepEqual(parseInline("<script>alert(1)</script>"), [{ text: "<script>alert(1)</script>", marks: [] }]);
});

test("lists group, numbered lists keep their start, alignment applies per line", () => {
  const blocks = parseRich("Intro\n- one\n- two\n3. three\n4. four\n[center] - mid");
  assert.equal(blocks.length, 4);
  assert.deepEqual(blocks[1], { kind: "ul", items: [{ inlines: [{ text: "one", marks: [] }] }, { inlines: [{ text: "two", marks: [] }] }] });
  assert.equal((blocks[2] as { start: number }).start, 3);
  assert.deepEqual(blocks[3], { kind: "ul", items: [{ align: "center", inlines: [{ text: "mid", marks: [] }] }] });
});

test("toolbar edits", () => {
  assert.deepEqual(toggleMark("pay now", 4, 7, "b"), { text: "pay **now**", start: 6, end: 9 });
  assert.deepEqual(toggleMark("pay **now**", 6, 9, "b"), { text: "pay now", start: 4, end: 7 });
  assert.deepEqual(toggleMark("ab", 1, 1, "i"), { text: "a**b", start: 2, end: 2 });
  assert.equal(setList("a\nb", 0, 3, "number").text, "1. a\n2. b");
  assert.equal(setList("1. a\n2. b", 0, 9, "number").text, "a\nb");
  assert.equal(setList("x\na\nb\ny", 2, 5, "bullet").text, "x\n- a\n- b\ny");
  assert.equal(setAlign("a\nb", 2, 2, "right").text, "a\n[right] b");
  assert.equal(setAlign("[right] b", 0, 0, "left").text, "b");
  assert.deepEqual(lineFormat("x\n[center] 1. y", 5), { list: "number", align: "center" });
});

test("turning formatting on and off keeps the text", () => {
  for (const s of ["5 * 3 = 15", "- not a list", "a_b_c", "[draft]", "2. step"]) assert.equal(richToPlain(plainToRich(s)), s);
});

test("turning formatting on leaves field and formula tokens as they are", () => {
  const plain = "Contact {party.contact_name} *{=qty*rate}* a_b";
  const rich = plainToRich(plain);
  assert.equal(rich, "Contact {party.contact_name} \\*{=qty*rate}\\* a\\_b");
  assert.deepEqual(parseInline(rich), [{ text: "Contact {party.contact_name} *{=qty*rate}* a_b", marks: [] }]);
  assert.equal(richToPlain(rich), plain);
});

test("quoted text in a formula keeps its backslashes", () => {
  const formula = '{=upper("a\\_b")}';
  assert.equal(parseInline(formula)[0].text, formula);
  assert.equal(richToPlain(plainToRich(formula)), formula);
});

test("a token escaped by an earlier version reads as the field it names", () => {
  assert.deepEqual(parseInline("{party.contact\\_name} {=qty\\*rate}"), [{ text: "{party.contact_name} {=qty*rate}", marks: [] }]);
});
