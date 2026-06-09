"use client";

import { Button, Card, Icon } from "@/ds";
import { EmptyState } from "@/components/common";
import { FormulaEditor } from "@/components/formula";
import { BranchCard } from "./BranchCard";
import { newBranch, newLeaf } from "./uiTypes";
import type { UINode, UIBranch } from "./uiTypes";
import type { DefinitionVariable } from "@/lib/api/definitions";

interface RootNodeProps {
  node: UINode;
  vars: DefinitionVariable[];
  varsByKey: Record<string, DefinitionVariable>;
  onChange: (next: UINode) => void;
  errorByNodeId?: Map<string, string[]>;
}

/**
 * The root of the logic tree. Renders either:
 * - A "Result formula" card with an "Add a condition" button (leaf mode)
 * - A BranchCard with an "onUnwrap" handler to collapse back to a leaf (branch mode)
 */
export function RootNode({
  node,
  vars,
  varsByKey,
  onChange,
  errorByNodeId,
}: RootNodeProps) {
  if (vars.length === 0) {
    return (
      <Card padding="none" elevation="xs">
        <EmptyState
          icon="settings"
          title="Define variables first"
          message="The logic builder reads your variables to fill the condition dropdowns and formula tokens. Add a few on the Variables tab."
        />
      </Card>
    );
  }

  if (node.kind === "leaf") {
    return (
      <Card
        padding="lg"
        elevation="xs"
        style={{ display: "flex", flexDirection: "column", gap: 14 }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <span className="pxl-label-semibold">Result formula</span>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Icon name="plus" size={14} />}
            onClick={() =>
              onChange({
                ...newBranch(),
                then: newLeaf(node.formula ?? ""),
                otherwise: newLeaf(""),
              })
            }
          >
            Add a condition
          </Button>
        </div>
        <FormulaEditor
          formula={node.formula}
          vars={vars}
          onChange={(formula) => onChange({ ...node, formula })}
          error={errorByNodeId?.get(node.id)?.join("; ")}
        />
        <span
          className="pxl-label-sm"
          style={{ color: "var(--pxl-text-secondary)" }}
        >
          This rule always returns this formula. Add a condition to branch the
          logic.
        </span>
      </Card>
    );
  }

  return (
    <BranchCard
      node={node as UIBranch}
      vars={vars}
      varsByKey={varsByKey}
      onChange={(updated) => onChange(updated)}
      depth={0}
      onUnwrap={() => onChange(node.then)}
      errorByNodeId={errorByNodeId}
    />
  );
}
