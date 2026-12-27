import assert from "node:assert/strict";
import test from "node:test";
import { exitOnKey, exitOnQueryChange, typedBrace } from "../../src/template-builder/fieldSearch.ts";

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
