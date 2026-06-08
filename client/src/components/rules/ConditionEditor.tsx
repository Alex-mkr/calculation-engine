"use client";

// ConditionEditor — toggles between comparison and group.
// Renders either ComparisonEditor or GroupEditor based on condition.kind.
// Switching kind resets to a fresh default — no state is carried over.

import type { Condition, Comparison, LogicalGroup, RuleVariable } from "@/lib/rules-types";
import { ComparisonEditor } from "./ComparisonEditor";
import { GroupEditor } from "./GroupEditor";

export function freshComparison(): Comparison {
  return { left: { lit: "" }, op: "==", right: { lit: "" } };
}

export function freshGroup(): LogicalGroup {
  return { op: "AND", children: [] };
}

export function freshCondition(): Condition {
  return { kind: "comparison", comparison: freshComparison() };
}

interface Props {
  condition: Condition;
  variables: RuleVariable[];
  onChange: (next: Condition) => void;
  // depth guards the GroupEditor's recursive render — same counter as RuleNodeEditor
  depth?: number;
}

export function ConditionEditor({ condition, variables, onChange, depth = 0 }: Props) {
  function switchKind(next: "comparison" | "group") {
    if (next === condition.kind) return;
    if (next === "comparison") {
      onChange({ kind: "comparison", comparison: freshComparison() });
    } else {
      onChange({ kind: "group", group: freshGroup() });
    }
  }

  return (
    <div data-testid="condition-editor" className="rounded border border-zinc-200 p-2">
      {/* Kind toggle */}
      <div className="mb-2 flex gap-1">
        {(["comparison", "group"] as const).map((k) => (
          <button
            key={k}
            type="button"
            data-testid={`condition-kind-${k}`}
            onClick={() => switchKind(k)}
            className={
              "rounded px-2 py-0.5 text-xs font-medium " +
              (condition.kind === k
                ? "bg-blue-100 text-blue-700"
                : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200")
            }
          >
            {k}
          </button>
        ))}
      </div>

      {condition.kind === "comparison" && condition.comparison ? (
        <ComparisonEditor
          comparison={condition.comparison}
          variables={variables}
          onChange={(next) => onChange({ kind: "comparison", comparison: next })}
        />
      ) : null}

      {condition.kind === "group" && condition.group ? (
        <GroupEditor
          group={condition.group}
          variables={variables}
          onChange={(next) => onChange({ kind: "group", group: next })}
          depth={depth}
        />
      ) : null}
    </div>
  );
}
