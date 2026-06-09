// Variable type constants mirroring the backend domain.VarType set and the
// mockup's VAR_TYPES in data.jsx. The Variables tab (R6) imports from here.

export const VAR_TYPES = [
  "string",
  "float",
  "array_string",
  "enum_string",
  "enum_float",
  "record_list",
] as const;

export type VarType = (typeof VAR_TYPES)[number];

// Human-readable metadata per type, used by TypeBadge and VariableEditor.
export interface VarTypeMeta {
  short: string;
  label: string;
  description: string;
}

export const VAR_TYPE_META: Record<VarType, VarTypeMeta> = {
  string: { short: "Str", label: "String", description: "Free text value" },
  float: { short: "Num", label: "Number", description: "Decimal number" },
  array_string: {
    short: "Arr",
    label: "Array (string)",
    description: "List of string values",
  },
  enum_string: {
    short: "Enum",
    label: "Enum (string)",
    description: "Closed set of string options",
  },
  enum_float: {
    short: "Enum",
    label: "Enum (number)",
    description: "Closed set of numeric options",
  },
  record_list: {
    short: "Rec",
    label: "Record list",
    description: "List of typed key-value records",
  },
};

// Returns the metadata for a type, falling back to a safe default.
export function typeMeta(type: string): VarTypeMeta {
  return (
    VAR_TYPE_META[type as VarType] ?? {
      short: "?",
      label: type,
      description: "Unknown type",
    }
  );
}
