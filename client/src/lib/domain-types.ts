// TypeScript mirrors of the Go domain types (server/internal/domain/variable.go)
// and the on-wire DTOs from server/internal/api/config/variables.go and
// server/internal/api/errors.go. Keep in lockstep with the backend — the
// frontend's type safety depends on this being literally identical to what the
// server emits.

// VarType is the declared data type of a variable. See SPEC §7.4 and FR-23.
// BUSINESS_CASE.md is the authority for the closed set.
export type VarType = "string" | "float" | "array_string" | "record_list";

// All variable types in their canonical order (matches server/internal/domain.AllVarTypes).
export const VAR_TYPES: readonly VarType[] = [
  "string",
  "float",
  "array_string",
  "record_list",
] as const;

// EnumOption mirrors domain.EnumOption: a human label (key) + an evaluation
// value. Value's runtime shape is constrained by the parent variable's type
// (string | float (number) | string[] for array_string).
export interface EnumOption {
  key: string;
  // unknown rather than any: the caller must narrow before use.
  value: unknown;
}

// RecordField declares one field of each record in a record_list (FR-23).
export interface RecordField {
  key: string;
  type: "string" | "float";
}

// Variable is the response shape for GET/POST/PUT /v1/variables[/id]. The Go
// type wraps Default in json.RawMessage on the wire — at the network boundary
// we receive a JSON-decoded value, so it's unknown until the caller narrows.
export interface Variable {
  id: string;
  key: string;
  name: string;
  type: VarType;
  required: boolean;
  default: unknown;
  isEnum: boolean;
  options: EnumOption[];
  fields: RecordField[]; // present only when type === "record_list"
  createdAt: string;
}

// ListResponse is the wrapper for GET /v1/variables.
export interface ListResponse {
  variables: Variable[];
}

// CreateRequest is the wire-level payload for POST /v1/variables. Mirrors
// validator.CreateRequest. We omit `default` from the type and add it back as
// optional — same trick the backend uses to distinguish omitted from null.
export interface CreateRequest {
  key: string;
  name: string;
  type: VarType;
  required: boolean;
  default?: unknown;
  isEnum: boolean;
  options: EnumOption[];
  fields?: RecordField[];
}

// UpdateRequest mirrors validator.UpdateRequest. key and type are sent as the
// existing values so the server can detect IMMUTABLE_FIELD attempts (and we
// can verify our own UI never tries to change them).
export interface UpdateRequest {
  key: string;
  name: string;
  type: VarType;
  required: boolean;
  default?: unknown;
  isEnum: boolean;
  options: EnumOption[];
  fields?: RecordField[];
}

// ─── Error envelope (api.ErrorBody) ───────────────────────────────────────

// FieldError mirrors api.FieldError — one entry in the structured error
// breakdown for VALIDATION_FAILED responses. `path` is a dotted/indexed
// pointer like "options[1].value" (see validation-paths.ts).
export interface FieldError {
  path: string;
  code: string;
  message: string;
}

// APIError is the inner envelope object. `errors` is omitted by the server when
// the failure isn't field-level (e.g. a plain 404 or 5xx) — we represent that
// as an empty array on the client to keep call-sites uniform.
export interface APIError {
  code: string;
  message: string;
  errors: FieldError[];
}

// Top-level outer-code constants (api.go). Exported so callers branch
// safely on them without typoing magic strings.
export const ERROR_CODES = {
  VALIDATION_FAILED: "VALIDATION_FAILED",
  NOT_FOUND: "NOT_FOUND",
  CONFLICT: "CONFLICT",
  IN_USE: "IN_USE",
  DUPLICATE_KEY: "DUPLICATE_KEY",
  INVALID_JSON: "INVALID_JSON",
  UNAUTHENTICATED: "UNAUTHENTICATED",
  INTERNAL: "INTERNAL_ERROR",
  // Client-side synthesized codes — never emitted by the server.
  NETWORK: "NETWORK",
  NO_COMPANY: "NO_COMPANY",
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

// Field-level error codes from internal/validator/variables.go. Kept here so a
// component can switch on them without importing magic strings.
export const FIELD_ERROR_CODES = {
  INVALID_KEY: "INVALID_KEY",
  INVALID_NAME: "INVALID_NAME",
  INVALID_TYPE: "INVALID_TYPE",
  EMPTY_ENUM: "EMPTY_ENUM",
  OPTIONS_NOT_ALLOWED: "OPTIONS_NOT_ALLOWED",
  INVALID_OPTION_KEY: "INVALID_OPTION_KEY",
  DUPLICATE_OPTION_KEY: "DUPLICATE_OPTION_KEY",
  OPTION_VALUE_TYPE: "OPTION_VALUE_TYPE",
  DUPLICATE_OPTION_VALUE: "DUPLICATE_OPTION_VALUE",
  DEFAULT_TYPE: "DEFAULT_TYPE",
  IMMUTABLE_FIELD: "IMMUTABLE_FIELD",
  INVALID_ARRAY_ITEM_TYPE: "INVALID_ARRAY_ITEM_TYPE",
  MISSING_FIELD: "MISSING_FIELD",
  ENUM_ON_RECORD_LIST: "ENUM_ON_RECORD_LIST",
  FIELDS_REQUIRED: "FIELDS_REQUIRED",
  FIELDS_NOT_ALLOWED: "FIELDS_NOT_ALLOWED",
  INVALID_FIELD_KEY: "INVALID_FIELD_KEY",
  DUPLICATE_FIELD_KEY: "DUPLICATE_FIELD_KEY",
  INVALID_FIELD_TYPE: "INVALID_FIELD_TYPE",
} as const;

// ─── Discriminated result type used by the api-client ─────────────────────

// Result is the `{data} | {error}` contract: we never throw on 4xx/5xx, so
// every call-site is forced by the compiler to branch on which arm came back.
export type Result<T> = { data: T; error?: undefined } | { data?: undefined; error: APIError };

// isOk is a tiny type-guard so callers can write `if (isOk(r)) r.data.foo`.
export function isOk<T>(r: Result<T>): r is { data: T; error?: undefined } {
  return r.error === undefined;
}
