"use client";

// VariableRow.tsx — one row in the variables list.
// Mirrors the mockup row layout exactly.

import { Badge, IconButton, Icon } from "@/ds";
import { Token, TypeBadge } from "@/components/common";
import { VarSummary } from "./VarSummary";
import type { UIVariable } from "./varTypeBridge";

interface VariableRowProps {
  variable: UIVariable;
  index: number;
  onEdit: (v: UIVariable) => void;
  onDelete: (v: UIVariable) => void;
}

export function VariableRow({
  variable,
  index,
  onEdit,
  onDelete,
}: VariableRowProps) {
  return (
    <div
      data-testid={`variable-row-${variable.key || index}`}
      className="ce-row-hover"
      style={{
        display: "flex",
        alignItems: "center",
        gap: 14,
        padding: "14px 18px",
        borderTop: index === 0 ? "none" : "1px solid var(--pxl-border-subtle)",
      }}
    >
      {/* Key token */}
      <Token tone="brand" data-testid={`var-key-${variable.key}`}>
        {variable.key || "(unnamed)"}
      </Token>

      {/* Type badge */}
      <div style={{ width: 116, flexShrink: 0 }}>
        <TypeBadge type={variable.type} />
      </div>

      {/* Description */}
      <span
        className="pxl-body-sm"
        style={{
          flex: 1,
          color: "var(--pxl-text-secondary)",
          minWidth: 0,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
      >
        {variable.description ? (
          variable.description
        ) : (
          <em style={{ color: "var(--pxl-text-placeholder)" }}>No description</em>
        )}
      </span>

      {/* Summary (options/values/fields count) */}
      <VarSummary v={variable} />

      {/* Required / optional badge — wrap in a span so data-testid is reliably in the DOM */}
      {variable.required ? (
        <span data-testid="badge-required">
          <Badge variant="info">required</Badge>
        </span>
      ) : (
        <span data-testid="badge-optional">
          <Badge variant="neutral">optional</Badge>
        </span>
      )}

      {/* Actions — wrap each IconButton so data-testid is reliably in the DOM */}
      <div style={{ display: "flex", gap: 2 }}>
        <span data-testid={`edit-var-${variable.key}`}>
          <IconButton
            ariaLabel="Edit variable"
            variant="ghost"
            onClick={() => onEdit(variable)}
          >
            <Icon name="edit" size={17} />
          </IconButton>
        </span>
        <span data-testid={`delete-var-${variable.key}`}>
          <IconButton
            ariaLabel="Delete variable"
            variant="ghost"
            onClick={() => onDelete(variable)}
          >
            <Icon name="trash" size={17} />
          </IconButton>
        </span>
      </div>
    </div>
  );
}
