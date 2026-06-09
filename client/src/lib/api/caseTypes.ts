// Configuration API — /v1/case-types
// CRUD for case types and their typed key:value sets.

import { apiFetch } from "./http";
import type { Result } from "./types";

export interface CaseTypeValue {
  key: string;
  value: unknown;
  type: "string" | "float";
}

export interface CaseType {
  id: string;
  key: string;
  name: string;
  values: CaseTypeValue[];
  createdAt: string;
}

export interface CaseTypeListResponse {
  caseTypes: CaseType[];
}

export interface CreateCaseTypeRequest {
  key: string;
  name: string;
  values?: CaseTypeValue[];
}

export interface UpdateCaseTypeRequest {
  name?: string;
  values?: CaseTypeValue[];
}

export const caseTypes = {
  list(): Promise<Result<CaseTypeListResponse>> {
    return apiFetch<CaseTypeListResponse>("/v1/case-types");
  },

  get(id: string): Promise<Result<CaseType>> {
    return apiFetch<CaseType>(`/v1/case-types/${encodeURIComponent(id)}`);
  },

  create(req: CreateCaseTypeRequest): Promise<Result<CaseType>> {
    return apiFetch<CaseType>("/v1/case-types", { method: "POST", body: req });
  },

  update(id: string, req: UpdateCaseTypeRequest): Promise<Result<CaseType>> {
    return apiFetch<CaseType>(`/v1/case-types/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: req,
    });
  },

  delete(id: string): Promise<Result<void>> {
    return apiFetch<void>(`/v1/case-types/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },
};
