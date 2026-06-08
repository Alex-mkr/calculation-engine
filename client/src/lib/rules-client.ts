// Real fetch-backed implementation of RulesClient. Uses apiFetch so the
// X-Company-Id header is always set from the company store, and errors are
// normalised into the discriminated Result<T> type.
//
// All methods map 1-to-1 onto the Configuration API (§14.1) and the External
// Integration API evaluate endpoint (§14.2).

import { apiFetch } from "./api-client";
import type {
  CreateRuleRequest,
  EvaluateRequest,
  EvaluateResponse,
  Rule,
  RulesClient,
  UpdateRuleRequest,
  ValidateResponse,
} from "./rules-types";
import type { Result } from "./domain-types";

// ─── Wire shapes returned by the server ──────────────────────────────────────
// The server returns a slightly different envelope; we map it to the client Rule
// type here so the rest of the UI never touches raw wire objects.

// The server's definition response nests the latest draft version inline:
// { id, key, name, companyId, createdAt, latestVersion: { version, status,
//   ruleTree, variables } }
interface WireDefinition {
  id: string;
  key: string;
  name: string;
  companyId?: string;
  createdAt: string;
  updatedAt?: string;
  latestVersion?: {
    version: number;
    status: string;
    ruleTree: Rule["ruleTree"];
    variables: Rule["variables"];
  };
  // Flat layout (used in list responses).
  version?: number;
  status?: string;
  ruleTree?: Rule["ruleTree"];
  variables?: Rule["variables"];
}

function wireToRule(d: WireDefinition): Rule {
  const lv = d.latestVersion;
  return {
    id: d.id,
    key: d.key,
    companyId: d.companyId ?? "",
    name: d.name,
    status: (lv?.status ?? d.status ?? "draft") as Rule["status"],
    version: lv?.version ?? d.version ?? 0,
    variables: lv?.variables ?? d.variables ?? [],
    ruleTree: lv?.ruleTree ?? d.ruleTree ?? null,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt ?? d.createdAt,
  };
}

// ─── RulesFetchClient ─────────────────────────────────────────────────────────

class RulesFetchClient implements RulesClient {
  async list(): Promise<Result<{ rules: Rule[] }>> {
    const r = await apiFetch<{ definitions: WireDefinition[] }>("/v1/definitions");
    if (r.error) return r;
    const rules = (r.data.definitions ?? []).map(wireToRule);
    return { data: { rules } };
  }

  async get(id: string): Promise<Result<Rule>> {
    const r = await apiFetch<WireDefinition>(`/v1/definitions/${encodeURIComponent(id)}`);
    if (r.error) return r;
    return { data: wireToRule(r.data) };
  }

  async create(req: CreateRuleRequest): Promise<Result<Rule>> {
    // companyId comes from the X-Company-Id header; we do not send it in the body.
    const body = { key: req.key, name: req.name };
    const r = await apiFetch<WireDefinition>("/v1/definitions", {
      method: "POST",
      body,
    });
    if (r.error) return r;
    return { data: wireToRule(r.data) };
  }

  async update(id: string, req: UpdateRuleRequest): Promise<Result<Rule>> {
    // PUT /v1/definitions/{id}/draft — replaces the draft tree + variables.
    const r = await apiFetch<WireDefinition>(
      `/v1/definitions/${encodeURIComponent(id)}/draft`,
      { method: "PUT", body: req },
    );
    if (r.error) return r;
    return { data: wireToRule(r.data) };
  }

  async validate(id: string, body: UpdateRuleRequest): Promise<Result<ValidateResponse>> {
    return apiFetch<ValidateResponse>(
      `/v1/definitions/${encodeURIComponent(id)}/validate`,
      { method: "POST", body },
    );
  }

  async publish(id: string): Promise<Result<Rule>> {
    const r = await apiFetch<WireDefinition>(
      `/v1/definitions/${encodeURIComponent(id)}/publish`,
      { method: "POST" },
    );
    if (r.error) return r;
    return { data: wireToRule(r.data) };
  }

  async evaluate(key: string, body: EvaluateRequest): Promise<Result<EvaluateResponse>> {
    return apiFetch<EvaluateResponse>(
      `/v1/integration/rules/${encodeURIComponent(key)}/evaluate`,
      { method: "POST", body },
    );
  }
}

// Singleton — pages import this, not the stub.
export const rulesClient: RulesClient = new RulesFetchClient();

// Re-export type so callers can type their props without importing rules-types.
export type { RulesClient };
