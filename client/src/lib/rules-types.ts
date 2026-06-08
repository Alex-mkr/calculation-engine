// Domain types for the Rules surface. These mirror the Go domain types in
// server/internal/domain/ — keep them in sync when the backend contract changes.
// Result<T> is re-exported from domain-types.ts; do not declare a second envelope.

export type { Result } from "./domain-types";
import type { FieldError, Result } from "./domain-types";
import type { RecordField, VarType } from "./domain-types";

// ─── Rule tree ────────────────────────────────────────────────────────────────

export type RuleStatus = "draft" | "published";

export type RuleNodeKind = "formula" | "formula_ref" | "conditional";

export interface FormulaBody {
  expr: string;
}

export type ComparisonOp = "==" | "!=" | "<" | "<=" | ">" | ">=" | "IN" | "IS";

// Operand mirrors domain.Operand: exactly one of var/lit/lits is set.
export interface Operand {
  var?: string;
  lit?: unknown; // float | string literal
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
  // VarType from domain-types: "string" | "float" | "array_string" | "record_list"
  type: VarType;
  required: boolean;
  default?: unknown;
  isEnum: boolean;
  options: Array<{ key: string; value: unknown }>; // empty unless isEnum
  fields?: RecordField[]; // present when type === "record_list"
}

// ─── Rule aggregate ───────────────────────────────────────────────────────────

export interface Rule {
  id: string;
  key: string; // URL-safe key for the Integration API (e.g. "premium_pricing")
  companyId: string; // tenancy field — set at create, immutable thereafter
  name: string;
  status: RuleStatus;
  version: number; // latest published version number (0 = never published)
  variables: RuleVariable[];
  ruleTree: RuleNode | null; // null = empty draft
  createdAt: string; // ISO-8601 UTC
  updatedAt: string; // ISO-8601 UTC
}

// ─── Request shapes ───────────────────────────────────────────────────────────

export interface CreateRuleRequest {
  // companyId is provided via the X-Company-Id header in the real client;
  // the stub uses it directly.
  companyId: string;
  // key is optional — the server and stub both auto-slug from name when omitted.
  key?: string;
  name: string;
}

export interface UpdateRuleRequest {
  name?: string;
  variables?: RuleVariable[];
  ruleTree?: RuleNode | null;
}

// ─── Validate response ────────────────────────────────────────────────────────

export interface ValidateResponse {
  valid: boolean;
  errors: FieldError[];
}

// ─── Evaluate request/response ────────────────────────────────────────────────

export interface EvaluateRequest {
  caseType?: string;
  variables: Record<string, unknown>;
  trace?: boolean;
}

export interface TraceNode {
  path?: string;
  matchedBranch?: number;
  conditions?: Array<{ path: string; result: boolean }>;
  formula?: string;
  resolvedVars?: Record<string, unknown>;
}

export interface EvaluateResponse {
  value: string; // decimal string, e.g. "4500.00"
  ruleVersion: number;
  trace?: TraceNode;
}

// ─── Client interface ─────────────────────────────────────────────────────────
// Satisfied by the localStorage stub (test helper) and the real fetch-backed client.

export interface RulesClient {
  list(): Promise<Result<{ rules: Rule[] }>>;
  get(id: string): Promise<Result<Rule>>;
  create(req: CreateRuleRequest): Promise<Result<Rule>>;
  update(id: string, req: UpdateRuleRequest): Promise<Result<Rule>>;
  validate(id: string, body: UpdateRuleRequest): Promise<Result<ValidateResponse>>;
  publish(id: string): Promise<Result<Rule>>;
  evaluate(key: string, body: EvaluateRequest): Promise<Result<EvaluateResponse>>;
}
