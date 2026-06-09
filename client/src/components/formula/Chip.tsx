"use client";

import { useRef, useState } from "react";

interface ChipProps {
  kind: "var" | "fn";
  label: string;
  sub?: string;
  known: boolean;
  onOpen: (rect: DOMRect) => void;
  onRemove: () => void;
}

/**
 * A variable or function chip inside the FormulaEditor.
 * Clicking opens the swap menu; the × button removes the block.
 */
export function Chip({ kind, label, sub, known, onOpen, onRemove }: ChipProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const [hover, setHover] = useState(false);

  const palette =
    kind === "fn"
      ? {
          bg: "var(--color-background-success)",
          fg: "var(--pxl-text-success)",
          bd: "var(--color-green-green300)",
        }
      : known
        ? {
            bg: "var(--color-background-brand)",
            fg: "var(--pxl-text-brand)",
            bd: "var(--color-indigo-indigo300, #b4bef0)",
          }
        : {
            bg: "var(--color-background-danger)",
            fg: "var(--pxl-text-danger)",
            bd: "var(--color-red-red300)",
          };

  const title =
    kind === "fn"
      ? "Function — click to switch"
      : known
        ? "Variable — click to switch"
        : "Unknown variable — click to fix";

  return (
    <span
      ref={ref}
      className="ce-mono"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => {
        e.stopPropagation();
        if (ref.current) onOpen(ref.current.getBoundingClientRect());
      }}
      title={title}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        height: 24,
        padding: "0 4px 0 8px",
        background: palette.bg,
        color: palette.fg,
        border: `1px solid ${palette.bd}`,
        borderRadius: "var(--pxl-radius-sm)",
        fontSize: 12.5,
        fontWeight: 600,
        cursor: "pointer",
        userSelect: "none",
        whiteSpace: "nowrap",
      }}
    >
      {kind === "fn" ? (
        <span style={{ letterSpacing: "0.02em" }}>
          {label}
          <span style={{ opacity: 0.7, fontWeight: 500 }}>
            ({sub ?? "…"})
          </span>
        </span>
      ) : (
        label
      )}
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => {
          e.stopPropagation();
          onRemove();
        }}
        aria-label="Remove block"
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: 15,
          height: 15,
          border: "none",
          background: hover ? "rgba(0,0,0,0.08)" : "transparent",
          borderRadius: 3,
          cursor: "pointer",
          color: "inherit",
          padding: 0,
          opacity: hover ? 1 : 0.55,
        }}
      >
        <svg
          width="9"
          height="9"
          viewBox="0 0 14 14"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M1 1L13 13M13 1L1 13"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </button>
    </span>
  );
}
