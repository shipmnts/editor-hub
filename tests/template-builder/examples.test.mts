import assert from "node:assert/strict";
import test from "node:test";
import { startExample, trackExample } from "../../src/template-builder/examples.ts";

test("the label stays while Puck has not recorded the load yet, even with redo entries ahead", () => {
  const loaded = startExample("do", 2);
  assert.equal(trackExample(loaded, 2), loaded);
});

test("the label stays through edits and undoing them, and clears once undo goes past the load", () => {
  const recorded = trackExample(startExample("do", 2), 3)!;
  assert.deepEqual(recorded, { id: "do", at: 3, recorded: true });
  assert.equal(trackExample(recorded, 5), recorded);
  assert.equal(trackExample(recorded, 3), recorded);
  assert.equal(trackExample(recorded, 2), null);
});

test("nothing loaded stays nothing", () => {
  assert.equal(trackExample(null, 4), null);
});
