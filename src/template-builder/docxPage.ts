// Word on the print service. Node has no layout engine, and the Word file is built from the laid-out pages (column
// widths, row heights, where each pinned item sits), so the service loads the server's HTML into the same headless
// Chrome that prints the PDF, adds this script (dist/template-builder/docx-page.js) to that page, and calls
// cmsTemplateDocx(). It reads the page setup from the data-cms-page attribute renderHtml writes, and returns the
// .docx as base64. It calls nothing outside the page.
import { renderDocxBlob } from "./docx";
import type { PageSetup } from "./paper";

async function cmsTemplateDocx(title = "Document"): Promise<string> {
  const root = document.querySelector<HTMLElement>("[data-cms-page]");
  if (!root) throw new Error("No [data-cms-page] element: load the HTML from renderHtml first");
  const setup = JSON.parse(root.dataset.cmsPage || "{}") as PageSetup;
  if (document.fonts?.ready) await document.fonts.ready;
  const blob = await renderDocxBlob(root, setup, title);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

(globalThis as unknown as { cmsTemplateDocx: typeof cmsTemplateDocx }).cmsTemplateDocx = cmsTemplateDocx;
