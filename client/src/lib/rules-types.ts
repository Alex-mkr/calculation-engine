// Domain types for the Rules surface. These mirror the Go domain types in
// server/internal/domain/ — keep them in sync when the backend contract changes.
// Result<T> is re-exported from domain-types.ts; do not declare a second envelope.

export type { Result } from "./domain-types";
import type { Result } from "./domain-types";

// ─── Rule tree ────────────────────────────────────────────────────────────────

export type RuleStatus = "draft"; // "published" added when backend lands

export type RuleNodeKind = "formula" | "formula_ref" | "conditional";

export interface FormulaBody {
  expr: string;
}

export type ComparisonOp = "==" | "!=" | "<" | "<=" | ">" | ">=" | "IN" | "IS";

// Operand mirrors domain.Operand: exactly one of var/lit/lits is set.
export interface Operand {
  var?: string;
  lit?: unknown; // int | string literal
  lits?: unknown[]; // list literal for IN / IS
}

export interface Comparison {
  left: Operand;
  op: ComparisonOp;
  right: Operand;
}

export interface LogicalGroup {
  op: "AND" | "OR";
  children: Condition[];
}

export interface Condition {
  kind: "comparison" | "group";
  comparison?: Comparison;
  group?: LogicalGroup;
}

export interface Branch {
  condition: Condition;
  body: RuleNode;
}

export interface ConditionalBody {
  branches: Branch[];
  else: RuleNode; // always required — there is always a fall-through
}

export interface RuleNode {
  kind: RuleNodeKind;
  formula?: FormulaBody;
  formulaRef?: string; // references another definition by ID
  conditional?: ConditionalBody;
}

// ─── Per-rule variable ────────────────────────────────────────────────────────
// Scoped to a single rule, not the company-wide Variable in domain-types.ts.
// Shares the same shape so the existing variable components can be reused later.

export interface RuleVariable {
  key: string; // ident matching [A-Za-z_][A-Za-z0-9_]*
  name: string;
  type: "string" | "integer" | "array_string";
  required: boolean;
  default?: unknown;
  isEnum: boolean;
  options: Array<{ key: string; value: unknown }>; // empty unless isEnum
}

// ─── Rule aggregate ───────────────────────────────────────────────────────────

export interface Rule {
  id: string; // crypto.randomUUID()
  companyId: string; // tenancy field — set at create, immutable thereafter
  name: string;
  status: RuleStatus;
  variables: RuleVariable[];
  ruleTree: RuleNode | null; // null = empty draft
  createdAt: string; // ISO-8601 UTC
  updatedAt: string; // ISO-8601 UTC
}

// ─── Request shapes ───────────────────────────────────────────────────────────

export interface CreateRuleRequest {
  companyId: string;
  name: string;
}

export interface UpdateRuleRequest {
  name?: string;
  variables?: RuleVariable[];
  ruleTree?: RuleNode | null;
}

// ─── Client interface ─────────────────────────────────────────────────────────
// Satisfied by the localStorage stub now; a real fetch-backed client later.

export interface RulesClient {
  list(): Promise<Result<{ rules: Rule[] }>>;
  get(id: string): Promise<Result<Rule>>;
  create(req: CreateRuleRequest): Promise<Result<Rule>>;
  update(id: string, req: UpdateRuleRequest): Promise<Result<Rule>>;
}
