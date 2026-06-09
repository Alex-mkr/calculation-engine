"use client";

import type { ReactNode, MouseEventHandler } from "react";

interface KeywordPillProps {
  children: ReactNode;
  active?: boolean;
  onClick?: MouseEventHandler<HTMLButtonElement>;
}

export function KeywordPill({ children, active = false, onClick }: KeywordPillProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="ce-mono"
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "3px 8px",
        fontSize: 12,
        fontWeight: 600,
        borderRadius: "var(--pxl-radius-sm)",
        border: `1px solid ${active ? "var(--pxl-border-focused)" : "var(--pxl-border-default)"}`,
        background: active
          ? "var(--color-background-brand)"
          : "var(--pxl-surface-subtle)",
        color: active ? "var(--pxl-text-brand)" : "var(--pxl-text-secondary)",
        cursor: onClick ? "pointer" : "default",
        transition: "all var(--pxl-duration-fast) var(--pxl-ease-standard)",
      }}
    >
      {children}
    </button>
  );
}
