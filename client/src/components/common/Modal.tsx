"use client";

import { useEffect, type ReactNode } from "react";
import { IconButton, Icon } from "@/ds";

interface ModalProps {
  title: string;
  subtitle?: string;
  onClose?: () => void;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
  overflowVisible?: boolean;
}

export function Modal({
  title,
  subtitle,
  onClose,
  children,
  footer,
  width = 480,
  overflowVisible = false,
}: ModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose?.();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 100,
        background: "var(--color-background-overlay, rgba(35,41,51,0.55))",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
      }}
    >
      <div
        className="ce-pop"
        style={{
          width,
          maxWidth: "100%",
          maxHeight: "90vh",
          display: "flex",
          flexDirection: "column",
          background: "var(--pxl-surface-card)",
          borderRadius: "var(--pxl-radius-xl)",
          boxShadow: "var(--pxl-shadow-lg)",
          overflow: overflowVisible ? "visible" : "hidden",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: 12,
            padding: "20px 24px 16px",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span className="pxl-h2">{title}</span>
            {subtitle && (
              <span
                className="pxl-body-sm"
                style={{ color: "var(--pxl-text-secondary)" }}
              >
                {subtitle}
              </span>
            )}
          </div>
          <IconButton ariaLabel="Close" variant="ghost" onClick={onClose}>
            <Icon name="close" size={18} />
          </IconButton>
        </div>
        <div
          style={{
            padding: "4px 24px 8px",
            overflow: overflowVisible ? "visible" : "auto",
          }}
        >
          {children}
        </div>
        {footer && (
          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              gap: 8,
              padding: "16px 24px 20px",
            }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
