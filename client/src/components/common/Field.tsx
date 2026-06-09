"use client";

import type { CSSProperties, ReactNode } from "react";

interface FieldProps {
  label?: string;
  required?: boolean;
  caption?: string;
  children: ReactNode;
  style?: CSSProperties;
}

export function Field({ label, required, caption, children, style }: FieldProps) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, ...style }}>
      {label && (
        <label
          className="pxl-label-semibold"
          style={{ color: "var(--pxl-text-default)" }}
        >
          {label}
          {required && (
            <span style={{ color: "var(--pxl-text-danger)", marginLeft: 2 }}>*</span>
          )}
        </label>
      )}
      {children}
      {caption && (
        <span
          className="pxl-label-sm"
          style={{ color: "var(--pxl-text-secondary)" }}
        >
          {caption}
        </span>
      )}
    </div>
  );
}
