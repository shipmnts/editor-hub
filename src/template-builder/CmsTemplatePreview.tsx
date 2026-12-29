import { useMemo, type ReactElement } from "react";
import { resolveRoot, type RootProps } from "./config";
import { PagedView } from "./paginate";
import { normalizeDesign } from "./grid";
import { EMPTY_PARTS, RenderContext, type RenderState } from "./render";
import { applyPrintOptions, buildIndex, exampleValues, optionDefaults } from "./values";
import { assetMap } from "./assets";
import { cleanDesign } from "./safe";
import type { CmsTemplatePreviewProps } from "./types";

// Paginated, read-only rendering of a design with values: the same pages as Preview pages in the builder.
export function CmsTemplatePreview({ value: saved, assets, values, variables, printOptions, pageParts, user, onPlan }: CmsTemplatePreviewProps): ReactElement {
  const value = useMemo(() => ({ ...saved, content: cleanDesign(normalizeDesign(saved.content)) }), [saved]);
  const root = resolveRoot(value.content.root.props as Partial<RootProps>);
  const state = useMemo<RenderState>(() => {
    const index = buildIndex(variables ?? [], [], root.print_options);
    const options = { ...optionDefaults(root.print_options), ...printOptions };
    const base = values ?? exampleValues(index);
    const withOptions = applyPrintOptions(base, root.print_options ?? [], options);
    return { mode: "values", values: withOptions, index, invalid: [], user, assets: assetMap(assets), parts: pageParts ? cleanDesign(pageParts) : EMPTY_PARTS, content: value.content.content, grouping: root.number_grouping };
  }, [values, variables, printOptions, pageParts, user, assets, value, root.print_options, root.number_grouping]);
  return (
    <RenderContext.Provider value={state}>
      <PagedView content={value.content.content} root={root} onPlan={onPlan} />
    </RenderContext.Provider>
  );
}
