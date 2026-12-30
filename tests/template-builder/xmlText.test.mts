import assert from "node:assert/strict";
import test from "node:test";
import { stripXmlControl } from "../../src/template-builder/xmlText.ts";

test("control characters XML does not allow are removed, line breaks and tabs stay", () => {
  assert.equal(stripXmlControl("a\u000Bb\u0001c\nd\te\r\u000Cf\uFFFF"), "abc\nd\te\rf");
  assert.equal(stripXmlControl("Ünïcode 日本"), "Ünïcode 日本");
});
