// transform.ts — single source of truth for UI ↔ backend shape conversion.
//
// UI shape: { kind: leaf | branch, condition/then/otherwise, cmp/group }
//   (from mockup/data.jsx factories)
// Backend shape: RuleNode (formula | conditional) + Condition (comparison | group)
//   (from SPEC.md §7.1 + §7.2, mirrored in client/src/lib/api/types.ts)
//
// The mapping for the tricky cases:
//   UI "branch" (single IF/THEN/ELSE) → backend "conditional" with branches[]
//   Chained ELSE-IF: UI branch.otherwise.kind === 'branch' →
//     backend branches = [first cond + body, ...collected from otherwise chain]
//     + else = terminal leaf body

import type { RuleNode, Condition } from "@/lib/api/types";
import {
  newLeaf,
  newBranch,
  newComparison,
  newGroup,
  uid,
  type UINode,
  type UILeaf,
  type UIBranch,
  type UICondition,
  type UIComparison,
  type UIGroup,
} from "./uiTypes";

// ─── uiToBackend ──────────────────────────────────────────────────────────────

/**
 * Convert a UI node tree to the backend RuleNode shape.
 * A chain of branch.otherwise.kind === 'branch' becomes multiple entries in
 * the conditional's branches array, which is how the backend models ELSE-IF.
 */
export function uiToBackend(node: UINode): RuleNode {
  if (node.kind === "leaf") {
    return {
      kind: "formula",
      formula: { expr: node.formula },
    };
  }

  // Collect ELSE-IF chain into branches array
  const branches: Array<{ condition: Condition; body: RuleNode }> = [];
  let current: UINode = node;

  while (current.kind === "branch") {
    branches.push({
      condition: conditionToBackend(current.condition),
      body: uiToBackend(current.then),
    });
    current = current.otherwise;
  }

  // current is now the terminal leaf (the final ELSE)
  return {
    kind: "conditional",
    conditional: {
      branches,
      else: uiToBackend(current),
    },
  };
}

function conditionToBackend(cond: UICondition): Condition {
  if (cond.kind === "cmp") {
    return comparisonToBackend(cond);
  }
  // group
  return {
    kind: "group",
    group: {
      op: cond.op,
      children: cond.children.map(conditionToBackend),
    },
  };
}

function comparisonToBackend(cmp: UIComparison): Condition {
  const op = cmp.operator;
  // IN / IS use literal list on the right
  if (op === "IN" || op === "IS") {
    return {
      kind: "comparison",
      comparison: {
        left: { var: cmp.variable },
        op: op as "IN" | "IS",
        right: { lits: cmp.list },
      },
    };
  }
  // Single literal — try to coerce to number if it looks numeric
  const litRaw: string | number =
    cmp.value !== "" && !isNaN(Number(cmp.value))
      ? Number(cmp.value)
      : cmp.value;
  return {
    kind: "comparison",
    comparison: {
      left: { var: cmp.variable },
      op: op as Condition["comparison"] extends { op: infer O } ? O : never,
      right: { lit: litRaw },
    },
  };
}

// ─── backendToUI ──────────────────────────────────────────────────────────────

/**
 * Convert a backend RuleNode to the UI node shape.
 * A conditional with multiple branches is flattened into a chain of
 * UIBranch nodes (branch.otherwise.kind === 'branch' for ELSE-IF).
 */
export function backendToUI(node: RuleNode): UINode {
  if (node.kind === "formula" || node.kind === "formula_ref") {
    return newLeaf(node.formula?.expr ?? "");
  }

  if (node.kind === "conditional" && node.conditional) {
    const { branches, else: elseNode } = node.conditional;
    const terminalLeaf = backendToUI(elseNode);

    // Build the chain from right-to-left: last ELSE-IF wraps the terminal,
    // then each branch wraps the next.
    let otherwise: UINode = terminalLeaf;
    for (let i = branches.length - 1; i >= 0; i--) {
      const b = branches[i];
      // The UI model requires a UIGroup on branch.condition. If the backend
      // stores a bare comparison at the branch level, wrap it in a group.
      const rawCond = conditionToUI(b.condition);
      const groupCond: UIGroup =
        rawCond.kind === "group"
          ? rawCond
          : { id: uid(), kind: "group", op: "AND", children: [rawCond] };
      otherwise = {
        id: uid(),
        kind: "branch",
        condition: groupCond,
        then: backendToUI(b.body),
        otherwise,
      } satisfies UIBranch;
    }

    // If there were no branches, return a leaf (degenerate conditional)
    if (branches.length === 0) return terminalLeaf;

    // The outermost node is the first branch
    return otherwise;
  }

  // Fallback: treat as empty leaf
  return newLeaf("");
}

