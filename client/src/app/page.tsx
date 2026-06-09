"use client";

// Rules list page — R4.
// Renders the full RulesList layout from mockup/RulesList.jsx against the real
// backend.  The AppHeader is mounted in layout.tsx so it also appears on the
// R5 detail page.

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Card, Button, Input, Icon, usePixelReady } from "@/ds";
import { EmptyState } from "@/components/common";
import { RulesTable, CreateRuleModal, DeleteRuleConfirm } from "@/components/rules";
import type { RuleSummary } from "@/components/rules";
import { api } from "@/lib/api";

export default function RulesPage() {
  const pixelReady = usePixelReady();
  const router = useRouter();

  const [rules, setRules] = useState<RuleSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [confirmRule, setConfirmRule] = useState<RuleSummary | null>(null);

  const loadRules = useCallback(async () => {
    setLoading(true);
    const result = await api.definitions.list();
    if (!result.error) {
      const summaries: RuleSummary[] = (result.data.definitions ?? []).map(
        (d) => ({
          id: d.id,
          key: d.key,
          name: d.name,
          description: d.description ?? "",
          companyId: d.companyId ?? "",
          createdAt: d.createdAt,
        }),
      );
      setRules(summaries);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional: async data fetch on mount; setRules/setLoading are only called inside the async callback, never synchronously in the effect body
    void loadRules();
  }, [loadRules]);

  const filtered = rules.filter((r) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (r.name + " " + r.companyId + " " + r.description)
      .toLowerCase()
      .includes(q);
  });

  function handleOpen(id: string) {
    router.push(`/rules/${id}`);
  }

  function handleCreated(id: string) {
    setCreating(false);
    router.push(`/rules/${id}`);
  }

  function handleDeleted() {
    setConfirmRule(null);
    void loadRules();
  }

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
      <div
        style={{
          maxWidth: 1100,
          margin: "0 auto",
          padding: "32px 32px 64px",
        }}
      >
        {/* Page title row */}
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
              data-testid="rules-subtitle"
            >
              {loading
                ? "Loading…"
                : `${rules.length} calculation ${rules.length === 1 ? "rule" : "rules"} across your companies.`}
            </span>
          </div>
          <Button
            variant="primary"
            leftIcon={<Icon name="plus" size={16} />}
            onClick={() => setCreating(true)}
            data-testid="create-rule-btn"
          >
            Create rule
          </Button>
        </div>

        {/* Search input */}
        <div style={{ marginBottom: 14, maxWidth: 320 }}>
          <Input
            placeholder="Search rules…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            prefix={<Icon name="search" size={16} />}
            data-testid="search-input"
          />
        </div>

        {/* Rules card — header + rows or empty state */}
        <Card padding="none" elevation="xs" style={{ overflow: "hidden" }}>
          {filtered.length === 0 ? (
            <EmptyState
              icon="fileText"
              title={query ? "No matching rules" : "No rules yet"}
              message={
                query
                  ? "Try a different search term."
                  : "Create your first calculation rule to define its variables and logic."
              }
              action={
                !query ? (
                  <Button
                    variant="secondary"
                    leftIcon={<Icon name="plus" size={16} />}
                    onClick={() => setCreating(true)}
                  >
                    Create rule
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <RulesTable
              rules={filtered}
              onOpen={handleOpen}
              onDelete={(r) => setConfirmRule(r)}
            />
          )}
        </Card>
      </div>

      {/* Modals */}
      {creating && (
        <CreateRuleModal
          onClose={() => setCreating(false)}
          onCreate={handleCreated}
        />
      )}
      {confirmRule && (
        <DeleteRuleConfirm
          id={confirmRule.id}
          name={confirmRule.name}
          onDeleted={handleDeleted}
          onClose={() => setConfirmRule(null)}
        />
      )}
    </div>
  );
}
