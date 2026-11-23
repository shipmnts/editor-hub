// The template builder's dist/ is committed, so a pull request must carry a dist/ built from its own sources.
// `node scripts/dist-manifest.mjs write` (run by `yarn build`) records a hash of every source that goes into the
// build and of every file the build wrote; `node scripts/dist-manifest.mjs check` (CI) fails when the sources
// changed after the last build, or when dist/ no longer matches what that build wrote.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const MANIFEST = join(ROOT, "dist-manifest.json");
const INPUTS = ["src/template-builder", "webpack", "webpack.config.js", "package.json", "yarn.lock", "tsconfig.template-builder.json", "tsconfig.json"];
const OUTPUTS = ["dist/template-builder"];

const files = (path) => {
  const abs = join(ROOT, path);
  if (!existsSync(abs)) return [];
  if (statSync(abs).isFile()) return [path];
  return readdirSync(abs)
    .sort()
    .flatMap((name) => files(join(path, name)));
};
const sha = (path) => createHash("sha256").update(readFileSync(join(ROOT, path))).digest("hex");
const hashes = (roots) => Object.fromEntries(roots.flatMap(files).map((f) => [relative(ROOT, join(ROOT, f)).split("\\").join("/"), sha(f)]));

const mode = process.argv[2];
if (mode === "write") {
  writeFileSync(MANIFEST, `${JSON.stringify({ inputs: hashes(INPUTS), outputs: hashes(OUTPUTS) }, null, 1)}\n`);
  console.log("dist-manifest.json written");
} else if (mode === "check") {
  if (!existsSync(MANIFEST)) {
    console.error("dist-manifest.json is missing: run yarn build and commit dist/ with it");
    process.exit(1);
  }
  const saved = JSON.parse(readFileSync(MANIFEST, "utf8"));
  const diff = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k] !== b[k]).sort();
  const inputs = diff(saved.inputs, hashes(INPUTS));
  const outputs = diff(saved.outputs, hashes(OUTPUTS));
  if (inputs.length) console.error(`dist/ is out of date; these sources changed after the last build:\n  ${inputs.join("\n  ")}\nRun yarn build and commit dist/.`);
  if (outputs.length) console.error(`dist/ differs from what the last build wrote:\n  ${outputs.join("\n  ")}\nRun yarn build; do not edit dist/ by hand.`);
  if (inputs.length || outputs.length) process.exit(1);
  console.log("dist/ matches its sources");
} else {
  console.error("usage: node scripts/dist-manifest.mjs write|check");
  process.exit(2);
}
