"use client";

// RuleDetail — header strip + 4-tab shell.
// Breadcrumb → All rules, title, Saved badge, Pixel Tabs, body container.

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon, Tabs } from "@/ds";
import type { TabItem } from "@/ds";
import { TabRuleInfo, TabVariables, TabLogic, TabEvaluate } from "@/components/tabs";
import { useRuleDetail } from "./useRuleDetail";
import type { RuleDetailData } from "./types";

interface RuleDetailProps {
  initial: RuleDetailData;
}

type TabId = "info" | "variables" | "logic" | "evaluate";

export function RuleDetail({ initial }: RuleDetailProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabId>("info");
  const { rule, status, fieldErrors, save, retry } = useRuleDetail(initial);
  const [variableCount, setVariableCount] = useState<number | undefined>(
    rule.variables?.length || undefined,
  );

  // Stable callback so TabVariables' effect dep doesn't refire every render.
  const handleVariablesChanged = useCallback((count: number) => {
    setVariableCount(count || undefined);
  }, []);

  const tabs: TabItem[] = [
    { id: "info", label: "Rule info" },
    { id: "variables", label: "Variables", badge: variableCount },
    { id: "logic", label: "Logic setup" },
    { id: "evaluate", label: "Evaluate" },
  ];

  return (
    <div
      data-testid="rule-detail"
      style={{ display: "flex", flexDirection: "column", minHeight: "100%" }}
    >
      {/* Breadcrumb + header strip */}
      <div
        style={{
          background: "var(--pxl-surface-card)",
          borderBottom: "1px solid var(--pxl-border-default)",
        }}
      >
        <div
          style={{ maxWidth: 1100, margin: "0 auto", padding: "0 32px" }}
        >
          {/* Breadcrumb row */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "14px 0 4px",
            }}
          >
            <button
              data-testid="breadcrumb-back"
              onClick={() => router.push("/")}
              className="pxl-textlink"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
                background: "transparent",
                border: "none",
                cursor: "pointer",
                color: "var(--pxl-text-secondary)",
                fontFamily: "var(--pxl-font-family)",
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              <Icon name="chevronLeft" size={16} />
              All rules
            </button>
          </div>

          {/* Title row */}
          <div
            style={{
              display: "flex",
              alignItems: "flex-start",
              justifyContent: "space-between",
              gap: 16,
              padding: "4px 0 16px",
            }}
          >
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 4,
                minWidth: 0,
              }}
            >
              <span
                className="pxl-h1"
                data-testid="rule-title"
                style={{ overflow: "hidden", textOverflow: "ellipsis" }}
              >
                {rule.name || "Untitled rule"}
              </span>
            </div>

            {/* Status badge */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                flexShrink: 0,
              }}
            >
              <StatusBadge status={status} onRetry={retry} />
            </div>
          </div>

          {/* Pixel Tabs */}
          <Tabs
            items={tabs}
            activeId={activeTab}
            onChange={(id) => setActiveTab(id as TabId)}
            style={{ border: "none" }}
          />
        </div>
      </div>

      {/* Tab body */}
      <div
        style={{ flex: 1, background: "var(--pxl-surface-subtle)" }}
      >
        <div
          style={{
            maxWidth: 1100,
            margin: "0 auto",
            padding: "28px 32px 64px",
          }}
        >
          {activeTab === "info" && (
            <TabRuleInfo
              rule={rule}
              save={save}
              status={status}
              fieldErrors={fieldErrors}
            />
          )}
          {activeTab === "variables" && (
            <TabVariables
              definitionId={rule.id}
              onVariablesChanged={handleVariablesChanged}
            />
          )}
          {activeTab === "logic" && <TabLogic rule={rule} />}
          {activeTab === "evaluate" && <TabEvaluate rule={rule} />}
        </div>
      </div>
    </div>
  );
}

// ─── Status badge ─────────────────────────────────────────────────────────────

interface StatusBadgeProps {
  status: "idle" | "saving" | "saved" | "error";
  onRetry: () => void;
}

function StatusBadge({ status, onRetry }: StatusBadgeProps) {
  if (status === "saving") {
    return (
      <span
        data-testid="save-status"
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          color: "var(--pxl-text-secondary)",
        }}
      >
        <span
          className="pxl-label-sm-semibold"
          style={{ color: "var(--pxl-text-secondary)" }}
        >
          Saving…
        </span>
      </span>
    );
  }

  if (status === "error") {
    return (
      <button
        data-testid="save-status"
        onClick={onRetry}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          background: "transparent",
          border: "none",
          cursor: "pointer",
          padding: 0,
        }}
      >
        <span
          className="pxl-label-sm-semibold"
          style={{ color: "var(--pxl-text-danger)" }}
        >
          Save failed — retry
        </span>
      </button>
    );
  }

  // idle: show a dim "Saved" so the UI always has a badge present.
  // saved: show a bright green "Saved".
  const isSaved = status === "saved";
  return (
    <span
      data-testid="save-status"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        color: isSaved
          ? "var(--pxl-text-success)"
          : "var(--pxl-text-tertiary, var(--pxl-text-secondary))",
        transition: "color 0.3s",
      }}
    >
      <Icon name="checkCircle" size={16} />
      <span
        className="pxl-label-sm-semibold"
        style={{
          color: isSaved
            ? "var(--pxl-text-success)"
            : "var(--pxl-text-tertiary, var(--pxl-text-secondary))",
        }}
      >
        Saved
      </span>
    </span>
  );
}
