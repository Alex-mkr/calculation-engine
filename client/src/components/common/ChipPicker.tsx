"use client";

import { Icon } from "@/ds";

interface ChipPickerProps {
  options: string[];
  selected: string[];
  onToggle: (value: string) => void;
  emptyHint?: string;
}

export function ChipPicker({
  options,
  selected,
  onToggle,
  emptyHint = "No options",
}: ChipPickerProps) {
  if (!options || options.length === 0) {
    return (
      <span
        className="pxl-body-sm"
        style={{ color: "var(--pxl-text-placeholder)" }}
      >
        {emptyHint}
      </span>
    );
  }
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
      {options.map((o) => {
        const on = selected.includes(o);
        return (
          <button
            key={o}
            type="button"
            onClick={() => onToggle(o)}
            className="ce-mono"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              padding: "4px 10px",
              fontSize: 12.5,
              borderRadius: "var(--pxl-radius-full)",
              cursor: "pointer",
              fontWeight: 500,
              border: `1px solid ${on ? "var(--color-indigo-indigo300, #b4bef0)" : "var(--pxl-border-default)"}`,
              background: on
                ? "var(--color-background-brand)"
                : "var(--pxl-surface-card)",
              color: on ? "var(--pxl-text-brand)" : "var(--pxl-text-secondary)",
              transition:
                "all var(--pxl-duration-fast) var(--pxl-ease-standard)",
            }}
          >
            {on && <Icon name="check" size={13} />}
            {o}
          </button>
        );
      })}
    </div>
  );
}
