"use client";

interface SegmentedOption {
  value: string;
  label: string;
}

interface SegmentedProps {
  options: SegmentedOption[];
  value: string;
  onChange: (value: string) => void;
  size?: "sm" | "md";
}

export function Segmented({ options, value, onChange, size = "md" }: SegmentedProps) {
  const h = size === "sm" ? 28 : 34;
  return (
    <div
      style={{
        display: "inline-flex",
        padding: 2,
        gap: 2,
        background: "var(--pxl-surface-subtle)",
        borderRadius: "var(--pxl-radius-md)",
        border: "1px solid var(--pxl-border-default)",
      }}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            style={{
              height: h,
              padding: "0 12px",
              border: "none",
              cursor: "pointer",
              borderRadius: "var(--pxl-radius-sm)",
              background: active ? "var(--pxl-surface-card)" : "transparent",
              boxShadow: active ? "var(--pxl-shadow-xs)" : "none",
              color: active
                ? "var(--pxl-text-default)"
                : "var(--pxl-text-secondary)",
              fontFamily: "var(--pxl-font-family)",
              fontSize: 13,
              fontWeight: 600,
              transition:
                "all var(--pxl-duration-fast) var(--pxl-ease-standard)",
            }}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
