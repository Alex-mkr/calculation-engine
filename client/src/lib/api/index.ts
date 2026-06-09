// Public surface of the API client.
// All consumers import from "@/lib/api".

import { definitions } from "./definitions";
import { variables } from "./variables";
import { caseTypes } from "./caseTypes";

export const api = { definitions, variables, caseTypes };

// Re-export the typed request/response shapes so callers can import types
// without digging into sub-files.
export type { APIError, FieldError, Result, Envelope, ERROR_CODES } from "./types";
export { isOk, ERROR_CODES as API_ERROR_CODES } from "./types";

export type {
  Definition,
  DefinitionListResponse,
  DefinitionVariable,
  DefinitionVersion,
  CreateDefinitionRequest,
  UpdateDefinitionRequest,
  SaveDraftRequest,
  ValidateRequest,
  ValidateResponse,
  EvaluatePreviewRequest,
  EvaluatePreviewResponse,
  TraceNode,
  Trace,
  BranchTrace,
} from "./definitions";

export type {
  Variable,
  VariableListResponse,
  CreateVariableRequest,
  UpdateVariableRequest,
} from "./variables";

export type {
  CaseType,
  CaseTypeListResponse,
  CaseTypeValue,
  CreateCaseTypeRequest,
  UpdateCaseTypeRequest,
} from "./caseTypes";

export type {
  VarType,
  EnumOption,
  RecordField,
  RuleNode,
  RuleNodeKind,
  Condition,
  Comparison,
  LogicalGroup,
  Branch,
  ConditionalBody,
  ComparisonOp,
  Operand,
} from "./types";
