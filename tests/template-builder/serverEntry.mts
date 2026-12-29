import { createRequire } from "node:module";

// The built server entry (yarn test:server builds it). It needs React, a peer dependency: without it the tests fail
// here instead of being skipped. NODE_PATH can point at a node_modules folder that has react and react-dom 18.
export const bundle = new URL("../../dist/template-builder/server.cjs", import.meta.url).pathname;

function load(): any {
  try {
    return createRequire(import.meta.url)(bundle);
  } catch (e) {
    throw new Error(`Cannot load dist/template-builder/server.cjs (is it built, and is React installed or on NODE_PATH?): ${(e as Error).message.split("\n")[0]}`);
  }
}

export const server = load();
