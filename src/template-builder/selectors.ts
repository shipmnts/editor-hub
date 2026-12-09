// A value to put inside a quoted attribute selector, e.g. `[data-m="${cssString(id)}"]`: block ids come from saved designs.
export const cssString = (s: string): string =>
  typeof CSS !== "undefined" && typeof CSS.escape === "function" ? CSS.escape(s) : s.replace(/[\\"]/g, "\\$&").replace(/[\u0000-\u001f\u007f]/g, (c) => `\\${c.charCodeAt(0).toString(16)} `);
