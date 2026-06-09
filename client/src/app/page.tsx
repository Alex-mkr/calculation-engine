"use client";

// Rules list page — R3 foundation shell.
// Renders the header strip from mockup/RulesList.jsx and an empty-state Card
// to prove the Pixel DS loads correctly. Calling api.definitions.list() on
// mount and displaying the count is a light smoke-test of the API client.

import { useEffect, useState } from "react";
import { Card, Button, Icon, usePixelReady } from "@/ds";
import { EmptyState } from "@/components/common";
import { api } from "@/lib/api";

export default function RulesPage() {
  const pixelReady = usePixelReady();
  const [ruleCount, setRuleCount] = useState<number | null>(null);

  useEffect(() => {
    async function load() {
      const result = await api.definitions.list();
      if (!result.error) {
        setRuleCount(result.data.definitions?.length ?? 0);
      }
    }
    void load();
  }, []);

  // Render a minimal skeleton while the DS bundle is loading.
  if (!pixelReady) {
    return (
      <div
        style={{
          minHeight: "100%",
          background: "var(--pxl-surface-subtle, #f8fafc)",
        }}
      />
    );
  }

  return (
    <div
      data-testid="rules-page"
      style={{ minHeight: "100%", background: "var(--pxl-surface-subtle)" }}
    >
      {/* Product header strip — matches mockup/RulesList.jsx */}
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
            <span
              className="ce-mono"
              style={{ fontWeight: 700, fontSize: 14 }}
            >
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

      {/* Page body */}
      <div
        style={{ maxWidth: 1100, margin: "0 auto", padding: "32px 32px 64px" }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "space-between",
            gap: 16,
            marginBottom: 20,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span className="pxl-h1" data-testid="page-heading">
              Rules
            </span>
            <span
              className="pxl-body"
              style={{ color: "var(--pxl-text-secondary)" }}
            >
              {ruleCount === null
                ? "Loading…"
                : `${ruleCount} calculation ${ruleCount === 1 ? "rule" : "rules"} configured.`}
            </span>
          </div>
          <Button
            variant="primary"
            leftIcon={<Icon name="plus" size={16} />}
            disabled
            data-testid="create-rule-btn"
          >
            Create rule
          </Button>
        </div>

        {/* Empty state card — R4 will replace this with the real table */}
        <Card padding="none" elevation="xs" style={{ overflow: "hidden" }}>
          <EmptyState
            icon="fileText"
            title="No rules yet — create one in R4"
            message="The Pixel DS is loaded. Rule authoring arrives in the next release."
            action={
              <Button
                variant="secondary"
                leftIcon={<Icon name="plus" size={16} />}
                disabled
              >
                Create rule
              </Button>
            }
          />
        </Card>
      </div>
    </div>
  );
}
