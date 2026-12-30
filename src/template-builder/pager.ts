// The page planner: where each page ends, from measured heights only. No DOM and no run-time imports, so it is
// unit-tested on recorded heights (paginate.tsx measures them in the browser).
import type { TableSlice } from "./render";

export type PagerRow = { h: number; item?: boolean; keep?: boolean; group?: boolean };
export type PagerTable = { head: number; rows: PagerRow[] };

// Heights in px. Keys: a block id; `${id}#k` a column part; `${id}:annex` the full table measured for an annexure;
// `${id}:note` its in-place note; `bands-first` / `bands-middle` / `bands-last` / `bands-single` the bands' height.
export type PagerMeasures = {
  height: (key: string) => number;
  parts: (id: string) => number;
  table: (key: string) => PagerTable | null;
};

export type PagerTableOptions = {
  // The list is long enough to go to the annexure ("more than N items"), or it goes there when it does not fit.
  annexed: boolean;
  annexWhenOverflowing: boolean;
  keepFirst?: boolean;
  maxItems?: number;
  maxFirstPage?: number;
  keepTogether?: boolean;
  repeatHeader?: boolean;
  // A repeating table prints a continuation line on pages after the first.
  repeating: boolean;
  keepRows?: number;
};

// pages: the user's pages an every-page block prints on (pages.ts); absent = all.
export type PagerBlock = { id: string; type: string; printOn: string; pages?: number[]; table?: PagerTableOptions };

export type PagerInput = {
  usable: number; // px between the page margins
  minLeft: number; // px: start a new page when less is left than this
  contText: number; // px of the continuation line of a repeating table
  blocks: PagerBlock[]; // the flow blocks (no bands or pinned items), in page order
  // Bands are limited to some pages: their heights are measured per page as `bands-<case>-p<page>`.
  pagedBands?: boolean;
};

export type PagerItem = { index: number; slice?: TableSlice };
// designPage: the user's page (1-based, counted by Page breaks) the printed page belongs to.
export type PagerPlan = { pages: { items: PagerItem[]; designPage: number }[]; bodyEnd: number };

const WHOLE: TableSlice = { from: 0, to: Number.MAX_SAFE_INTEGER, continued: false, continues: false };

// A … Z, AA, AB …: annexures and table columns.
export const letterAt = (i: number) => (i < 26 ? String.fromCharCode(65 + i) : `${String.fromCharCode(64 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`);

const bandCase = (index: number, total: number) => (total === 1 ? "single" : index === 0 ? "first" : index === total - 1 ? "last" : "middle");

