// Configuration API — /v1/definitions
// Mirrors backend handlers in server/internal/api/config/definitions*.go

import { apiFetch } from "./http";
import type { Result, RuleNode, VarType, EnumOption, RecordField } from "./types";

// ─── Wire shapes ─────────────────────────────────────────────────────────────

export interface DefinitionVariable {
  id?: string;
  key: string;
  name: string;
  type: VarType;
  required: boolean;
  default?: unknown;
  isEnum: boolean;
  options: EnumOption[];
  fields?: RecordField[];
  description?: string;
  elements?: string[];
}

export interface DefinitionVersion {
  version: number;
  status: "draft" | "published";
  ruleTree: RuleNode | null;
  variables: DefinitionVariable[];
}

// Single version row as returned in `draft` and inside `versions[]` on the
// definition-detail endpoint. The Configuration API serialises the rule tree
// here, never on the parent Definition object — see
// server/internal/api/config/definitions.go VersionResponse.
export interface VersionRow {
  id: string;
  version: number;
  status: "draft" | "published" | "archived";
  ruleTree: RuleNode | null;
  referencedVars: string[];
  createdAt: string;
}

export interface Definition {
  id: string;
  key: string;
  name: string;
  description: string;
  companyId: string;
  createdAt: string;
  updatedAt?: string;
  // Detail-endpoint layout (GET /v1/definitions/{id}): the open draft (if any)
  // plus the full version history. The rule tree lives on `draft.ruleTree`,
  // NOT at the top level.
  draft?: VersionRow | null;
  versions?: VersionRow[];
  // Legacy/list-endpoint flat layout — kept optional for backwards-compat
  // with the rules list response that doesn't fan out per-version.
  latestVersion?: DefinitionVersion;
  version?: number;
  status?: "draft" | "published";
  ruleTree?: RuleNode | null;
  variables?: DefinitionVariable[];
}

export interface DefinitionListResponse {
  definitions: Definition[];
}

// ─── Request shapes ───────────────────────────────────────────────────────────

export interface CreateDefinitionRequest {
  key?: string;
  name: string;
  description?: string;
  companyId?: string;
}

export interface UpdateDefinitionRequest {
  name?: string;
  description?: string;
  companyId?: string;
}

export interface SaveDraftRequest {
  ruleTree?: RuleNode | null;
  variables?: DefinitionVariable[];
}

export interface ValidateRequest {
  ruleTree?: RuleNode | null;
  variables?: DefinitionVariable[];
}

export interface ValidateResponse {
  valid: boolean;
  errors: Array<{ path: string; code: string; message: string }>;
}

export interface EvaluatePreviewRequest {
  caseType?: string;
  variables: Record<string, unknown>;
  trace?: boolean;
}

// BranchTrace mirrors engine.BranchTrace in server/internal/engine/evaluate.go
export interface BranchTrace {
  path: string;
  matchedBranch: number; // -1 = else branch
  condition: boolean;
}

// Trace mirrors engine.Trace — the top-level trace object returned by the engine.
export interface Trace {
  branches?: BranchTrace[];
  formula?: string;
  value?: string;
}

// Legacy alias kept for callers that imported TraceNode by name.
export type TraceNode = Trace;

export interface EvaluatePreviewResponse {
  value: string;
  trace?: Trace;
}

// ─── Resource ─────────────────────────────────────────────────────────────────

export const definitions = {
  list(): Promise<Result<DefinitionListResponse>> {
    return apiFetch<DefinitionListResponse>("/v1/definitions");
  },

  get(id: string): Promise<Result<Definition>> {
    return apiFetch<Definition>(`/v1/definitions/${encodeURIComponent(id)}`);
  },

  create(req: CreateDefinitionRequest): Promise<Result<Definition>> {
    return apiFetch<Definition>("/v1/definitions", {
      method: "POST",
      body: req,
    });
  },

  update(id: string, req: UpdateDefinitionRequest): Promise<Result<Definition>> {
    return apiFetch<Definition>(`/v1/definitions/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: req,
    });
  },

  delete(id: string): Promise<Result<void>> {
    return apiFetch<void>(`/v1/definitions/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },

  saveDraft(id: string, req: SaveDraftRequest): Promise<Result<Definition>> {
    return apiFetch<Definition>(
      `/v1/definitions/${encodeURIComponent(id)}/draft`,
      { method: "PUT", body: req },
    );
  },

  validate(id: string, req: ValidateRequest): Promise<Result<ValidateResponse>> {
    return apiFetch<ValidateResponse>(
      `/v1/definitions/${encodeURIComponent(id)}/validate`,
      { method: "POST", body: req },
    );
  },

  publish(id: string): Promise<Result<Definition>> {
    return apiFetch<Definition>(
      `/v1/definitions/${encodeURIComponent(id)}/publish`,
      { method: "POST" },
    );
  },

  evaluatePreview(
    id: string,
    req: EvaluatePreviewRequest,
  ): Promise<Result<EvaluatePreviewResponse>> {
    return apiFetch<EvaluatePreviewResponse>(
      `/v1/definitions/${encodeURIComponent(id)}/evaluate-preview`,
      { method: "POST", body: req },
    );
  },

  // Integration API — the public surface other systems hit. Sharing the
  // typed client lets the docs modal pre-fill the rule-key picker with the
  // user's actual published keys.
  listIntegration(): Promise<Result<IntegrationListResponse>> {
    return apiFetch<IntegrationListResponse>("/v1/integration/rules");
  },
};

export interface IntegrationRuleSummary {
  key: string;
  name: string;
  version: number;
  description: string;
  companyId: string;
}

export interface IntegrationListResponse {
  rules: IntegrationRuleSummary[];
}
