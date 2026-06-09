"use client";

import type { ReactNode, MouseEventHandler } from "react";

type KeywordPillTone = "brand" | "green" | "neutral";

const TONES: Record<KeywordPillTone, { bg: string; fg: string }> = {
  brand:   { bg: "var(--pxl-bg-brand, var(--color-background-brand))",  fg: "#fff" },
  green:   { bg: "var(--pxl-bg-success, var(--color-background-success))", fg: "#fff" },
  neutral: { bg: "var(--color-gray-neutral700, #475569)", fg: "#fff" },
};

interface KeywordPillProps {
  children: ReactNode;
  /** Tone-based coloring (brand/green/neutral). Takes priority over `active`. */
  tone?: KeywordPillTone;
  /** Legacy boolean active state (brand tone when true). */
  active?: boolean;
  onClick?: MouseEventHandler<HTMLButtonElement>;
}

export function KeywordPill({ children, tone, active = false, onClick }: KeywordPillProps) {
  // Resolve effective tone: explicit tone > active boolean > default
  const effectiveTone: KeywordPillTone = tone ?? (active ? "brand" : "neutral");
  const t = TONES[effectiveTone];

  return (
    <span
      className="ce-mono"
      style={{
        display: "inline-flex",
        alignItems: "center",
        height: 22,
        padding: "0 10px",
        borderRadius: "var(--pxl-radius-sm)",
        background: t.bg,
        color: t.fg,
        fontSize: 11.5,
        fontWeight: 700,
        letterSpacing: "0.06em",
        cursor: onClick ? "pointer" : "default",
      }}
      onClick={onClick as unknown as React.MouseEventHandler<HTMLSpanElement>}
    >
      {children}
    </span>
  );
}
