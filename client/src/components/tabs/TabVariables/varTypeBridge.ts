// varTypeBridge.ts
//
// Translates between the six UI variable types exposed by the mockup
// (string | float | array_string | enum_string | enum_float | record_list)
// and the backend's wire format, which stores enums as type=string|float plus
// isEnum=true.
//
// Two exported functions:
//   toBackend(uiVar)  → CreateVariableRequest / UpdateVariableRequest shape
//   toUI(backendVar)  → UIVariable shape used by every component in this folder

import type { CreateVariableRequest, UpdateVariableRequest, Variable } from "@/lib/api";

// ─── UI-side type vocabulary ─────────────────────────────────────────────────

export type UIVarType =
  | "string"
  | "float"
  | "array_string"
  | "enum_string"
  | "enum_float"
  | "record_list";

// An option row as edited in the UI; uses `id` (frontend-only UUID) and
// `label` / `value` strings (both free-text before coercion on submit).
export interface UIOption {
  id: string;  // ephemeral — never sent to the backend
  label: string;
  value: string;
}

// A record field row as edited in the UI.
export interface UIField {
  id: string;  // ephemeral
  key: string;
  type: "float" | "string";
}

// The canonical variable shape used by every component in this folder.
export interface UIVariable {
  // present only when editing an existing variable; absent when creating
  id?: string;
  key: string;
  type: UIVarType;
  description: string;
  required: boolean;
  // enum sub-data (enum_string + enum_float)
  options: UIOption[];
  // array_string sub-data
  elements: string[];
  // record_list sub-data
  fields: UIField[];
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function shortId(): string {
  return Math.random().toString(36).slice(2, 9);
}

// ─── toBackend ────────────────────────────────────────────────────────────────

/**
 * Convert a UIVariable into the payload expected by
 * POST /v1/definitions/{id}/variables  (CreateVariableRequest)  or
 * PUT  /v1/definitions/{id}/variables/{varId}  (UpdateVariableRequest).
 *
 * Mapping rules:
 *   UI enum_string → type:"string", isEnum:true,  options:[{key:label,value:string}]
 *   UI enum_float  → type:"float",  isEnum:true,  options:[{key:label,value:number}]
 *   UI *           → type:same,     isEnum:false, options:[], fields/elements as-is
 */
export function toBackend(
  v: UIVariable,
): CreateVariableRequest & UpdateVariableRequest {
  const base = {
    key: v.key,
    // Backend requires `name`; we use `key` as the name when the UI doesn't
    // have a separate "name" field (matching the mockup which has no name column).
    name: v.key,
    description: v.description,
    required: v.required,
  } as const;

  switch (v.type) {
    case "enum_string":
      return {
        ...base,
        type: "string",
        isEnum: true,
        options: v.options.map((o) => ({ key: o.label, value: o.value })),
        fields: [],
        elements: [],
      };

    case "enum_float":
      return {
        ...base,
        type: "float",
        isEnum: true,
        options: v.options.map((o) => ({
          key: o.label,
          value: Number(o.value),
        })),
        fields: [],
        elements: [],
      };

    case "array_string":
      return {
        ...base,
        type: "array_string",
        isEnum: false,
        options: [],
        fields: [],
        elements: v.elements,
      };

    case "record_list":
      return {
        ...base,
        type: "record_list",
        isEnum: false,
        options: [],
        fields: v.fields.map((f) => ({ key: f.key, type: f.type })),
        elements: [],
      };

    case "string":
      return {
        ...base,
        type: "string",
        isEnum: false,
        options: [],
        fields: [],
        elements: [],
      };

    case "float":
    default:
      return {
        ...base,
        type: "float",
        isEnum: false,
        options: [],
        fields: [],
        elements: [],
      };
  }
}

// ─── toUI ────────────────────────────────────────────────────────────────────

/**
 * Convert a Variable returned by the API into a UIVariable.
 *
 * Inverse mapping rules:
 *   type:"string" + isEnum:true  → UI enum_string
 *   type:"float"  + isEnum:true  → UI enum_float
 *   type:*        + isEnum:false → UI type unchanged
 */
export function toUI(v: Variable): UIVariable {
  let uiType: UIVarType;

  if (v.isEnum && v.type === "string") {
    uiType = "enum_string";
  } else if (v.isEnum && v.type === "float") {
    uiType = "enum_float";
  } else {
    uiType = v.type as UIVarType;
  }

  return {
    id: v.id,
    key: v.key,
    type: uiType,
    description: v.description ?? "",
    required: v.required,
    options: (v.options ?? []).map((o) => ({
      id: shortId(),
      label: typeof o.key === "string" ? o.key : String(o.key),
      value: o.value !== undefined && o.value !== null ? String(o.value) : "",
    })),
    elements: v.elements ?? [],
    fields: (v.fields ?? []).map((f) => ({
      id: shortId(),
      key: f.key,
      type: f.type,
    })),
  };
}

// ─── newUIVariable ────────────────────────────────────────────────────────────

/** Factory for a blank UIVariable used when "Add variable" is clicked. */
export function newUIVariable(): UIVariable {
  return {
    key: "",
    type: "float",
    description: "",
    required: true,
    options: [],
    elements: [],
    fields: [],
  };
}