function conditionToUI(cond: Condition): UICondition {
  if (cond.kind === "comparison" && cond.comparison) {
    return comparisonToUI(cond);
  }
  if (cond.kind === "group" && cond.group) {
    return {
      id: uid(),
      kind: "group",
      op: cond.group.op,
      children: cond.group.children.map(conditionToUI),
    } satisfies UIGroup;
  }
  // Fallback: empty comparison
  return newComparison("");
}

function comparisonToUI(cond: Condition): UIComparison {
  const cmp = cond.comparison!;
  const variable = cmp.left.var ?? "";
  const op = cmp.op;

  if (op === "IN" || op === "IS") {
    return {
      id: uid(),
      kind: "cmp",
      variable,
      operator: op,
      value: "",
      list: (cmp.right.lits ?? []).map(String),
    };
  }

  return {
    id: uid(),
    kind: "cmp",
    variable,
    operator: op,
    value: cmp.right.lit != null ? String(cmp.right.lit) : "",
    list: [],
  };
}

// ─── Path → node ID map ───────────────────────────────────────────────────────

/**
 * Build a mapping from backend JSON path strings to UI node IDs.
 * Used to paint errors returned by saveDraft / validate against the
 * correct component.
 *
 * Paths produced by the backend validator follow the pattern:
 *   conditional.branches[0].body.formula.expr
 *   conditional.branches[0].condition.comparison.left
 *   etc.
 *
 * This function walks the UI tree and records the id at every path segment.
 */
export function buildPathMap(node: UINode, prefix = ""): Map<string, string> {
  const map = new Map<string, string>();
  const p = prefix || "root";

  map.set(p, node.id);

  if (node.kind === "leaf") {
    map.set(`${p}.formula.expr`, node.id);
    map.set(`${p}.formula`, node.id);
    return map;
  }

  // branch → contributes to conditional prefix
  const condPrefix = prefix ? `${prefix}.conditional` : "conditional";

  // Collect the ELSE-IF chain so we know the branch indices
  const chain: UIBranch[] = [];
  let current: UINode = node;
  while (current.kind === "branch") {
    chain.push(current);
    current = current.otherwise;
  }

  chain.forEach((b, i) => {
    const bpfx = `${condPrefix}.branches[${i}]`;
    map.set(bpfx, b.id);
    map.set(`${bpfx}.condition`, b.condition.id);
    // Recurse into condition children
    mergeConditionMap(b.condition, `${bpfx}.condition`, map);
    // Recurse into body (= then)
    const bodyMap = buildPathMap(b.then, `${bpfx}.body`);
    for (const [k, v] of bodyMap) map.set(k, v);
  });

  // Terminal ELSE
  const elseMap = buildPathMap(current, `${condPrefix}.else`);
  for (const [k, v] of elseMap) map.set(k, v);

  return map;
}

function mergeConditionMap(
  cond: UICondition,
  prefix: string,
  map: Map<string, string>,
): void {
  map.set(prefix, cond.id);
  if (cond.kind === "group") {
    cond.children.forEach((child, i) => {
      mergeConditionMap(child, `${prefix}.children[${i}]`, map);
    });
  }
}

// ─── Re-export UI factories so callers only import from transform.ts ──────────
export { newLeaf, newBranch, newComparison, newGroup };
export type { UINode, UILeaf, UIBranch, UICondition, UIComparison, UIGroup };
