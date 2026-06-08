// Fetch-backed client for the Case Types Configuration API (§14.1).
// These endpoints are CRUD over /v1/case-types — master data that supplies
// typed key:value sets used during rule evaluation.
//
// The backend routes for case-types are planned but not yet landed; this client
// is stubbed to compile and is wired to the real API when the backend is ready.

import { apiFetch } from "./api-client";
import type { Result } from "./domain-types";

// ─── Domain types ─────────────────────────────────────────────────────────────

export type CaseTypeValueType = "string" | "float";

export interface CaseTypeValue {
  varKey: string;
  valueType: CaseTypeValueType;
  value: string | number;
}

export interface CaseType {
  id: string;
  key: string;
  name: string;
  values: CaseTypeValue[];
  createdAt: string;
}

// ─── Request shapes ───────────────────────────────────────────────────────────

export interface CreateCaseTypeRequest {
  key: string;
  name: string;
  values?: CaseTypeValue[];
}

export interface UpdateCaseTypeRequest {
  name?: string;
  values?: CaseTypeValue[];
}

// ─── Wire shapes ─────────────────────────────────────────────────────────────
// The server may use snake_case; map to camelCase here.

interface WireCaseTypeValue {
  var_key: string;
  value_type: CaseTypeValueType;
  value: string | number;
}

interface WireCaseType {
  id: string;
  key: string;
  name: string;
  created_at: string;
  values?: WireCaseTypeValue[];
}

function wireToValue(v: WireCaseTypeValue): CaseTypeValue {
  return { varKey: v.var_key, valueType: v.value_type, value: v.value };
}

function wireToValueRequest(v: CaseTypeValue): WireCaseTypeValue {
  return { var_key: v.varKey, value_type: v.valueType, value: v.value };
}

function wireToCaseType(w: WireCaseType): CaseType {
  return {
    id: w.id,
    key: w.key,
    name: w.name,
    createdAt: w.created_at,
    values: (w.values ?? []).map(wireToValue),
  };
}

// ─── Client interface ─────────────────────────────────────────────────────────

export interface CaseTypesClient {
  list(): Promise<Result<{ caseTypes: CaseType[] }>>;
  get(id: string): Promise<Result<CaseType>>;
  create(req: CreateCaseTypeRequest): Promise<Result<CaseType>>;
  update(id: string, req: UpdateCaseTypeRequest): Promise<Result<CaseType>>;
  delete(id: string): Promise<Result<void>>;
}

// ─── Fetch implementation ─────────────────────────────────────────────────────

class CaseTypesFetchClient implements CaseTypesClient {
  async list(): Promise<Result<{ caseTypes: CaseType[] }>> {
    const r = await apiFetch<{ case_types: WireCaseType[] }>("/v1/case-types");
    if (r.error) return r;
    return { data: { caseTypes: (r.data.case_types ?? []).map(wireToCaseType) } };
  }

  async get(id: string): Promise<Result<CaseType>> {
    const r = await apiFetch<WireCaseType>(`/v1/case-types/${encodeURIComponent(id)}`);
    if (r.error) return r;
    return { data: wireToCaseType(r.data) };
  }

  async create(req: CreateCaseTypeRequest): Promise<Result<CaseType>> {
    const body = {
      key: req.key,
      name: req.name,
      values: (req.values ?? []).map(wireToValueRequest),
    };
    const r = await apiFetch<WireCaseType>("/v1/case-types", { method: "POST", body });
    if (r.error) return r;
    return { data: wireToCaseType(r.data) };
  }

  async update(id: string, req: UpdateCaseTypeRequest): Promise<Result<CaseType>> {
    const body: Record<string, unknown> = {};
    if (req.name !== undefined) body.name = req.name;
    if (req.values !== undefined) body.values = req.values.map(wireToValueRequest);
    const r = await apiFetch<WireCaseType>(`/v1/case-types/${encodeURIComponent(id)}`, {
      method: "PUT",
      body,
    });
    if (r.error) return r;
    return { data: wireToCaseType(r.data) };
  }

  async delete(id: string): Promise<Result<void>> {
    return apiFetch<void>(`/v1/case-types/${encodeURIComponent(id)}`, { method: "DELETE" });
  }
}

export const caseTypesClient: CaseTypesClient = new CaseTypesFetchClient();
