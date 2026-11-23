import { useMemo, type ReactElement } from "react";
import { rootDefaults, type RootProps } from "./config";
import { PagedView } from "./paginate";
import { normalizeDesign } from "./grid";
import { EMPTY_PARTS, RenderContext, type RenderState } from "./render";
import { applyPrintOptions, buildIndex, exampleValues, optionDefaults } from "./values";
import type { CmsTemplatePreviewProps } from "./types";

// Paginated, read-only rendering of a design with values: the same pages as Preview pages in the builder.
export function CmsTemplatePreview({ value: saved, assets, values, variables, printOptions, pageParts, user, onPlan }: CmsTemplatePreviewProps): ReactElement {
  const value = useMemo(() => ({ ...saved, content: normalizeDesign(saved.content) }), [saved]);
  const root = { ...rootDefaults(), ...(value.content.root.props as Partial<RootProps>) } as RootProps;
  const state = useMemo<RenderState>(() => {
    const index = buildIndex(variables ?? [], [], root.print_options);
    const options = { ...optionDefaults(root.print_options), ...printOptions };
    const base = values ?? exampleValues(index);
    const withOptions = applyPrintOptions(base, root.print_options ?? [], options);
    return { mode: "values", values: withOptions, index, invalid: [], user, assets: Object.fromEntries((assets ?? []).map((a) => [a.id, a.url])), parts: pageParts ?? EMPTY_PARTS, content: value.content.content };
  }, [values, variables, printOptions, pageParts, user, assets, value, root.print_options]);
  return (
    <RenderContext.Provider value={state}>
      <PagedView content={value.content.content} root={root} onPlan={onPlan} />
    </RenderContext.Provider>
  );
}
