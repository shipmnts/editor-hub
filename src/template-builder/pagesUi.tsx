import { createContext, useContext, type ReactElement } from "react";
import { Toggle } from "./fields";
import type { Rules } from "./values";

// How many pages the design has (pages.ts), for the settings panel.
export const PageCountContext = createContext(1);

// "Apply to all pages" for Header, Footer and Letterhead. Off: tick the pages the block prints on.
export function PagesPicker({ rules, set }: { rules?: Rules; set: (rules: Rules) => void }): ReactElement {
  const count = useContext(PageCountContext);
  const pages = rules?.pages;
  const all = !pages;
  const toggle = (n: number, on: boolean) => {
    const next = on ? [...(pages ?? []), n].sort((a, b) => a - b) : (pages ?? []).filter((p) => p !== n);
    set({ ...rules, pages: next });
  };
  return (
    <div className="cms-pages-picker">
      <Toggle
        checked={all}
        label="Apply to all pages"
        onChange={(on) => {
          const { pages: _drop, ...rest } = rules ?? {};
          set(on ? rest : { ...rest, pages: Array.from({ length: count }, (_, i) => i + 1) });
        }}
      />
      {!all && (
        <>
          <div className="cms-pages-picker__list">
            {Array.from({ length: count }, (_, i) => i + 1).map((n) => (
              <Toggle key={n} checked={pages.includes(n)} label={`Page ${n}`} onChange={(on) => toggle(n, on)} />
            ))}
          </div>
          {!pages.length && <div className="cms-row__hint">No page ticked: it prints on none.</div>}
        </>
      )}
      <div className="cms-row__hint">
        Pages are the ones added with Add page. A page that runs long continues on the next sheet with the same setting.
      </div>
    </div>
  );
}
