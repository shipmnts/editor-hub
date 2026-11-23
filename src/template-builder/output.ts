import { pageSize, type RootProps } from "./config";

function builderCss(): string {
  const rules: string[] = [];
  Array.from(document.styleSheets).forEach((sheet) => {
    try {
      Array.from(sheet.cssRules).forEach((rule) => {
        if (rule.cssText.includes(".cms-")) rules.push(rule.cssText);
      });
    } catch {
      // Cross-origin stylesheets cannot be read; the builder's own rules are always same-origin.
    }
  });
  return rules.join("\n");
}

function pagesHtml(pages: HTMLElement): string {
  const copy = pages.cloneNode(true) as HTMLElement;
  copy.querySelectorAll(".cms-measure").forEach((n) => n.remove());
  return copy.innerHTML;
}

// Test PDF in the browser: the paginated pages go to a new window and the browser's print dialog.
export function printPages(win: Window, pages: HTMLElement, root: Partial<RootProps>) {
  const { width, height } = pageSize(root);
  win.document.open();
  win.document.write(
    `<!doctype html><html><head><meta charset="utf-8"><title>Test PDF</title><style>${builderCss()}</style>` +
      `<style>@page{size:${width}mm ${height}mm;margin:0}html,body{margin:0;background:#fff}` +
      `.cms-page{margin:0!important;box-shadow:none!important;break-after:page}</style></head>` +
      `<body class="cms-print">${pagesHtml(pages)}</body></html>`
  );
  win.document.close();
  win.setTimeout(() => {
    win.focus();
    win.print();
  }, 300);
}

// Test Word: a .docx built from the same pages (see docx.ts). The Word library loads on first use.
export async function downloadWord(pages: HTMLElement, root: Partial<RootProps>, fileName: string) {
  const { renderDocxBlob } = await import("./docx");
  const blob = await renderDocxBlob(pages, root, root.title || fileName);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${fileName}.docx`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
