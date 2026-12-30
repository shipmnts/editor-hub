import assert from "node:assert/strict";
import test from "node:test";
import { exitOnKey, exitOnQueryChange, insertField, insertKey, leaveSearch, typedBrace } from "../../src/template-builder/fieldSearch.ts";

test("a picked field replaces the typed brace or the selection; a list goes in as its count", () => {
  const index = { "order.items": { key: "order.items", label: "Items", type: "list", groupLabel: "" } } as never;
  assert.equal(insertKey("order.items", index), "=count(order.items)");
  assert.equal(insertKey("order.number", index), "order.number");
  assert.deepEqual(insertField("No { of", { at: 3, end: 4, brace: true }, "a.b"), { text: "No {a.b} of", caret: 8 });
  assert.deepEqual(insertField("No XX of", { at: 3, end: 5, brace: false }, "a.b"), { text: "No {a.b} of", caret: 8 });
});

test("leaving the search keeps or removes the brace that opened it", () => {
  assert.deepEqual(leaveSearch("a{b", { at: 1, end: 2, brace: true }, "remove_brace"), { text: "ab", caret: 1 });
  assert.deepEqual(leaveSearch("a{b", { at: 1, end: 2, brace: true }, "keep_brace"), { text: "a{b", caret: 2 });
  assert.deepEqual(leaveSearch("abc", { at: 1, end: 2, brace: false }, "remove_brace"), { text: "abc", caret: 1 });
});

test("emptying the search returns to the text and keeps the brace", () => {
  assert.equal(exitOnQueryChange("ab", ""), "keep_brace");
  assert.equal(exitOnQueryChange("ab", "a"), null);
  assert.equal(exitOnQueryChange("", "a"), null);
  assert.equal(exitOnQueryChange("", ""), null);
});

test("backspace on an empty search removes the brace; escape keeps it", () => {
  assert.equal(exitOnKey("Backspace", ""), "remove_brace");
  assert.equal(exitOnKey("Backspace", "a"), null);
  assert.equal(exitOnKey("Escape", "abc"), "keep_brace");
  assert.equal(exitOnKey("ArrowDown", ""), null);
});

test("typedBrace finds a typed { also when it replaced a selection", () => {
  assert.equal(typedBrace("Ref ", "Ref {", 5), 4);
  assert.equal(typedBrace("a b", "a {b", 3), 2);
  assert.equal(typedBrace("Old text", "{", 1), 0);
  assert.equal(typedBrace("Hello world", "Hello { world".replace(" world", "world"), 7), 6);
  assert.equal(typedBrace("abc", "abc", 3), null);
  assert.equal(typedBrace("ab", "ab{x", 4), null);
  assert.equal(typedBrace("", "{{", 2), null);
  assert.equal(typedBrace("ab", "a{", 2), 1);
});

test("deleting after an existing { is not typing one", () => {
  assert.equal(typedBrace("{a", "{", 1), null);
  assert.equal(typedBrace("{a", "{", 1, "deleteContentBackward"), null);
  assert.equal(typedBrace("x{a", "x{", 2, "deleteContentForward"), null);
  assert.equal(typedBrace("ab", "{", 1, "insertText"), 0, "typing { over a selection still counts");
});
