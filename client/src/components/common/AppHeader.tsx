"use client";

// AppHeader — the product header strip that appears on every page.
// Extracted from mockup/RulesList.jsx so R5's detail page inherits it
// via layout.tsx without duplication.

export function AppHeader() {
  return (
    <div
      data-testid="app-header"
      style={{
        background: "var(--pxl-surface-card)",
        borderBottom: "1px solid var(--pxl-border-default)",
      }}
    >
      <div
        style={{
          maxWidth: 1100,
          margin: "0 auto",
          padding: "16px 32px",
          display: "flex",
          alignItems: "center",
          gap: 12,
        }}
      >
        <div
          style={{
            width: 32,
            height: 32,
            borderRadius: "var(--pxl-radius-md)",
            background: "var(--pxl-bg-brand)",
            display: "grid",
            placeItems: "center",
            color: "#fff",
            flexShrink: 0,
          }}
        >
          <span className="ce-mono" style={{ fontWeight: 700, fontSize: 14 }}>
            fx
          </span>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <span
            className="pxl-label-semibold"
            data-testid="app-title"
            style={{ lineHeight: "18px" }}
          >
            Calculation Engine
          </span>
          <span
            className="pxl-label-sm"
            style={{ color: "var(--pxl-text-secondary)" }}
          >
            Rule configuration
          </span>
        </div>
      </div>
    </div>
  );
}
