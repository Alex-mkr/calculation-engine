// Configuration API — /v1/definitions/{id}/variables
// Per-definition variable CRUD.

import { apiFetch } from "./http";
import type { Result, VarType, EnumOption, RecordField } from "./types";

export interface Variable {
  id: string;
  key: string;
  name: string;
  type: VarType;
  required: boolean;
  default?: unknown;
  isEnum: boolean;
  options: EnumOption[];
  fields?: RecordField[];
  description: string;
  elements?: string[];
  createdAt: string;
}

export interface VariableListResponse {
  variables: Variable[];
}

export interface CreateVariableRequest {
  key: string;
  name: string;
  type: VarType;
  required: boolean;
  default?: unknown;
  isEnum?: boolean;
  options?: EnumOption[];
  fields?: RecordField[];
  description?: string;
  elements?: string[];
}

export interface UpdateVariableRequest {
  key: string;
  name: string;
  type: VarType;
  required: boolean;
  default?: unknown;
  isEnum?: boolean;
  options?: EnumOption[];
  fields?: RecordField[];
  description?: string;
  elements?: string[];
}

export const variables = {
  list(definitionId: string): Promise<Result<VariableListResponse>> {
    return apiFetch<VariableListResponse>(
      `/v1/definitions/${encodeURIComponent(definitionId)}/variables`,
    );
  },

  get(definitionId: string, variableId: string): Promise<Result<Variable>> {
    return apiFetch<Variable>(
      `/v1/definitions/${encodeURIComponent(definitionId)}/variables/${encodeURIComponent(variableId)}`,
    );
  },

  create(
    definitionId: string,
    req: CreateVariableRequest,
  ): Promise<Result<Variable>> {
    return apiFetch<Variable>(
      `/v1/definitions/${encodeURIComponent(definitionId)}/variables`,
      { method: "POST", body: req },
    );
  },

  update(
    definitionId: string,
    variableId: string,
    req: UpdateVariableRequest,
  ): Promise<Result<Variable>> {
    return apiFetch<Variable>(
      `/v1/definitions/${encodeURIComponent(definitionId)}/variables/${encodeURIComponent(variableId)}`,
      { method: "PUT", body: req },
    );
  },

  delete(definitionId: string, variableId: string): Promise<Result<void>> {
    return apiFetch<void>(
      `/v1/definitions/${encodeURIComponent(definitionId)}/variables/${encodeURIComponent(variableId)}`,
      { method: "DELETE" },
    );
  },
};
