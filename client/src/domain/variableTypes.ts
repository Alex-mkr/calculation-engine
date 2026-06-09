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

// Shorts mirror mockup/data.jsx VAR_TYPES so the TypeBadge text matches the
// design exactly. Labels are the prose form shown in the type-picker dropdown.
export const VAR_TYPE_META: Record<VarType, VarTypeMeta> = {
  string: {
    short: "string",
    label: "String",
    description: "Free-text value, compared in conditions.",
  },
  float: {
    short: "float",
    label: "Float",
    description: "Decimal number, used directly in arithmetic.",
  },
  array_string: {
    short: "array_string",
    label: "Array of strings",
    description:
      "A list of selectable string values. Use IN / IS in conditions.",
  },
  enum_string: {
    short: "enum · string",
    label: "Enum (string)",
    description:
      "Pick-one; the value is a string, compared in conditions.",
  },
  enum_float: {
    short: "enum · float",
    label: "Enum (float)",
    description:
      "Pick-one; the value is a number, consumed directly in formulas.",
  },
  record_list: {
    short: "record_list",
    label: "Record list",
    description:
      "A collection of records. Aggregate with SUM / SUMIFS / etc.",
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