export function planPages(input: PagerInput, m: PagerMeasures): PagerPlan {
  const { usable, minLeft, contText, blocks, pagedBands } = input;
  const h = m.height;
  const bands = (id: string, designPage: number) => h(pagedBands ? `bands-${id}-p${designPage}` : `bands-${id}`);
  const indexed = blocks.map((b, index) => ({ ...b, index }));
  const every = indexed.filter((b) => b.printOn === "every");
  const notFirst = indexed.filter((b) => b.printOn === "not_first");
  const last = indexed.filter((b) => b.printOn === "last");
  const body = indexed.filter((b) => b.printOn === "once" || b.printOn === "first");
  const sum = (list: { id: string }[]) => list.reduce((s, b) => s + h(b.id), 0);
  const onDesign = (designPage: number) => (b: PagerBlock) => !b.pages || b.pages.includes(designPage);
  // Until the content runs out, a page is the first or a middle one; the last page is checked at the end.
  const capacity = (pageIndex: number, designPage: number) =>
    usable -
    bands(pageIndex === 0 ? "first" : "middle", designPage) -
    sum(every.filter(onDesign(designPage))) -
    (pageIndex > 0 ? sum(notFirst.filter(onDesign(designPage))) : 0);

  let designPage = 1;
  const pages: { items: PagerItem[]; designPage: number }[] = [{ items: [], designPage }];
  let left = capacity(0, designPage);
  const current = () => pages[pages.length - 1];
  const newPage = () => {
    pages.push({ items: [], designPage });
    left = capacity(pages.length - 1, designPage);
  };
  // A block that is never split: on this page if it fits, otherwise on the next one.
  const placeWhole = (item: PagerItem, height: number) => {
    if (current().items.length && height > left) newPage();
    current().items.push(item);
    left -= height;
  };

  const annexes: { b: PagerBlock & { index: number }; letter: string; from: number }[] = [];
  body.forEach((b) => {
    if (b.type === "PageBreak") {
      designPage += 1;
      newPage();
      return;
    }
    if (current().items.length && minLeft && left < minLeft) newPage();
    const t = b.table;
    // A too-wide table set to split: each column part prints in turn, the later ones from a new page.
    const parts = t ? m.parts(b.id) : 0;
    if (parts > 1) {
      for (let k = 0; k < parts; k++) {
        if (k > 0) newPage();
        placeTable(b, undefined, 0, k);
      }
      return;
    }
    const overflows = !!t && t.annexWhenOverflowing && h(b.id) > left;
    if (t && (t.annexed || overflows)) {
      const letter = letterAt(annexes.length);
      const measured = m.table(b.id);
      const rows = measured?.rows ?? [];
      const head = measured?.head ?? 0;
      const note = h(`${b.id}:note`);
      // "Keep the first items here": rows up to the first row of item number maxItems + 1, or, when the table goes
      // to the annexure because it doesn't fit, the whole items that fit above the note.
      const starts = rows.map((r, i) => (r.item ? i : -1)).filter((i) => i >= 0);
      let cut = -1;
      if (t.keepFirst && overflows) {
        let room = left - head - note;
        let fit = 0;
        rows.forEach((r, i) => {
          room -= r.h;
          if (room >= 0) fit = i + 1;
        });
        cut = [...starts].reverse().find((s) => s > 0 && s <= fit) ?? -1;
      } else if (t.keepFirst) cut = starts[Math.max(0, t.maxItems ?? 0)] ?? -1;
      const inPlace = (to: number) => head + rows.slice(0, to).reduce((s, r) => s + r.h, 0) + note;
      // Items kept in place are never split, so those that do not fit the page they print on go to the annexure too.
      if (cut > 0) {
        const room = current().items.length && inPlace(cut) > left ? capacity(pages.length, designPage) : left;
        if (inPlace(cut) > room) cut = [...starts].reverse().find((s) => s > 0 && s < cut && inPlace(s) <= room) ?? -1;
      }
      if (cut > 0) {
        annexes.push({ b, letter, from: cut });
        placeWhole({ index: b.index, slice: { from: 0, to: cut, continued: false, continues: false, annex: { letter, role: "in_place" } } }, inPlace(cut));
        return;
      }
      annexes.push({ b, letter, from: 0 });
      placeWhole({ index: b.index, slice: { ...WHOLE, annex: { letter, role: "note" } } }, note);
      return;
    }
    if (!t) {
      placeWhole({ index: b.index }, h(b.id));
      return;
    }
    placeTable(b);
  });
  const lastIndex = pages.length - 1;
  const lastBands =
    bands(bandCase(lastIndex, pages.length + (annexes.length ? 1 : 0)), designPage) - bands(lastIndex === 0 ? "first" : "middle", designPage);
  const lastRoom = sum(last) + Math.max(0, lastBands);
  // Nothing to place needs no page, also when an over-long block left the page over-full (left below 0).
  if (lastRoom > 0 && lastRoom > left + 0.5) newPage();
  const bodyEnd = pages.length - 1;
  // Each annexure starts on a new page after the document, with its heading, and runs on like any long table.
  annexes.forEach(({ b, letter, from }) => {
    newPage();
    placeTable(b, letter, from);
  });
  // The annexures were placed with middle-page room, but the final page prints the last-page bands: when they do not
  // fit under the last annexure rows, the bands get a page of their own.
  const annexBands = bands("last", designPage) - bands("middle", designPage);
  if (annexes.length && annexBands > 0 && annexBands > left + 0.5) newPage();
  return { pages, bodyEnd };

  // Places a table, split between rows across pages. letterAtOf: as an annexure (its own measured box);
  // chunk: one column part of a too-wide table.
  function placeTable(b: PagerBlock & { index: number }, letterAtOf?: string, startRow = 0, chunk?: number) {
    const key = chunk !== undefined ? `${b.id}#${chunk}` : letterAtOf ? `${b.id}:annex` : b.id;
    const full = h(key);
    const t = b.table!;
    const measured = m.table(key);
    const rows = measured?.rows ?? [];
    const maxFirst = !letterAtOf && t.maxFirstPage && t.maxFirstPage > 0 && rows.length > t.maxFirstPage ? t.maxFirstPage : 0;
    const annex = (first: boolean) => ({
      ...(letterAtOf ? { annex: { letter: letterAtOf, role: "annex" as const, first } } : {}),
      ...(chunk !== undefined ? { chunk } : {}),
    });
    // From startRow: an annexure whose first items print in place starts after them.
    const whole = (): PagerItem =>
      letterAtOf || chunk !== undefined || startRow ? { index: b.index, slice: { ...WHOLE, from: startRow, ...annex(true) } } : { index: b.index };
    const wholeHeight = full - rows.slice(0, startRow).reduce((s, r) => s + r.h, 0);
    if (!startRow && !maxFirst && (full <= left || (!current().items.length && full <= capacity(pages.length - 1, designPage)))) {
      current().items.push(whole());
      left -= full;
      return;
    }
    if (!rows.length || t.keepTogether) {
      if (current().items.length) newPage();
      current().items.push(whole());
      left -= wholeHeight;
      return;
    }
    const head = measured?.head ?? 0;
    const heights = rows.map((r) => r.h);
    // A group heading, or an item with sub-items merged beside it, never ends a page.
    const isGroup = rows.map((r) => !!(r.group || r.keep));
    // Group headings do not count towards "most rows on the first page".
    const isHeading = rows.map((r) => !!r.group);
    const extra = full - head - heights.reduce((s, x) => s + x, 0);
    // The height of the kept-together run of rows (not group headings) that row i belongs to, its last row included.
    const keptRunHeight = (i: number) => {
      let start = i;
      while (start > 0 && isGroup[start - 1] && !isHeading[start - 1]) start--;
      let end = i;
      while (end < heights.length - 1 && isGroup[end] && !isHeading[end]) end++;
      return heights.slice(start, end + 1).reduce((s, x) => s + x, 0);
    };
    const cont = t.repeating ? contText : 0;
    const keepN = Math.max(1, Math.floor(t.keepRows ?? 1));
    let from = startRow;
    while (from < heights.length) {
      const continued = from > 0;
      let room = left - extra - (continued && t.repeatHeader ? head : continued ? 0 : head) - (continued ? cont : 0);
      let to = from;
      let counted = 0;
      while (to < heights.length && (continued || !maxFirst || counted < maxFirst || isHeading[to]) && heights[to] <= room - (to + 1 < heights.length ? cont : 0)) {
        if (!isHeading[to]) counted++;
        room -= heights[to];
        to++;
      }
      // A group heading never ends a page: it moves to the next page with its first row. So does an item with
      // sub-items merged beside it, unless it is longer than a third of a page: it then splits, and the next page
      // prints its merged cells again (as a browser splits a long merged cell).
      const unorphan = () => {
        while (to < heights.length && to - 1 >= from && isGroup[to - 1]) {
          if (!isHeading[to - 1] && keptRunHeight(to - 1) > capacity(pages.length - 1, designPage) / 3) break;
          to--;
          room += heights[to];
        }
      };
      unorphan();
      // "Keep at least N rows together": too few rows at the bottom of a page move on with the rest, and too few
      // left for the next page pull rows over from this one.
      if (keepN > 1 && to < heights.length && to > from) {
        if (to - from < keepN) {
          if (current().items.length) to = from;
        } else if (heights.length - to < keepN) {
          const back = Math.max(from + keepN, heights.length - keepN);
          while (to > back) {
            to--;
            room += heights[to];
          }
          unorphan();
        }
      }
      if (to === from) {
        if (current().items.length) {
          newPage();
          continue;
        }
        // A row taller than a page leaves no room after it.
        room -= heights[from];
        to = from + 1;
      }
      current().items.push({ index: b.index, slice: { from, to, continued, continues: to < heights.length, ...annex(from === startRow) } });
      if (to < heights.length) newPage();
      else left = room;
      from = to;
    }
  }
}
