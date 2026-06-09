"use client";

import { Segmented, KeywordPill } from "@/components/common";
import { FormulaEditor } from "@/components/formula";
import { newBranch, newLeaf } from "./uiTypes";
import type { UINode } from "./uiTypes";
import type { DefinitionVariable } from "@/lib/api/definitions";

// Forward-declare BranchCard to avoid circular import at runtime.
// Both files are in the same folder, so TypeScript is fine with it.
type BranchCardComponent = typeof import("./BranchCard").BranchCard;

interface ResultBlockProps {
  label: string;
  tone: "brand" | "green" | "neutral";
  node: UINode;
  vars: DefinitionVariable[];
  varsByKey: Record<string, DefinitionVariable>;
  onChange: (next: UINode) => void;
  depth: number;
  isElse?: boolean;
  errorByNodeId?: Map<string, string[]>;
  BranchCardComponent: BranchCardComponent;
}

/**
 * THEN / ELSE result slot. A Segmented control lets the user switch between
 * a formula leaf and a nested BranchCard (ELSE-IF). Passes BranchCard in as
 * a prop to avoid a circular module-level import.
 */
export function ResultBlock({
  label,
  tone,
  node,
  vars,
  varsByKey,
  onChange,
  depth,
  isElse,
  errorByNodeId,
  BranchCardComponent,
}: ResultBlockProps) {
  const isBranch = node.kind === "branch";
  const pillTone = isBranch && isElse ? "brand" : tone;

  return (
    <div
      style={{
        borderTop: "1px solid var(--pxl-border-subtle)",
        padding: "14px",
        display: "flex",
        flexDirection: "column",
        gap: 10,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
        }}
      >
        <KeywordPill tone={pillTone}>{label}</KeywordPill>
        <Segmented
          size="sm"
          options={[
            { value: "leaf", label: "Formula" },
            { value: "branch", label: "Nested IF" },
          ]}
          value={isBranch ? "branch" : "leaf"}
          onChange={(mode) => {
            if (mode === "branch" && !isBranch) {
              onChange({
                ...newBranch(),
                then: newLeaf(
                  node.kind === "leaf" ? node.formula : "",
                ),
                otherwise: newLeaf(""),
              });
            } else if (mode === "leaf" && isBranch) {
              onChange(
                newLeaf(
                  node.kind === "branch" && node.then.kind === "leaf"
                    ? node.then.formula
                    : "",
                ),
              );
            }
          }}
        />
      </div>
      {isBranch ? (
        <div
          style={{
            paddingLeft: 12,
            borderLeft: "2px solid var(--color-indigo-indigo200, #c7d0f5)",
          }}
        >
          <BranchCardComponent
            node={node}
            vars={vars}
            varsByKey={varsByKey}
            onChange={onChange}
            depth={depth + 1}
            label={isElse ? "ELSE IF" : "IF"}
            errorByNodeId={errorByNodeId}
          />
        </div>
      ) : (
        <FormulaEditor
          formula={node.kind === "leaf" ? node.formula : ""}
          vars={vars}
          onChange={(formula) =>
            onChange({ ...node, kind: "leaf", formula } as UINode)
          }
          error={
            node.kind === "leaf"
              ? errorByNodeId?.get(node.id)?.join("; ")
              : undefined
          }
        />
      )}
    </div>
  );
}
