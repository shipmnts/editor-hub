import assert from "node:assert/strict";
import test from "node:test";
import { cssString } from "../../src/template-builder/selectors.ts";

test("a block id cannot end the quoted attribute value", () => {
  assert.equal(cssString('a"]b'), 'a\\"]b');
  assert.equal(cssString("a\\b"), "a\\\\b");
  assert.equal(cssString("a\nb"), "a\\a b");
  assert.equal(cssString("t1"), "t1");
});
