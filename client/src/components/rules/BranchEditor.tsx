"use client";

// BranchEditor — one conditional branch: condition + body (recursive RuleNode).
// Move-up / Move-down / Remove buttons live here; the parent passes handlers.

import type { Branch, RuleVariable } from "@/lib/rules-types";
import { ConditionEditor } from "./ConditionEditor";

// RuleNodeEditor is imported lazily via forwardRef to avoid circular-import issues
// at module load time. The actual import happens at the component level.
import { RuleNodeEditor } from "./RuleNodeEditor";

interface Props {
  branch: Branch;
  variables: RuleVariable[];
  index: number;
  total: number;
  depth: number;
  onChange: (next: Branch) => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRemove: () => void;
}

export function BranchEditor({
  branch,
  variables,
  index,
  total,
  depth,
  onChange,
  onMoveUp,
  onMoveDown,
  onRemove,
}: Props) {
  return (
    <div
      data-testid={`branch-editor-${index}`}
      className="rounded border border-zinc-200 bg-zinc-50 p-3"
    >
      {/* Branch toolbar */}
      <div className="mb-2 flex items-center gap-2 text-xs">
        <span className="font-semibold text-zinc-600">Branch {index + 1}</span>
        <div className="flex gap-1">
          <button
            type="button"
            data-testid={`branch-move-up-${index}`}
            onClick={onMoveUp}
            disabled={index === 0}
            className="rounded border border-zinc-300 px-2 py-0.5 hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40"
            aria-label={`Move branch ${index + 1} up`}
          >
            ↑
          </button>
          <button
            type="button"
            data-testid={`branch-move-down-${index}`}
            onClick={onMoveDown}
            disabled={index === total - 1}
            className="rounded border border-zinc-300 px-2 py-0.5 hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40"
            aria-label={`Move branch ${index + 1} down`}
          >
            ↓
          </button>
          <button
            type="button"
            data-testid={`branch-remove-${index}`}
            onClick={onRemove}
            className="rounded border border-red-300 px-2 py-0.5 text-red-700 hover:bg-red-50"
            aria-label={`Remove branch ${index + 1}`}
          >
            Remove
          </button>
        </div>
      </div>

      {/* Condition */}
      <div className="mb-3">
        <p className="mb-1 text-xs font-medium text-zinc-500">IF</p>
        <ConditionEditor
          condition={branch.condition}
          variables={variables}
          onChange={(nextCond) => onChange({ ...branch, condition: nextCond })}
          depth={depth}
        />
      </div>

      {/* Body (recursive) */}
      <div>
        <p className="mb-1 text-xs font-medium text-zinc-500">THEN</p>
        <div className="ml-2 border-l border-blue-200 pl-3">
          <RuleNodeEditor
            node={branch.body}
            variables={variables}
            onChange={(nextBody) => onChange({ ...branch, body: nextBody })}
            depth={depth + 1}
          />
        </div>
      </div>
    </div>
  );
}
