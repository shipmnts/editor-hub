import type { VariableIndex } from "./values";

// What a picked field adds to the text between { and }: a list prints as its number of items.
export const insertKey = (key: string, index: VariableIndex) => (index[key]?.type === "list" && !key.startsWith("=") ? `=count(${key})` : key);

// Where the search was opened: at a typed "{" (brace), or from a button over the selection at..end.
export type SearchSpot = { at: number; end: number; brace: boolean };

export function insertField(text: string, spot: SearchSpot, key: string): { text: string; caret: number } {
  return { text: `${text.slice(0, spot.at)}{${key}}${text.slice(spot.brace ? spot.at + 1 : spot.end)}`, caret: spot.at + key.length + 2 };
}

export function leaveSearch(text: string, spot: SearchSpot, how: FieldSearchExit): { text: string; caret: number } {
  if (!spot.brace) return { text, caret: spot.at };
  if (how === "remove_brace" && text[spot.at] === "{") return { text: text.slice(0, spot.at) + text.slice(spot.at + 1), caret: spot.at };
  return { text, caret: spot.at + 1 };
}

// How the "{" field search hands control back to the text it was opened from.
export type FieldSearchExit = "keep_brace" | "remove_brace";

// Deleting the search text back to empty returns to the text, leaving the "{" that opened the search.
export function exitOnQueryChange(prev: string, next: string): FieldSearchExit | null {
  return prev !== "" && next === "" ? "keep_brace" : null;
}

// Backspace on an empty search deletes the "{" itself, as it would in the text; Escape just goes back.
export function exitOnKey(key: string, query: string): FieldSearchExit | null {
  if (key === "Backspace" && query === "") return "remove_brace";
  if (key === "Escape") return "keep_brace";
  return null;
}

// Where a "{" was just typed (its index), or null when the change was anything else. Typing over a selection counts:
// the text before the caret is unchanged, and the text after it is the old text after the selection. inputType is
// the browser's (a deletion never types a brace); without it, a shorter text whose brace was already there before
// the caret is a deletion too.
export function typedBrace(prev: string, next: string, caret: number, inputType?: string): number | null {
  const at = caret - 1;
  if (inputType?.startsWith("delete")) return null;
  if (at < 0 || next[at] !== "{" || next.length > prev.length + 1) return null;
  if (!inputType && next.length < prev.length && prev[at] === "{") return null;
  if (next.slice(0, at) !== prev.slice(0, at)) return null;
  const after = next.slice(caret);
  return prev.endsWith(after) && prev.length - after.length >= at ? at : null;
}
