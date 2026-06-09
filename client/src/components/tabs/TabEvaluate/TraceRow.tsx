"use client";

// TraceRow — renders one step in the evaluation trace.
// The backend Trace shape (engine.Trace) has:
//   branches?: BranchTrace[]  — conditional branch outcomes
//   formula?: string          — leaf formula expression
//   value?: string            — computed value

import { Icon } from "@/ds";
import type { BranchTrace } from "@/lib/api";

interface TraceRowBranchProps {
  branch: BranchTrace;
  depth?: number;
}

export function TraceRowBranch({ branch, depth = 0 }: TraceRowBranchProps) {
  const pad = { paddingLeft: 4 + depth * 16 };
  const matched = branch.condition;
  const label =
    branch.matchedBranch === -1
      ? "else"
      : `branch[${branch.matchedBranch}] — ${branch.path}`;

  return (
    <div
      style={{
        ...pad,
        display: "flex",
        alignItems: "center",
        gap: 8,
        flexWrap: "wrap",
      }}
    >
      <span
        className="ce-mono"
        style={{ fontSize: 12.5, color: "var(--pxl-text-secondary)" }}
      >
        {label}
      </span>
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          height: 18,
          padding: "0 7px",
          borderRadius: 999,
          fontSize: 11,
          fontWeight: 700,
          background: matched
            ? "var(--color-background-success)"
            : "var(--color-background-danger)",
          color: matched
            ? "var(--pxl-text-success)"
            : "var(--pxl-text-danger)",
        }}
      >
        {matched ? "true" : "false"}
      </span>
    </div>
  );
}

interface TraceRowFormulaProps {
  formula: string;
  value?: string;
  depth?: number;
}

export function TraceRowFormula({
  formula,
  value,
  depth = 0,
}: TraceRowFormulaProps) {
  const pad = { paddingLeft: 4 + depth * 16 };
  return (
    <div
      style={{
        ...pad,
        display: "flex",
        flexDirection: "column",
        gap: 3,
        padding: "6px 8px",
        background: "var(--pxl-surface-subtle)",
        borderRadius: "var(--pxl-radius-sm)",
      }}
    >
      <span
        className="ce-mono"
        style={{ fontSize: 12.5, color: "var(--pxl-text-default)" }}
      >
        {formula || "(empty)"}
      </span>
      {value !== undefined && (
        <span
          className="ce-mono"
          style={{ fontSize: 12, color: "var(--pxl-text-secondary)" }}
        >
          = <b>{value}</b>
        </span>
      )}
    </div>
  );
}

interface TraceRowPathProps {
  text: string;
  depth?: number;
}

export function TraceRowPath({ text, depth = 0 }: TraceRowPathProps) {
  const pad = { paddingLeft: 4 + depth * 16 };
  return (
    <div
      style={{
        ...pad,
        display: "flex",
        alignItems: "center",
        gap: 6,
        color: "var(--pxl-text-placeholder)",
      }}
    >
      <Icon name="arrowRight" size={13} />
      <span
        className="pxl-label-sm-semibold"
        style={{
          fontSize: 11,
          letterSpacing: "0.06em",
          color: "var(--pxl-text-secondary)",
        }}
      >
        {text}
      </span>
    </div>
  );
}
