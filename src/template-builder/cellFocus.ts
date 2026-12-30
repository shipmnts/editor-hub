// What is being edited on the canvas, shared by the canvas, the block bar and the panel, so all of them show and act on
// the same thing. Tiny stores: no React or DOM needed.

function store<T>(same: (a: T, b: T) => boolean, initial: T) {
  let current = initial;
  const listeners = new Set<() => void>();
  return {
    get: (): T => current,
    set(next: T) {
      if (same(current, next)) return;
      current = next;
      listeners.forEach((l) => l());
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

// The table cell being edited (click a cell on the page, or in the panel's cell grid).
export type CellFocus = { tableId: string; r: number; c: number } | null;
export const cellFocus = store<CellFocus>((a, b) => a?.tableId === b?.tableId && a?.r === b?.r && a?.c === b?.c, null);

// The column of a row of columns that was clicked: the palette adds blocks there, and the bar and panel act on it.
export type ColumnFocus = { id: string; c: number } | null;
export const columnFocus = store<ColumnFocus>((a, b) => a?.id === b?.id && a?.c === b?.c, null);

// The Text block being typed in on the page. Typing into an empty column makes the block and opens its box; the keys
// pressed until the box is open are kept in `start` (row: the row of columns typed into; open: the box is showing).
export type TextEditing = { id: string; start?: string; row?: string; open?: boolean } | null;
export const textEditing = store<TextEditing>((a, b) => a?.id === b?.id && a?.start === b?.start && a?.row === b?.row && a?.open === b?.open, null);

// How many sheets the editing canvas shows (canvasPages.ts), for the toolbar's page count: a page that runs long fills
// more than one sheet.
export const canvasSheets = store<number>((a, b) => a === b, 1);
