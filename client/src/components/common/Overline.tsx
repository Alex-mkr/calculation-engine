"use client";

import type { CSSProperties, ReactNode } from "react";

interface OverlineProps {
  children: ReactNode;
  style?: CSSProperties;
}

export function Overline({ children, style }: OverlineProps) {
  return (
    <span className="pxl-overline" style={style}>
      {children}
    </span>
  );
}
