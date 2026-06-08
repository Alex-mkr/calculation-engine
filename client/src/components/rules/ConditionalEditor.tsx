"use client";

// ConditionalEditor — ordered branch list + else body for a conditional node.
// Branches are added/removed/reordered here; body recursion is in BranchEditor.

import type { Branch, ConditionalBody, RuleNode, RuleVariable } from "@/lib/rules-types";
import { freshCondition } from "./ConditionEditor";
import { BranchEditor } from "./BranchEditor";
import { RuleNodeEditor } from "./RuleNodeEditor";

function freshBranch(): Branch {
  return {
    condition: freshCondition(),
    body: { kind: "formula", formula: { expr: "" } },
  };
}

interface Props {
  conditional: ConditionalBody;
  variables: RuleVariable[];
  depth: number;
  onChange: (next: ConditionalBody) => void;
}

export function ConditionalEditor({ conditional, variables, depth, onChange }: Props) {
  function addBranch() {
    onChange({ ...conditional, branches: [...conditional.branches, freshBranch()] });
  }

  function removeBranch(idx: number) {
    onChange({
      ...conditional,
      branches: conditional.branches.filter((_, i) => i !== idx),
    });
  }

  function updateBranch(idx: number, next: Branch) {
    onChange({
      ...conditional,
      branches: conditional.branches.map((b, i) => (i === idx ? next : b)),
    });
  }

  function moveBranch(from: number, to: number) {
    const next = [...conditional.branches];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    onChange({ ...conditional, branches: next });
  }

  function updateElse(next: RuleNode) {
    onChange({ ...conditional, else: next });
  }

  return (
    <div data-testid="conditional-editor" className="flex flex-col gap-3">
      {/* Branches */}
      {conditional.branches.map((branch, idx) => (
        <BranchEditor
          key={idx}
          branch={branch}
          variables={variables}
          index={idx}
          total={conditional.branches.length}
          depth={depth}
          onChange={(next) => updateBranch(idx, next)}
          onMoveUp={() => moveBranch(idx, idx - 1)}
          onMoveDown={() => moveBranch(idx, idx + 1)}
          onRemove={() => removeBranch(idx)}
        />
      ))}

      <button
        type="button"
        data-testid="conditional-add-branch"
        onClick={addBranch}
        className="self-start rounded border border-zinc-300 px-3 py-1 text-sm hover:bg-zinc-50"
      >
        + Add branch
      </button>

      {/* Else body */}
      <div
        data-testid="conditional-else"
        className="rounded border border-zinc-200 bg-zinc-50 p-3"
      >
        <p className="mb-2 text-xs font-semibold text-zinc-600">ELSE</p>
        <div className="ml-2 border-l border-zinc-300 pl-3">
          <RuleNodeEditor
            node={conditional.else}
            variables={variables}
            onChange={updateElse}
            depth={depth + 1}
          />
        </div>
      </div>
    </div>
  );
}
