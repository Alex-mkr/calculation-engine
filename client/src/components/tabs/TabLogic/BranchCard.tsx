"use client";

import { Button } from "@/ds";
import { KeywordPill } from "@/components/common";
import { ConditionGroupEditor } from "./ConditionGroupEditor";
import { ResultBlock } from "./ResultBlock";
import type { UIBranch, UIGroup } from "./uiTypes";
import type { DefinitionVariable } from "@/lib/api/definitions";

interface BranchCardProps {
  node: UIBranch;
  vars: DefinitionVariable[];
  varsByKey: Record<string, DefinitionVariable>;
  onChange: (next: UIBranch) => void;
  depth: number;
  label?: string;
  onUnwrap?: () => void;
  errorByNodeId?: Map<string, string[]>;
}

/**
 * Renders a single IF/THEN/ELSE card. The THEN and ELSE slots are ResultBlocks
 * that can each host a formula or a nested BranchCard (recursive).
 * Passes itself into ResultBlock to break the circular import at module-parse time.
 */
export function BranchCard({
  node,
  vars,
  varsByKey,
  onChange,
  depth,
  label = "IF",
  onUnwrap,
  errorByNodeId,
}: BranchCardProps) {
  const setCond = (condition: UIGroup) => onChange({ ...node, condition });
  const setThen = (then: UIBranch["then"]) => onChange({ ...node, then });
  const setElse = (otherwise: UIBranch["otherwise"]) =>
    onChange({ ...node, otherwise });
  const elseIsBranch = node.otherwise.kind === "branch";

  return (
    <div
      data-testid={`branch-card-${node.id}`}
      style={{
        border: "1px solid var(--pxl-border-default)",
        borderRadius: "var(--pxl-radius-lg)",
        background: "var(--pxl-surface-card)",
        boxShadow: "var(--pxl-shadow-xs)",
        overflow: "hidden",
      }}
    >
      {/* IF header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          padding: "12px 14px",
          borderBottom: "1px solid var(--pxl-border-subtle)",
          background: "var(--pxl-surface-subtle)",
        }}
      >
        <KeywordPill tone="brand">{label}</KeywordPill>
        {onUnwrap && (
          <Button variant="tertiary" size="sm" onClick={onUnwrap}>
            Remove condition
          </Button>
        )}
      </div>

      {/* Condition group */}
      <div style={{ padding: "14px" }}>
        <ConditionGroupEditor
          group={node.condition}
          vars={vars}
          varsByKey={varsByKey}
          onChange={setCond}
          depth={0}
          isRoot
          errorByNodeId={errorByNodeId}
        />
      </div>

      {/* THEN */}
      <ResultBlock
        label="THEN"
        tone="green"
        node={node.then}
        vars={vars}
        varsByKey={varsByKey}
        onChange={setThen}
        depth={depth}
        errorByNodeId={errorByNodeId}
        BranchCardComponent={BranchCard}
      />

      {/* ELSE */}
      <ResultBlock
        label={elseIsBranch ? "ELSE IF" : "ELSE"}
        tone="neutral"
        node={node.otherwise}
        vars={vars}
        varsByKey={varsByKey}
        onChange={setElse}
        depth={depth}
        isElse
        errorByNodeId={errorByNodeId}
        BranchCardComponent={BranchCard}
      />
    </div>
  );
}
