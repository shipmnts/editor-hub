// The print page for docgen's Grover (dist/template-builder/print-page.js): one self-contained script, React included,
// that docgen puts in a page with the input as JSON and the builder's CSS. In Grover's Chrome it lays the design out
// with the builder's own preview (so the pages are the ones the builder shows), then replaces the page with
// renderHtml's printable HTML, which has no script. Grover then prints the page (PDF) or reads it back (HTML);
// for Word, docgen also adds docx-page.js and this page puts the .docx (base64) in <pre id="cms-docx">.
//
// Page contract:
//   <style id="cms-css">        the builder's style.css (used for measuring and copied into the printable HTML)
//   <script type="application/json" id="cms-input">  { design, values, variables?, print_options?, assets?, pageParts?, user?, title?, word? }
//   user                        { id, name, permissions: string[] }: who prints. Without it nobody holds any permission, so
//                               blocks and values that need one are left out or masked
//   pageParts                   { headers: [...], footers: [...] }: the library headers / footers a Letterhead block can pick
//   (write the JSON with < as \u003c so a value cannot close the script tag)
//   window.cmsDone = true       when the page holds the printable HTML, or when it failed: then window.cmsError is the
//                               message and the page has thrown "CMS print: <message>" as an uncaught error
//   <html data-cms-pages="N">   the number of pages printed
import { createRoot } from "react-dom/client";
import { CmsTemplatePreview } from "./CmsTemplatePreview";
import { renderHtml } from "./server";
import { assertRenderable } from "./version";
import { measureSettled, type CmsPagePlan } from "./paginate";
import type { CmsAsset } from "./assets";
import type { CmsDesign, CmsPagePart, CmsPreviewUser, CmsValues, CmsVariableGroup } from "./types";

type PrintInput = {
  design: CmsDesign;
  values?: CmsValues;
  variables?: CmsVariableGroup[];
  print_options?: Record<string, unknown>;
  assets?: CmsAsset[];
  pageParts?: { headers: CmsPagePart[]; footers: CmsPagePart[] };
  user?: CmsPreviewUser;
  title?: string;
  word?: boolean;
};

type PrintWindow = Window & { cmsDone?: boolean; cmsError?: string; cmsTemplateDocx?: (title: string) => Promise<string> };

const NO_USER: CmsPreviewUser = { id: "", name: "", permissions: [] };

// The preview plans the pages again when images or fonts finish loading; the last plan, once nothing has changed for
// this long, is the one printed.
const QUIET_MS = 400;
const LIMIT_MS = 20000;

// Grover (raise_on_js_error) reports an uncaught page error once its wait ends, so the failure is thrown as one and
// the wait is ended just after it. The listeners below also see the error thrown here, so a set cmsError stops a repeat.
function fail(win: PrintWindow, e: unknown) {
  if (win.cmsError) return;
  const message = e instanceof Error ? e.message : String(e);
  win.cmsError = message;
  setTimeout(() => {
    throw new Error(`CMS print: ${message}`);
  });
  setTimeout(() => (win.cmsDone = true), 50);
}

function start(win: PrintWindow) {
  const doc = win.document;
  const input = JSON.parse(doc.getElementById("cms-input")?.textContent || "null") as PrintInput | null;
  if (!input?.design?.content) throw new Error("No print input: the page needs <script id=\"cms-input\"> with a design");
  assertRenderable(input.design);
  const css = doc.getElementById("cms-css")?.textContent || "";
  const user = input.user ?? NO_USER;
  const holder = doc.createElement("div");
  doc.body.appendChild(holder);
  const root = createRoot(holder);
  let plan: CmsPagePlan | null = null;
  let quiet: ReturnType<typeof setTimeout> | undefined;
  let finished = false;
  // Covers the whole print, the fonts, pictures and Word file awaited after the last plan included.
  const limit = setTimeout(
    () => !win.cmsDone && fail(win, new Error(finished ? `The document was not finished within ${LIMIT_MS / 1000} s` : `The pages were not laid out within ${LIMIT_MS / 1000} s`)),
    LIMIT_MS
  );

  const finish = async () => {
    if (finished) return;
    // A plan made before fonts or pictures loaded is not printed: their loading plans the pages again, and that plan
    // starts a new quiet wait.
    if (!measureSettled(holder)) {
      clearTimeout(quiet);
      quiet = setTimeout(finish, QUIET_MS);
      return;
    }
    finished = true;
    try {
      if (doc.fonts?.ready) await doc.fonts.ready;
      root.unmount();
      const html = renderHtml(input.design, input.values || {}, {
        variables: input.variables,
        printOptions: input.print_options,
        assets: input.assets,
        pageParts: input.pageParts,
        user,
        css,
        title: input.title,
        plan: plan || undefined,
      });
      const out = new DOMParser().parseFromString(html, "text/html");
      doc.head.innerHTML = out.head.innerHTML;
      doc.body.innerHTML = out.body.innerHTML;
      doc.documentElement.setAttribute("data-cms-pages", String(plan?.pages?.length || 1));
      if (input.word) {
        if (!win.cmsTemplateDocx) throw new Error("Word needs docx-page.js on the page");
        const pre = doc.createElement("pre");
        pre.id = "cms-docx";
        pre.textContent = await win.cmsTemplateDocx(input.title || "Document");
        doc.body.appendChild(pre);
      }
      if (win.cmsError) return;
      clearTimeout(limit);
      win.cmsDone = true;
    } catch (e) {
      clearTimeout(limit);
      fail(win, e);
    }
  };

  root.render(
    <CmsTemplatePreview
      value={input.design}
      values={input.values || {}}
      variables={input.variables || []}
      printOptions={input.print_options || {}}
      assets={input.assets || []}
      pageParts={input.pageParts}
      user={user}
      onPlan={(next) => {
        plan = next;
        clearTimeout(quiet);
        quiet = setTimeout(finish, QUIET_MS);
      }}
    />
  );
}

const win = window as PrintWindow;
// React reports a block that throws while rendering as an uncaught error, outside the try below.
win.addEventListener("error", (e) => !win.cmsDone && fail(win, e.error || e.message));
win.addEventListener("unhandledrejection", (e) => !win.cmsDone && fail(win, e.reason));
try {
  start(win);
} catch (e) {
  fail(win, e);
}
