"use client";

import type { ReactNode } from "react";
import { Icon } from "@/ds";

interface EmptyStateProps {
  icon?: string;
  title: string;
  message?: string;
  action?: ReactNode;
}

export function EmptyState({
  icon = "fileText",
  title,
  message,
  action,
}: EmptyStateProps) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        padding: "56px 24px",
        gap: 6,
      }}
    >
      <div
        style={{
          width: 56,
          height: 56,
          borderRadius: "var(--pxl-radius-xl)",
          background: "var(--pxl-surface-subtle)",
          display: "grid",
          placeItems: "center",
          marginBottom: 8,
          color: "var(--pxl-icon-default)",
        }}
      >
        <Icon name={icon} size={26} />
      </div>
      <span className="pxl-h3">{title}</span>
      {message && (
        <span
          className="pxl-body-sm"
          style={{ color: "var(--pxl-text-secondary)", maxWidth: 360 }}
        >
          {message}
        </span>
      )}
      {action && <div style={{ marginTop: 12 }}>{action}</div>}
    </div>
  );
}
