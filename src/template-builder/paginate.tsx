import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { BAND_TYPES, Bands, PinnedLayer, PINNED_TYPES, StaticBlock, pageSize, themeVars, type RootProps } from "./config";
import { RenderContext, useRenderState, type RenderState, type TableSlice } from "./render";
import { annexed, annexWhenOverflowing, isRepeating, tableChunks, type TableProps } from "./table";
import { planPages, type PagerBlock, type PagerMeasures } from "./pager";
import type { CmsComponentData } from "./types";
import type { Rules } from "./values";
import { onDesignPage, pageCount, usesPageLists } from "./pages";
import { cssString } from "./selectors";

const PX_PER_MM = 96 / 25.4;
const CONT_TEXT_MM = 5;

type Placed = { c: CmsComponentData; slice?: TableSlice };
// designPage: the user's page (pages.ts) this printed page belongs to.
type Page = { items: Placed[]; designPage?: number };
// bodyEnd: the last page of the document itself; annexure pages follow it.
type Plan = { pages: Page[]; bodyEnd: number };

// The page plan as plain data (block ids instead of blocks), so a browser's measuring pass can be sent to the server
// renderer, which then prints exactly the same pages.
export type CmsPagePlan = { pages: { items: { id: string; slice?: TableSlice }[]; designPage?: number }[]; bodyEnd: number };

export const toPagePlan = (plan: Plan): CmsPagePlan => ({
  bodyEnd: plan.bodyEnd,
  pages: plan.pages.map((page) => ({
    ...(page.designPage ? { designPage: page.designPage } : {}),
    items: page.items.map((p) => (p.slice ? { id: String(p.c.props.id), slice: p.slice } : { id: String(p.c.props.id) })),
  })),
});

// Back to blocks; items whose block is no longer in the design are left out.
export function fromPagePlan(plan: CmsPagePlan, content: CmsComponentData[]): Plan {
  const byId = new Map(content.map((c) => [String(c.props.id), c]));
  return {
    bodyEnd: plan.bodyEnd,
    pages: plan.pages.map((page) => ({
      designPage: page.designPage,
      items: page.items.flatMap((it) => {
        const c = byId.get(it.id);
        return c ? [it.slice ? { c, slice: it.slice } : { c }] : [];
      }),
    })),
  };
}
const ANNEX_SLICE: TableSlice = { from: 0, to: Number.MAX_SAFE_INTEGER, continued: false, continues: false };

const printOn = (c: CmsComponentData) => ((c.props.rules || {}) as Rules).print_on ?? "once";
const placedByPager = (c: CmsComponentData) => PINNED_TYPES.includes(c.type) || BAND_TYPES.includes(c.type);
// An every-page block limited to some of the user's pages prints only on those.
const onDesign = (designPage?: number) => (c: CmsComponentData) => designPage === undefined || onDesignPage((c.props.rules || {}) as Rules, designPage);

// Bands can differ on the first and last page (e.g. a letterhead on page 1 only), so each case is measured.
const BAND_CASES = [
  { id: "first", page: 1, total: 2 },
  { id: "middle", page: 2, total: 3 },
  { id: "last", page: 2, total: 2 },
  { id: "single", page: 1, total: 1 },
] as const;

