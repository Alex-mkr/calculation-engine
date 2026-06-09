// Shared types for the API client layer.
// Mirrors the backend's api.Envelope and domain types.

// ─── Error envelope ────────────────────────────────────────────────────────

export interface FieldError {
  path: string;
  code: string;
  message: string;
}

export interface APIError {
  code: string;
  message: string;
  errors: FieldError[];
}

// Top-level error code constants (mirrors server/internal/api/errors.go).
export const ERROR_CODES = {
  VALIDATION_FAILED: "VALIDATION_FAILED",
  NOT_FOUND: "NOT_FOUND",
  CONFLICT: "CONFLICT",
  IN_USE: "IN_USE",
  DUPLICATE_KEY: "DUPLICATE_KEY",
  INVALID_JSON: "INVALID_JSON",
  UNAUTHENTICATED: "UNAUTHENTICATED",
  INTERNAL: "INTERNAL_ERROR",
  // Client-synthesized — never emitted by the server.
  NETWORK: "NETWORK",
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

// ─── Envelope ─────────────────────────────────────────────────────────────

/** The outer JSON wrapper the server always returns on success. */
export interface Envelope<T> {
  data: T;
}

// ─── Result ───────────────────────────────────────────────────────────────

/** Discriminated result — never throws on 4xx/5xx. */
export type Result<T> =
  | { data: T; error?: undefined }
  | { data?: undefined; error: APIError };

export function isOk<T>(r: Result<T>): r is { data: T; error?: undefined } {
  return r.error === undefined;
}

// ─── Variable types ────────────────────────────────────────────────────────

export type VarType =
  | "string"
  | "float"
  | "array_string"
  | "enum_string"
  | "enum_float"
  | "record_list";

export interface EnumOption {
  key: string;
  value: unknown;
}

export interface RecordField {
  key: string;
  type: "string" | "float";
}

// ─── Rule node types ───────────────────────────────────────────────────────

export type RuleNodeKind = "formula" | "formula_ref" | "conditional";
export type ComparisonOp = "==" | "!=" | "<" | "<=" | ">" | ">=" | "IN" | "IS";

export interface Operand {
  var?: string;
  lit?: unknown;
  lits?: unknown[];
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
  else: RuleNode;
}

export interface RuleNode {
  kind: RuleNodeKind;
  formula?: { expr: string };
  formulaRef?: string;
  conditional?: ConditionalBody;
}
