// Tests for the variable type constants and helpers in domain/variableTypes.ts

import { describe, it, expect } from "vitest";
import { VAR_TYPES, VAR_TYPE_META, typeMeta } from "./variableTypes";
import type { VarType } from "./variableTypes";

describe("VAR_TYPES", () => {
  it("contains all six expected types", () => {
    expect(VAR_TYPES).toContain("string");
    expect(VAR_TYPES).toContain("float");
    expect(VAR_TYPES).toContain("array_string");
    expect(VAR_TYPES).toContain("enum_string");
    expect(VAR_TYPES).toContain("enum_float");
    expect(VAR_TYPES).toContain("record_list");
  });

  it("has exactly 6 entries", () => {
    expect(VAR_TYPES).toHaveLength(6);
  });

  it("has no duplicate entries", () => {
    const unique = new Set(VAR_TYPES);
    expect(unique.size).toBe(VAR_TYPES.length);
  });
});

describe("VAR_TYPE_META", () => {
  it("has an entry for every type in VAR_TYPES", () => {
    for (const type of VAR_TYPES) {
      expect(VAR_TYPE_META[type]).toBeDefined();
    }
  });

  it("each entry has non-empty short, label, and description", () => {
    for (const type of VAR_TYPES) {
      const meta = VAR_TYPE_META[type];
      expect(meta.short.length).toBeGreaterThan(0);
      expect(meta.label.length).toBeGreaterThan(0);
      expect(meta.description.length).toBeGreaterThan(0);
    }
  });
});

describe("typeMeta", () => {
  it("returns the correct metadata for each known type", () => {
    // Shorts mirror mockup/data.jsx VAR_TYPES — the badge text shown in the
    // Variables tab must match the design verbatim.
    const cases: Array<[VarType, string]> = [
      ["string", "string"],
      ["float", "float"],
      ["array_string", "array_string"],
      ["enum_string", "enum · string"],
      ["enum_float", "enum · float"],
      ["record_list", "record_list"],
    ];
    for (const [type, expectedShort] of cases) {
      expect(typeMeta(type).short).toBe(expectedShort);
    }
  });

  it("returns a fallback for an unknown type", () => {
    const meta = typeMeta("unknown_future_type");
    expect(meta.short).toBe("?");
    expect(meta.label).toBe("unknown_future_type");
  });

  it("fallback description is non-empty", () => {
    expect(typeMeta("???").description.length).toBeGreaterThan(0);
  });
});