function Measure({
  content,
  root,
  onMeasured,
  onReflow,
}: {
  content: CmsComponentData[];
  root: RootProps;
  onMeasured: (el: HTMLDivElement) => void;
  // Called when images or fonts finish loading after the first measurement, so the pages are planned again.
  onReflow: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const state = useRenderState();
  const { width } = pageSize(root);
  const measureState = { ...state, printable_mm: width - root.margin_mm * 2, base_pt: root.base_pt };
  useLayoutEffect(() => {
    if (ref.current) onMeasured(ref.current);
  });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let live = true;
    const reflow = () => live && onReflow();
    const pending = Array.from(el.querySelectorAll("img")).filter((img) => !img.complete);
    pending.forEach((img) => {
      img.addEventListener("load", reflow, { once: true });
      img.addEventListener("error", reflow, { once: true });
    });
    const fonts = (el.ownerDocument as Document & { fonts?: FontFaceSet }).fonts;
    if (fonts && fonts.status !== "loaded") void fonts.ready.then(reflow);
    return () => {
      live = false;
      pending.forEach((img) => {
        img.removeEventListener("load", reflow);
        img.removeEventListener("error", reflow);
      });
    };
  });
  return (
    <div ref={ref} className="cms-measure" aria-hidden="true" style={{ width: `${width - root.margin_mm * 2}mm`, fontSize: `${root.base_pt}pt`, fontFamily: root.font || undefined, ...themeVars(root) }}>
      {BAND_CASES.map((b) => (
        <RenderContext.Provider key={b.id} value={{ ...state, page: { number: b.page, total: b.total } }}>
          <div data-m={`bands-${b.id}`}>
            <Bands content={content} kind="Header" page={b.page} total={b.total} />
            <Bands content={content} kind="Footer" page={b.page} total={b.total} />
          </div>
          {/* Bands limited to some pages: measured for each of the user's pages. */}
          {usesPageLists(content) &&
            Array.from({ length: pageCount(content) }, (_, k) => (
              <RenderContext.Provider key={k} value={{ ...state, page: { number: b.page, total: b.total, design: k + 1 } }}>
                <div data-m={`bands-${b.id}-p${k + 1}`}>
                  <Bands content={content} kind="Header" page={b.page} total={b.total} designPage={k + 1} />
                  <Bands content={content} kind="Footer" page={b.page} total={b.total} designPage={k + 1} />
                </div>
              </RenderContext.Provider>
            ))}
        </RenderContext.Provider>
      ))}
      {content.map((c) => {
        const tp = c.type === "Table" ? (c.props as unknown as TableProps) : null;
        const chunks = tp ? tableChunks(tp, measureState).length : 1;
        if (tp && chunks > 1)
          // A too-wide table that splits: each column part is measured on its own.
          return (
            <div key={c.props.id}>
              {Array.from({ length: chunks }, (_, k) => (
                <div key={k} data-m={`${c.props.id}#${k}`}>
                  <Item placed={{ c, slice: { ...ANNEX_SLICE, chunk: k } }} />
                </div>
              ))}
            </div>
          );
        if (!tp || !(annexed(tp, state) || annexWhenOverflowing(tp, state)))
          return (
            <div key={c.props.id} data-m={c.props.id}>
              <StaticBlock component={c} />
            </div>
          );
        // A table that may go to an annexure: as it prints in place, as the annexure, and as the note.
        return (
          <div key={c.props.id}>
            <div data-m={c.props.id}>
              <StaticBlock component={c} />
            </div>
            <div data-m={`${c.props.id}:annex`}>
              <Item placed={{ c, slice: { ...ANNEX_SLICE, annex: { letter: "A", role: "annex", first: true } } }} />
            </div>
            <div data-m={`${c.props.id}:note`}>
              <Item placed={{ c, slice: { ...ANNEX_SLICE, annex: { letter: "A", role: "note" } } }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

// Reads the measuring box: block heights, the rows of each table, and how many column parts a too-wide table has.
function domMeasures(el: HTMLDivElement): PagerMeasures {
  const box = (key: string) => el.querySelector(`[data-m="${cssString(key)}"]`) as HTMLElement | null;
  return {
    height: (key) => box(key)?.getBoundingClientRect().height ?? 0,
    parts: (id) => el.querySelectorAll(`[data-m^="${cssString(id)}#"]`).length,
    table: (key) => {
      const b = box(key);
      if (!b) return null;
      const rows = Array.from(b.querySelectorAll<HTMLElement>("tbody > tr[data-row]")).map((r) => ({
        h: r.getBoundingClientRect().height,
        item: r.dataset.item === "1",
        keep: r.dataset.keep === "1",
        group: r.classList.contains("cms-table__group"),
      }));
      return { head: (b.querySelector("thead") as HTMLElement | null)?.getBoundingClientRect().height ?? 0, rows };
    },
  };
}

function makePlan(el: HTMLDivElement, content: CmsComponentData[], root: RootProps, state: RenderState): Plan {
  const { height } = pageSize(root);
  const flow = content.filter((c) => !placedByPager(c));
  const blocks: PagerBlock[] = flow.map((c) => {
    const tp = c.type === "Table" ? (c.props as unknown as TableProps) : null;
    return {
      id: String(c.props.id),
      type: c.type,
      printOn: printOn(c),
      ...(((c.props.rules || {}) as Rules).pages ? { pages: ((c.props.rules || {}) as Rules).pages } : {}),
      ...(tp
        ? {
            table: {
              annexed: annexed(tp, state),
              annexWhenOverflowing: annexWhenOverflowing(tp, state),
              keepFirst: tp.annexure?.keep_first,
              maxItems: tp.annexure?.max_items,
              maxFirstPage: tp.max_first_page,
              keepTogether: tp.style?.keep_together,
              repeatHeader: tp.repeat_header,
              repeating: isRepeating(tp),
              keepRows: tp.keep_rows,
            },
          }
        : {}),
    };
  });
  const plan = planPages(
    {
      usable: (height - root.margin_mm * 2) * PX_PER_MM,
      minLeft: (root.min_left_mm || 0) * PX_PER_MM,
      contText: CONT_TEXT_MM * PX_PER_MM,
      blocks,
      pagedBands: usesPageLists(content),
    },
    domMeasures(el)
  );
  return {
    bodyEnd: plan.bodyEnd,
    pages: plan.pages.map((p) => ({
      designPage: p.designPage,
      items: p.items.map((it) => (it.slice ? { c: flow[it.index], slice: it.slice } : { c: flow[it.index] })),
    })),
  };
}

function Item({ placed }: { placed: Placed }) {
  const state = useRenderState();
  if (!placed.slice) return <StaticBlock component={placed.c} />;
  return (
    <RenderContext.Provider value={{ ...state, slices: { ...state.slices, [placed.c.props.id]: placed.slice } }}>
      <StaticBlock component={placed.c} />
    </RenderContext.Provider>
  );
}

const PICTURE_WAIT_MS = 10_000;

export function PagedView({
  content,
  root,
  onReady,
  onPlan,
  requestId = 0,
}: {
  content: CmsComponentData[];
  root: RootProps;
  onReady?: (el: HTMLDivElement) => void;
  // Changing it asks for onReady again once the pages are laid out (Test PDF / Word on an open preview).
  requestId?: number;
  // The measured pages as data, e.g. to send with a print request so the server prints the same pages.
  onPlan?: (plan: CmsPagePlan) => void;
}): ReactElement {
  const state = useRenderState();
  const [plan, setPlan] = useState<Plan | null>(null);
  // Bumped when images or fonts in the measuring box finish loading: their sizes change the plan.
  const [reflows, setReflows] = useState(0);
  const signature = useMemo(() => JSON.stringify(content) + JSON.stringify(root) + reflows, [content, root, reflows]);
  const measured = useRef<string>("");
  const stateRef = useRef(state);
  if (stateRef.current !== state) {
    stateRef.current = state;
    measured.current = "";
  }
  const onMeasured = (el: HTMLDivElement) => {
    if (measured.current === signature) return;
    measured.current = signature;
    const next = makePlan(el, content, root, stateRef.current);
    setPlan(next);
    onPlan?.(toPagePlan(next));
  };
  const pagesRef = useRef<HTMLDivElement>(null);
  const latestOnReady = useRef(onReady);
  latestOnReady.current = onReady;
  const waiting = useRef<{ id: number; until: number } | null>(null);
  useLayoutEffect(() => {
    const ready = () => pagesRef.current && latestOnReady.current?.(pagesRef.current);
    if (!plan || !pagesRef.current || !onReady) return;
    if (measureSettled(pagesRef.current)) {
      ready();
      return;
    }
    // A plan made while pictures or fonts are still loading is not handed out: their loading plans the pages again,
    // and this runs once more with that plan. A picture that never answers holds a request up only this long.
    if (waiting.current?.id !== requestId) waiting.current = { id: requestId, until: Date.now() + PICTURE_WAIT_MS };
    const timer = setTimeout(ready, Math.max(0, waiting.current.until - Date.now()));
    return () => clearTimeout(timer);
  }, [plan, requestId]);
  const { width } = pageSize(root);
  return (
    <div className="cms-pages" ref={pagesRef}>
      <RenderContext.Provider value={{ ...state, paginated: true, page: { number: 1, total: 1 }, printable_mm: width - root.margin_mm * 2, base_pt: root.base_pt }}>
        <Measure content={content} root={root} onMeasured={onMeasured} onReflow={() => setReflows((n) => n + 1)} />
      </RenderContext.Provider>
      {plan && <PlanPages content={content} root={root} plan={plan} />}
    </div>
  );
}

// True when the measuring box has no picture still loading and the page's fonts are loaded.
export function measureSettled(el: HTMLElement): boolean {
  const box = el.querySelector(".cms-measure");
  if (box && Array.from(box.querySelectorAll("img")).some((img) => !img.complete)) return false;
  const fonts = (el.ownerDocument as Document & { fonts?: FontFaceSet }).fonts;
  return !fonts || fonts.status === "loaded";
}

// The pages of a plan: bands, "every page" blocks and the planned items of each page.
export function PlanPages({ content, root, plan }: { content: CmsComponentData[]; root: RootProps; plan: Plan }): ReactElement {
  const state = useRenderState();
  const { width, height } = pageSize(root);
  const every = content.filter((c) => printOn(c) === "every" && !placedByPager(c));
  const notFirst = content.filter((c) => printOn(c) === "not_first" && !placedByPager(c));
  const last = content.filter((c) => printOn(c) === "last" && !placedByPager(c));
  const total = plan.pages.length;
  return (
    <>
      {plan.pages.map((page, i) => (
        <RenderContext.Provider key={i} value={{ ...state, paginated: true, page: { number: i + 1, total, design: page.designPage }, printable_mm: width - root.margin_mm * 2, base_pt: root.base_pt }}>
          <div
            className="cms-page cms-page--paged"
            style={{ width: `${width}mm`, height: `${height}mm`, padding: `${root.margin_mm}mm`, fontSize: `${root.base_pt}pt`, fontFamily: root.font || undefined, ...themeVars(root) }}
          >
            <PinnedLayer content={content.filter((c) => c.type === "Watermark")} page={i + 1} total={total} />
            <Bands content={content} kind="Header" page={i + 1} total={total} designPage={page.designPage} />
            {every.filter(onDesign(page.designPage)).map((c) => (
              <StaticBlock key={c.props.id} component={c} />
            ))}
            {i > 0 &&
              notFirst.filter(onDesign(page.designPage)).map((c) => (
                <StaticBlock key={c.props.id} component={c} />
              ))}
            <div className="cms-page__body">
              {page.items.map((placed, j) => (
                <Item key={`${placed.c.props.id}-${j}`} placed={placed} />
              ))}
            </div>
            {i === (plan.bodyEnd ?? total - 1) &&
              last.map((c) => (
                <StaticBlock key={c.props.id} component={c} />
              ))}
            <div className="cms-page__foot">
              <Bands content={content} kind="Footer" page={i + 1} total={total} designPage={page.designPage} />
            </div>
            <PinnedLayer content={content.filter((c) => c.type === "Stamp" || c.type === "MarginText")} page={i + 1} total={total} />
          </div>
        </RenderContext.Provider>
      ))}
    </>
  );
}

export type { RenderState };
