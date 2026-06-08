"use client";

// RuleNodeEditor — the recursive entry for a single RuleNode.
// Renders a kind-switcher toolbar, then delegates to the appropriate leaf editor.
// Switching kinds wipes existing state after a confirm() when there is meaningful
// existing content, so the author doesn't lose work silently.

import type { ConditionalBody, RuleNode, RuleNodeKind, RuleVariable } from "@/lib/rules-types";
import { freshCondition } from "./ConditionEditor";
import { FormulaEditor } from "./FormulaEditor";
import { FormulaRefEditor } from "./FormulaRefEditor";
import { ConditionalEditor } from "./ConditionalEditor";

export const MAX_DEPTH = 20;

function freshConditional(): ConditionalBody {
  return {
    branches: [
      {
        condition: freshCondition(),
        body: { kind: "formula", formula: { expr: "" } },
      },
    ],
    else: { kind: "formula", formula: { expr: "" } },
  };
}

function defaultNodeForKind(kind: RuleNodeKind): RuleNode {
  if (kind === "formula") return { kind: "formula", formula: { expr: "" } };
  if (kind === "formula_ref") return { kind: "formula_ref", formulaRef: "" };
  return { kind: "conditional", conditional: freshConditional() };
}

// Returns true if the node has non-trivial state worth warning about before discard.
function isNonTrivial(node: RuleNode): boolean {
  if (node.kind === "formula") return (node.formula?.expr ?? "").trim().length > 0;
  if (node.kind === "formula_ref") return (node.formulaRef ?? "").trim().length > 0;
  // Conditionals are always considered non-trivial when they exist.
  if (node.kind === "conditional") return true;
  return false;
}

interface Props {
  node: RuleNode | null;
  variables: RuleVariable[];
  onChange: (next: RuleNode) => void;
  depth?: number;
}

export function RuleNodeEditor({ node, variables, onChange, depth = 0 }: Props) {
  // Null node: show the start affordance.
  if (node === null) {
    return (
      <div data-testid="rule-node-empty" className="flex flex-col gap-2 p-2">
        <p className="text-sm text-zinc-500">Empty rule tree — start by choosing a root kind.</p>
        <div className="flex gap-2">
          {(["formula", "formula_ref", "conditional"] as RuleNodeKind[]).map((k) => (
            <button
              key={k}
              type="button"
              data-testid={`rule-node-start-${k}`}
              onClick={() => onChange(defaultNodeForKind(k))}
              className="rounded border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-50"
            >
              {k}
            </button>
          ))}
        </div>
      </div>
    );
  }

  // Max depth guard.
  if (depth >= MAX_DEPTH) {
    return (
      <div
        data-testid="rule-node-max-depth"
        className="rounded border border-amber-300 bg-amber-50 p-2 text-xs text-amber-800"
      >
        Maximum nesting depth ({MAX_DEPTH}) reached. Simplify the rule tree to add more nesting.
      </div>
    );
  }

  function switchKind(next: RuleNodeKind) {
    if (next === node!.kind) return;
    if (isNonTrivial(node!)) {
      const ok = window.confirm(
        `Switch to "${next}"? The current ${node!.kind} content will be discarded.`,
      );
      if (!ok) return;
    }
    onChange(defaultNodeForKind(next));
  }

  return (
    <div
      data-testid={`rule-node-editor-${depth}`}
      className="flex flex-col gap-2"
    >
      {/* Kind switcher */}
      <div className="flex gap-1">
        {(["formula", "formula_ref", "conditional"] as RuleNodeKind[]).map((k) => (
          <button
            key={k}
            type="button"
            data-testid={`rule-node-kind-${k}`}
            onClick={() => switchKind(k)}
            className={
              "rounded px-2 py-0.5 text-xs font-medium " +
              (node.kind === k
                ? "bg-blue-100 text-blue-700"
                : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200")
            }
          >
            {k}
          </button>
        ))}
      </div>

      {/* Body */}
      {node.kind === "formula" ? (
        <FormulaEditor
          expr={node.formula?.expr ?? ""}
          variables={variables}
          onChange={(expr) => onChange({ kind: "formula", formula: { expr } })}
        />
      ) : null}

      {node.kind === "formula_ref" ? (
        <FormulaRefEditor
          refId={node.formulaRef ?? ""}
          onChange={(refId) => onChange({ kind: "formula_ref", formulaRef: refId })}
        />
      ) : null}

      {node.kind === "conditional" && node.conditional ? (
        <ConditionalEditor
          conditional={node.conditional}
          variables={variables}
          depth={depth}
          onChange={(next) => onChange({ kind: "conditional", conditional: next })}
        />
      ) : null}
    </div>
  );
}
