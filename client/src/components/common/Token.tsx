"use client";

import type { ReactNode, MouseEventHandler } from "react";

type TokenTone = "neutral" | "brand" | "violet" | "green";

interface TokenProps {
  children: ReactNode;
  tone?: TokenTone;
  onClick?: MouseEventHandler<HTMLSpanElement>;
  title?: string;
}

const TONES: Record<TokenTone, { bg: string; fg: string; bd: string }> = {
  neutral: {
    bg: "var(--pxl-surface-subtle)",
    fg: "var(--pxl-text-default)",
    bd: "var(--pxl-border-default)",
  },
  brand: {
    bg: "var(--color-background-brand)",
    fg: "var(--pxl-text-brand)",
    bd: "var(--color-indigo-indigo200)",
  },
  violet: {
    bg: "var(--color-background-highlight)",
    fg: "var(--pxl-text-highlight)",
    bd: "var(--color-violet-violet200, #ddd6fe)",
  },
  green: {
    bg: "var(--color-background-success)",
    fg: "var(--pxl-text-success)",
    bd: "var(--color-green-green300)",
  },
};

export function Token({ children, tone = "neutral", onClick, title }: TokenProps) {
  const t = TONES[tone];
  return (
    <span
      className="ce-mono"
      onClick={onClick}
      title={title}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        padding: "2px 7px",
        fontSize: 12.5,
        lineHeight: "18px",
        background: t.bg,
        color: t.fg,
        border: `1px solid ${t.bd}`,
        borderRadius: "var(--pxl-radius-sm)",
        cursor: onClick ? "pointer" : "default",
        whiteSpace: "nowrap",
        fontWeight: 500,
      }}
    >
      {children}
    </span>
  );
}
