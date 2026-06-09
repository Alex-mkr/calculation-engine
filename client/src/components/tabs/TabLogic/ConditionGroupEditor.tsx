"use client";

import { Button, Icon, IconButton } from "@/ds";
import { Segmented } from "@/components/common";
import { Connector } from "./Connector";
import { ComparisonRow } from "./ComparisonRow";
import { newComparison, newGroup } from "./uiTypes";
import type { UIGroup, UICondition } from "./uiTypes";
import type { DefinitionVariable } from "@/lib/api/definitions";

interface ConditionGroupEditorProps {
  group: UIGroup;
  vars: DefinitionVariable[];
  varsByKey: Record<string, DefinitionVariable>;
  onChange: (updated: UIGroup) => void;
  depth: number;
  isRoot?: boolean;
  onRemove?: () => void;
  errorByNodeId?: Map<string, string[]>;
}

/**
 * Recursive AND/OR group editor. Renders comparisons and nested sub-groups.
 * Capped at depth 2 (matching the mockup) — the "Add Group" button disappears
 * beyond that.
 */
export function ConditionGroupEditor({
  group,
  vars,
  varsByKey,
  onChange,
  depth,
  isRoot,
  onRemove,
  errorByNodeId,
}: ConditionGroupEditorProps) {
  const setChild = (id: string, child: UICondition) =>
    onChange({
      ...group,
      children: group.children.map((c) => (c.id === id ? child : c)),
    });

  const delChild = (id: string) =>
    onChange({
      ...group,
      children: group.children.filter((c) => c.id !== id),
    });

  const addCmp = () =>
    onChange({
      ...group,
      children: [
        ...group.children,
        newComparison(vars[0]?.key ?? ""),
      ],
    });

  const addGroup = () =>
    onChange({
      ...group,
      children: [
        ...group.children,
        newGroup(group.op === "AND" ? "OR" : "AND"),
      ],
    });

  const accent =
    group.op === "AND"
      ? "var(--color-indigo-indigo400, #8a98e8)"
      : "var(--color-violet-violet400, #a78bfa)";

  return (
    <div
      data-testid={`condition-group-${group.id}`}
      style={{
        border: `1px solid var(--pxl-border-default)`,
        borderLeft: `3px solid ${accent}`,
        borderRadius: "var(--pxl-radius-md)",
        background: isRoot
          ? "var(--pxl-surface-subtle)"
          : "var(--pxl-surface-card)",
        padding: 12,
        display: "flex",
        flexDirection: "column",
        gap: 10,
      }}
    >
      {/* Header: AND/OR toggle + optional remove button */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Segmented
            size="sm"
            options={[
              { value: "AND", label: "AND" },
              { value: "OR", label: "OR" },
            ]}
            value={group.op}
            onChange={(op) => onChange({ ...group, op: op as "AND" | "OR" })}
          />
          <span
            className="pxl-label-sm"
            style={{ color: "var(--pxl-text-secondary)" }}
          >
            {group.op === "AND" ? "all must be true" : "any may be true"}
          </span>
        </div>
        {onRemove && (
          <IconButton
            ariaLabel="Remove group"
            variant="ghost"
            onClick={onRemove}
          >
            <Icon name="trash" size={16} />
          </IconButton>
        )}
      </div>

      {/* Empty state */}
      {group.children.length === 0 && (
        <span
          className="pxl-label-sm"
          style={{ color: "var(--pxl-text-placeholder)", padding: "2px 0" }}
        >
          No conditions yet — add one below.
        </span>
      )}

      {/* Children */}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {group.children.map((c, i) => (
          <div
            key={c.id}
            style={{ display: "flex", flexDirection: "column", gap: 8 }}
          >
            {i > 0 && <Connector op={group.op} />}
            {c.kind === "cmp" ? (
              <ComparisonRow
                cmp={c}
                vars={vars}
                varsByKey={varsByKey}
                onChange={(nc) => setChild(c.id, nc)}
                onRemove={() => delChild(c.id)}
                error={errorByNodeId?.get(c.id)?.join("; ")}
              />
            ) : (
              <ConditionGroupEditor
                group={c}
                vars={vars}
                varsByKey={varsByKey}
                onChange={(ng) => setChild(c.id, ng)}
                depth={depth + 1}
                onRemove={() => delChild(c.id)}
                errorByNodeId={errorByNodeId}
              />
            )}
          </div>
        ))}
      </div>

      {/* Add buttons */}
      <div style={{ display: "flex", gap: 8 }}>
        <Button
          variant="tertiary"
          size="sm"
          leftIcon={<Icon name="plus" size={14} />}
          onClick={addCmp}
        >
          Condition
        </Button>
        {depth < 2 && (
          <Button
            variant="tertiary"
            size="sm"
            leftIcon={<Icon name="plus" size={14} />}
            onClick={addGroup}
          >
            Group
          </Button>
        )}
      </div>
    </div>
  );
}
