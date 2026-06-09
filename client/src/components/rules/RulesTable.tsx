"use client";

// RulesTable — pure presentation layer for the rules list.
// No data fetching; all behaviour is driven through props.
// Matches the 4-column grid from mockup/RulesList.jsx.

import { useRouter } from "next/navigation";
import { Icon, IconButton, Tooltip } from "@/ds";
import { Token, EmptyState } from "@/components/common";
import type { RuleSummary } from "./types";

interface RulesTableProps {
  rules: RuleSummary[];
  onOpen: (id: string) => void;
  onDelete: (rule: RuleSummary) => void;
}

export function RulesTable({ rules, onOpen, onDelete }: RulesTableProps) {
  // useRouter is available here for keyboard-less navigation; row click delegates
  // to the onOpen prop so tests can assert without a real router.
  const router = useRouter();

  const handleRowClick = (id: string) => {
    onOpen(id);
    router.push(`/rules/${id}`);
  };

  return (
    <>
      {/* Column header row */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "150px 1fr 1.4fr 96px",
          gap: 16,
          padding: "12px 20px",
          borderBottom: "1px solid var(--pxl-border-default)",
          background: "var(--pxl-surface-subtle)",
        }}
      >
        {(["Company ID", "Rule name", "Description", "Action"] as const).map(
          (h, i) => (
            <span
              key={h}
              className="pxl-overline"
              style={{ textAlign: i === 3 ? "right" : "left" }}
            >
              {h}
            </span>
          ),
        )}
      </div>

      {/* Data rows */}
      {rules.map((r, i) => (
        <div
          key={r.id}
          data-testid={`rule-row-${r.id}`}
          className="ce-row-hover"
          onClick={() => handleRowClick(r.id)}
          style={{
            display: "grid",
            gridTemplateColumns: "150px 1fr 1.4fr 96px",
            gap: 16,
            alignItems: "center",
            padding: "16px 20px",
            borderTop:
              i === 0 ? "none" : "1px solid var(--pxl-border-subtle)",
            cursor: "pointer",
          }}
        >
          <Token tone="neutral">{r.companyId || "—"}</Token>
          <span
            className="pxl-label-semibold"
            style={{
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {r.name}
          </span>
          <span
            className="pxl-body-sm"
            style={{
              color: "var(--pxl-text-secondary)",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              fontStyle: r.description ? "normal" : "italic",
            }}
          >
            {r.description || "—"}
          </span>
          {/* Action column — stopPropagation so clicking buttons doesn't
              trigger row navigation. */}
          <div
            style={{ display: "flex", gap: 2, justifyContent: "flex-end" }}
            onClick={(e) => e.stopPropagation()}
          >
            <Tooltip label="Edit">
              <IconButton
                ariaLabel="Edit rule"
                variant="ghost"
                data-testid={`edit-btn-${r.id}`}
                onClick={() => {
                  onOpen(r.id);
                  router.push(`/rules/${r.id}`);
                }}
              >
                <Icon name="edit" size={17} />
              </IconButton>
            </Tooltip>
            <Tooltip label="Delete">
              <IconButton
                ariaLabel="Delete rule"
                variant="ghost"
                data-testid={`delete-btn-${r.id}`}
                onClick={() => onDelete(r)}
              >
                <Icon name="trash" size={17} />
              </IconButton>
            </Tooltip>
          </div>
        </div>
      ))}
    </>
  );
}

// Re-export the empty-state used when the filtered list is empty so the page
// can render it inside the same Card.
export { EmptyState };
