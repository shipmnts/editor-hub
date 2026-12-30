// Paper sizes, with no other imports so the Word script for the print service can use them without React.
export type Paper = "A4" | "A3" | "Letter" | "Legal";
export const PAPER_MM: Record<Paper, [number, number]> = { A4: [210, 297], A3: [297, 420], Letter: [216, 279], Legal: [216, 356] };

export type PageSetup = { paper?: Paper; orientation?: "portrait" | "landscape"; margin_mm?: number; font?: string; base_pt?: number };

export function pageSize(root: PageSetup): { width: number; height: number } {
  const known = typeof root.paper === "string" && Object.prototype.hasOwnProperty.call(PAPER_MM, root.paper);
  const [w, h] = known ? PAPER_MM[root.paper as Paper] : PAPER_MM.A4;
  return root.orientation === "landscape" ? { width: h, height: w } : { width: w, height: h };
}
