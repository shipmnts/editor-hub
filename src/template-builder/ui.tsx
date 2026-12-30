import { createContext, useContext, type ComponentType } from "react";
import type { CmsButtonProps, CmsSelectOption, CmsSelectOptionGroup, CmsSelectProps, CmsUi } from "./types";

const isGroup = (o: CmsSelectOption | CmsSelectOptionGroup): o is CmsSelectOptionGroup => "options" in o;

function NativeButton({ children, onClick, disabled, kind = "default", size, active, danger, title, "aria-label": ariaLabel }: CmsButtonProps) {
  const className =
    kind === "link"
      ? `cms-link${danger ? " cms-link--danger" : ""}`
      : kind === "text"
        ? "cms-icon-btn"
        : `cms-btn${size === "small" ? " cms-btn--sm" : ""}${active || kind === "primary" ? " is-on" : ""}`;
  return (
    <button type="button" className={className} disabled={disabled} title={title} aria-label={ariaLabel} onClick={onClick}>
      {children}
    </button>
  );
}

function NativeSelect({ value, options, onChange, disabled, width, className, "aria-label": ariaLabel }: CmsSelectProps) {
  const option = (o: CmsSelectOption) => (
    <option key={o.value} value={o.value}>
      {o.label}
    </option>
  );
  return (
    <select
      className={`cms-input${className ? ` ${className}` : ""}`}
      style={width !== undefined ? { width } : undefined}
      value={value}
      disabled={disabled}
      aria-label={ariaLabel}
      onChange={(e) => onChange(e.target.value)}
    >
      {options.map((o) =>
        isGroup(o) ? (
          <optgroup key={o.label} label={o.label}>
            {o.options.map(option)}
          </optgroup>
        ) : (
          option(o)
        )
      )}
    </select>
  );
}

type UiState = { Button: ComponentType<CmsButtonProps>; Select: ComponentType<CmsSelectProps>; hostSelect: boolean };

// The builder's flex rows size icon and link buttons by these classes, whatever the host renders.
function withLayout(Host: ComponentType<CmsButtonProps>): ComponentType<CmsButtonProps> {
  return function HostButton(props: CmsButtonProps) {
    const layout = props.kind === "text" || props.kind === "link" ? `cms-act--${props.kind}` : "";
    return <Host {...props} className={[layout, props.className].filter(Boolean).join(" ") || undefined} />;
  };
}

export const uiState = (ui?: CmsUi): UiState => ({
  Button: ui?.Button ? withLayout(ui.Button) : NativeButton,
  Select: ui?.Select ?? NativeSelect,
  hostSelect: !!ui?.Select,
});

export const UiContext = createContext<UiState>(uiState());

export const useUi = () => useContext(UiContext);
