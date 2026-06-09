// UI-layer node shapes used by the logic builder.
// These mirror mockup/data.jsx's newLeaf / newBranch / newComparison / newGroup.
// They live only in the UI layer; transform.ts converts them to/from the
// backend's RuleNode / Condition shapes.

// ─── Node factories ────────────────────────────────────────────────────────────

let _idCounter = 0;
export function uid(): string {
  return `ui_${++_idCounter}_${Math.random().toString(36).slice(2, 7)}`;
}

// ─── UI node types ─────────────────────────────────────────────────────────────

export interface UILeaf {
  id: string;
  kind: "leaf";
  formula: string;
}

export interface UIBranch {
  id: string;
  kind: "branch";
  condition: UIGroup;
  then: UINode;
  otherwise: UINode;
}

export type UINode = UILeaf | UIBranch;

// ─── UI condition types ────────────────────────────────────────────────────────

export interface UIComparison {
  id: string;
  kind: "cmp";
  variable: string;
  operator: string;
  value: string;
  list: string[];
}

export interface UIGroup {
  id: string;
  kind: "group";
  op: "AND" | "OR";
  children: UICondition[];
}

export type UICondition = UIComparison | UIGroup;

// ─── Factories ────────────────────────────────────────────────────────────────

export function newLeaf(formula = ""): UILeaf {
  return { id: uid(), kind: "leaf", formula };
}

export function newBranch(): UIBranch {
  return {
    id: uid(),
    kind: "branch",
    condition: newGroup("AND"),
    then: newLeaf(""),
    otherwise: newLeaf(""),
  };
}

export function newComparison(variable = ""): UIComparison {
  return { id: uid(), kind: "cmp", variable, operator: "==", value: "", list: [] };
}

export function newGroup(op: "AND" | "OR" = "AND"): UIGroup {
  return { id: uid(), kind: "group", op, children: [] };
}
