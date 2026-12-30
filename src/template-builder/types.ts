import type { CmsPagePlan } from "./paginate";
import type { CmsAsset, CmsAssetSource } from "./assets";
import type { ComponentType, ReactNode } from "react";

export type CmsComponentData = {
  type: string;
  props: Record<string, unknown> & { id: string };
};

// Mirrors Puck's Data shape without exposing Puck's types, so consumers need no @puckeditor/core install.
export type CmsDesignContent = {
  root: { props?: Record<string, unknown> };
  content: CmsComponentData[];
  zones?: Record<string, CmsComponentData[]>;
};

export type CmsDesign = {
  engine: "puck";
  engine_version: string;
  // See SCHEMA_VERSION in version.ts.
  schema_version?: number;
  content: CmsDesignContent;
};

export type CmsVariableType =
  | "text"
  | "multiline"
  | "html"
  | "number"
  | "amount"
  | "currency"
  | "percentage"
  | "date"
  | "datetime"
  | "boolean"
  | "image_url"
  | "list";

export type CmsVariable = {
  key: string;
  label: string;
  type: CmsVariableType;
  group?: string;
  aliases?: string[];
  example?: unknown;
  currency_key?: string;
  unit_key?: string;
  status?: "always" | "sometimes" | "not_applicable";
  fill_rate?: number;
  // Where the value comes from: the record, typed at print time, calculated, or another system.
  origin?: "record" | "print_form" | "calculated" | "external";
  // Permission a user needs to see the value; without it the value prints as hidden, masked or blank.
  permission?: string;
  // Facts the variable needs, e.g. { freight_type: ["air"] }. With the template's filter facts it decides whether
  // the variable can apply to the template at all.
  applies_to?: Record<string, string[]>;
  fields?: CmsVariable[];
};

export type CmsVariableGroup = { id: string; label: string; variables: CmsVariable[]; hidden_count?: number };

export type CmsSampleRecord = { id: string; label: string; sublabel?: string };

// Scalar key → raw value; list key → array of item values keyed by the item fields' keys.
export type CmsValues = Record<string, unknown>;

export type CmsExample = { id: string; label: string; design: CmsDesign };

export type CmsPreviewUser = { id: string; name: string; permissions: string[] };


export type CmsPagePart = { id: string; label: string; content: CmsComponentData[]; height_mm: number };

// Letterhead lines filled from the company or branch: text with {field} tokens, plus the logo field.
export type CmsLetterheadPreset = {
  logo_key?: string;
  name: string;
  address: string;
  tax?: string;
  phone?: string;
  show?: Partial<Record<"name" | "address" | "tax" | "phone", boolean>>;
};

export type CmsPrintOptionType = "yes_no" | "text" | "select" | "record_picker" | "type_quantity" | "table_input" | "letter_head" | "landscape";

export type CmsPrintOption = {
  id: string;
  label: string;
  type: CmsPrintOptionType;
  default?: unknown;
  options?: string[];
  // record_picker: the list whose items ops pick at print time.
  source?: string;
  // table_input: the columns ops fill in at print time.
  columns?: string[];
  required?: boolean;
  // text: ops type several lines (an address block); the value prints with its line breaks.
  multiline?: boolean;
  // Options with the same group are shown together when ops print (legacy print templates' group_name).
  group?: string;
  // A short explanation shown next to the option when ops print (legacy print templates' info).
  help?: string;
};

export type CmsVariablesUsedMeta = { variablesUsed: string[]; assetIds: string[] };

export type CmsBuilderMode = "template" | "header" | "footer";

export type CmsButtonProps = {
  children?: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  kind?: "default" | "primary" | "link" | "text";
  size?: "small" | "middle";
  // The button shows the current state, e.g. Page setup while nothing is selected.
  active?: boolean;
  danger?: boolean;
  title?: string;
  "aria-label"?: string;
  // Layout classes set by the builder; hosts put them on the button's root element.
  className?: string;
};

export type CmsSelectOption = { value: string; label: string };
export type CmsSelectOptionGroup = { label: string; options: CmsSelectOption[] };

export type CmsSelectProps = {
  value: string;
  options: (CmsSelectOption | CmsSelectOptionGroup)[];
  onChange: (value: string) => void;
  disabled?: boolean;
  // Shown instead of the "" option's label while the value is "", by hosts that can show one.
  placeholder?: string;
  searchable?: boolean;
  width?: number | string;
  className?: string;
  "aria-label"?: string;
};

// Hosts pass their own Button and Select (e.g. pixel-hub) so the builder matches the app around it.
export type CmsUi = {
  Button?: ComponentType<CmsButtonProps>;
  Select?: ComponentType<CmsSelectProps>;
};

export type CmsTemplateBuilderProps = {
  // Read once when the builder mounts; give the builder a new `key` to load a different template.
  value: CmsDesign;
  onChange: (next: CmsDesign, meta: CmsVariablesUsedMeta) => void;
  variables: CmsVariableGroup[];
  systemVariables?: CmsVariable[];
  sampleRecords?: (query: string) => Promise<CmsSampleRecord[]>;
  // Uploaded images (logos, stamps). Without it, images come from a link or a field only.
  assets?: CmsAssetSource;
  recordValues?: (recordId: string, paths: string[], printOptions: Record<string, unknown>) => Promise<CmsValues>;
  previewUsers?: CmsPreviewUser[];
  pageParts?: { headers: CmsPagePart[]; footers: CmsPagePart[] };
  letterheads?: { company?: CmsLetterheadPreset; branch?: CmsLetterheadPreset };
  mode?: CmsBuilderMode;
  examples?: CmsExample[];
  onTestRender?: (format: "pdf" | "word") => void;
  readOnly?: boolean;
  invalidVariables?: string[];
  // What the template's filters allow, e.g. { freight_type: ["ocean"], trade_type: ["import"] }; a fact that is
  // missing or empty allows everything.
  filterFacts?: Record<string, string[]>;
  // Currency codes offered under Convert currency; a common set without it. Converting reads the rates from the record:
  // company.exchange_rates, a list of { "rate.currency", "rate.to_base" }, and company.default_currency, their base.
  currencies?: string[];
  height?: string;
  ui?: CmsUi;
};

export type CmsTemplatePreviewProps = {
  value: CmsDesign;
  // The uploaded images the design uses (assetIds from onChange).
  assets?: CmsAsset[];
  values?: CmsValues;
  variables?: CmsVariableGroup[];
  printOptions?: Record<string, unknown>;
  pageParts?: { headers: CmsPagePart[]; footers: CmsPagePart[] };
  // Without a user, fields and blocks that need a permission are hidden.
  user?: CmsPreviewUser;
  // Called with the measured pages; pass it to the server's renderHtml (plan) to print the same pages.
  onPlan?: (plan: CmsPagePlan) => void;
};
