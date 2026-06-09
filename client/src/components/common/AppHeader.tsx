"use client";

// AppHeader — the product header strip that appears on every page.
// Extracted from mockup/RulesList.jsx so R5's detail page inherits it
// via layout.tsx without duplication.
//
// The right side hosts an "Integration API" button that opens the docs modal
// so other-system engineers can pull cURL/JS snippets without leaving the app.
//
// IMPORTANT: this component is rendered from `app/layout.tsx`, so it runs
// during SSR. Anything from `@/ds` would throw because the Pixel DS UMD bundle
// loads only on the client. Keep this file dependency-free (plain JSX + the
// global Pixel CSS token vars) and let the modal — which only mounts on click
// — own the DS interactions.

import { useState } from "react";
import { IntegrationApiModal } from "./IntegrationApiModal";

export function AppHeader() {
  const [showApi, setShowApi] = useState(false);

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

        <div style={{ marginLeft: "auto" }}>
          <button
            type="button"
            data-testid="open-api-docs-btn"
            onClick={() => setShowApi(true)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              height: 32,
              padding: "0 12px",
              borderStyle: "solid",
              borderWidth: 1,
              borderColor: "var(--pxl-border-default)",
              borderRadius: "var(--pxl-radius-sm)",
              background: "var(--pxl-surface-card)",
              color: "var(--pxl-text-default)",
              fontFamily: "var(--pxl-font-family)",
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <polyline points="16 18 22 12 16 6" />
              <polyline points="8 6 2 12 8 18" />
            </svg>
            Integration API
          </button>
        </div>
      </div>

      {showApi && <IntegrationApiModal onClose={() => setShowApi(false)} />}
    </div>
  );
}
