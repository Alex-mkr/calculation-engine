"use client";

// GroupEditor — AND/OR toggle + ordered list of child Conditions.
// Each child is a ConditionEditor, enabling recursive group nesting.

import type { Condition, LogicalGroup, RuleVariable } from "@/lib/rules-types";
import { ConditionEditor, freshCondition } from "./ConditionEditor";

interface Props {
  group: LogicalGroup;
  variables: RuleVariable[];
  onChange: (next: LogicalGroup) => void;
  depth?: number;
}

export function GroupEditor({ group, variables, onChange, depth = 0 }: Props) {
  function toggleOp() {
    onChange({ ...group, op: group.op === "AND" ? "OR" : "AND" });
  }

  function addChild() {
    onChange({ ...group, children: [...group.children, freshCondition()] });
  }

  function removeChild(idx: number) {
    onChange({ ...group, children: group.children.filter((_, i) => i !== idx) });
  }

  function updateChild(idx: number, next: Condition) {
    const children = group.children.map((c, i) => (i === idx ? next : c));
    onChange({ ...group, children });
  }

  return (
    <div data-testid="group-editor" className="flex flex-col gap-2">
      {/* AND / OR toggle */}
      <button
        type="button"
        data-testid="group-op-toggle"
        onClick={toggleOp}
        className="self-start rounded border border-zinc-300 px-2 py-0.5 text-xs font-semibold hover:bg-zinc-50"
        aria-label={`Logical operator: ${group.op}. Click to toggle.`}
      >
        {group.op}
      </button>

      {/* Empty group hint */}
      {group.children.length === 0 ? (
        <p className="text-xs text-zinc-500" data-testid="group-empty-hint">
          A group with no children is always false ({group.op}).
        </p>
      ) : null}

      {/* Child conditions */}
      <div className="ml-4 flex flex-col gap-2 border-l border-zinc-200 pl-3">
        {group.children.map((child, idx) => (
          <div key={idx} className="flex items-start gap-2">
            {idx > 0 ? (
              <span className="mt-2 text-xs font-semibold text-zinc-400">{group.op}</span>
            ) : null}
            <div className="flex-1">
              <ConditionEditor
                condition={child}
                variables={variables}
                onChange={(next) => updateChild(idx, next)}
                depth={depth + 1}
              />
            </div>
            <button
              type="button"
              data-testid={`group-remove-child-${idx}`}
              onClick={() => removeChild(idx)}
              className="mt-1 rounded border border-red-300 px-2 py-0.5 text-xs text-red-700 hover:bg-red-50"
              aria-label={`Remove condition ${idx + 1}`}
            >
              ×
            </button>
          </div>
        ))}
      </div>

      <button
        type="button"
        data-testid="group-add-child"
        onClick={addChild}
        className="self-start rounded border border-zinc-300 px-2 py-0.5 text-xs hover:bg-zinc-50"
      >
        + Add condition
      </button>
    </div>
  );
}
