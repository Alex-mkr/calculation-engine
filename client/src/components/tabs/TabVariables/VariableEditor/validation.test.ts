// validation.test.ts — unit tests for client-side pre-flight validation.

import { describe, it, expect } from "vitest";
import { validateVariable } from "./validation";
import type { UIVariable } from "../varTypeBridge";

function base(overrides: Partial<UIVariable> = {}): UIVariable {
  return {
    key: "my_var",
    type: "float",
    description: "",
    required: true,
    options: [],
    elements: [],
    fields: [],
    ...overrides,
  };
}

// ─── Happy paths ──────────────────────────────────────────────────────────────

describe("validateVariable — happy paths", () => {
  it("valid float variable passes", () => {
    expect(validateVariable(base(), [])).toMatchObject({ valid: true, firstError: null });
  });

  it("valid string variable passes", () => {
    expect(validateVariable(base({ type: "string" }), [])).toMatchObject({ valid: true });
  });

  it("valid array_string with elements passes", () => {
    expect(
      validateVariable(base({ type: "array_string", elements: ["flood", "fire"] }), []),
    ).toMatchObject({ valid: true });
  });

  it("valid enum_string with complete options passes", () => {
    const v = base({
      type: "enum_string",
      options: [
        { id: "a", label: "Gold", value: "gold" },
        { id: "b", label: "Silver", value: "silver" },
      ],
    });
    expect(validateVariable(v, [])).toMatchObject({ valid: true });
  });

  it("valid enum_float with numeric string values passes", () => {
    const v = base({
      type: "enum_float",
      options: [
        { id: "a", label: "Metro", value: "130" },
        { id: "b", label: "Rural", value: "100" },
      ],
    });
    expect(validateVariable(v, [])).toMatchObject({ valid: true });
  });

  it("valid record_list with two fields passes", () => {
    const v = base({
      type: "record_list",
      fields: [
        { id: "f1", key: "value", type: "float" },
        { id: "f2", key: "region", type: "float" },
      ],
    });
    expect(validateVariable(v, [])).toMatchObject({ valid: true });
  });

  it("key with digits and underscores passes", () => {
    expect(validateVariable(base({ key: "sum_insured_2" }), [])).toMatchObject({ valid: true });
  });
});

// ─── Key validation failures ──────────────────────────────────────────────────

describe("validateVariable — key failures", () => {
  it("missing key produces fieldError on key", () => {
    const r = validateVariable(base({ key: "" }), []);
    expect(r.valid).toBe(false);
    expect(r.fieldErrors.key).toBeTruthy();
  });

  it("key with uppercase letters is rejected", () => {
    const r = validateVariable(base({ key: "MyVar" }), []);
    expect(r.valid).toBe(false);
    expect(r.fieldErrors.key).toMatch(/snake_case/i);
  });

  it("key starting with digit is rejected", () => {
    const r = validateVariable(base({ key: "1var" }), []);
    expect(r.valid).toBe(false);
    expect(r.fieldErrors.key).toBeTruthy();
  });

  it("key starting with underscore is rejected", () => {
    const r = validateVariable(base({ key: "_var" }), []);
    expect(r.valid).toBe(false);
    expect(r.fieldErrors.key).toBeTruthy();
  });

  it("key with spaces is rejected", () => {
    const r = validateVariable(base({ key: "my var" }), []);
    expect(r.valid).toBe(false);
    expect(r.fieldErrors.key).toBeTruthy();
  });

  it("key that is 64 chars is rejected (max is 63)", () => {
    const longKey = "a" + "b".repeat(63); // 64 chars
    const r = validateVariable(base({ key: longKey }), []);
    expect(r.valid).toBe(false);
    expect(r.fieldErrors.key).toBeTruthy();
  });

  it("key that is exactly 63 chars passes", () => {
    // ^[a-z][a-z0-9_]{0,62}$ — 1 + 62 = 63 max
    const key63 = "a" + "b".repeat(62);
    expect(validateVariable(base({ key: key63 }), [])).toMatchObject({ valid: true });
  });

  it("duplicate key against existingKeys is rejected", () => {
    const r = validateVariable(base({ key: "my_var" }), ["my_var"]);
    expect(r.valid).toBe(false);
    expect(r.fieldErrors.key).toMatch(/already exists/);
  });

  it("key not in existingKeys passes duplicate check", () => {
    expect(validateVariable(base({ key: "my_var" }), ["other_var"])).toMatchObject({
      valid: true,
    });
  });
});

// ─── enum_string / enum_float option failures ─────────────────────────────────

describe("validateVariable — enum option failures", () => {
  it("enum_string with zero options is rejected", () => {
    const r = validateVariable(base({ type: "enum_string", options: [] }), []);
    expect(r.valid).toBe(false);
    expect(r.fieldErrors.options).toMatch(/at least one/i);
  });

  it("enum_float with zero options is rejected", () => {
    const r = validateVariable(base({ type: "enum_float", options: [] }), []);
    expect(r.valid).toBe(false);
    expect(r.fieldErrors.options).toBeTruthy();
  });

  it("enum_string option with empty label is rejected", () => {
    const r = validateVariable(
      base({
        type: "enum_string",
        options: [{ id: "a", label: "", value: "gold" }],
      }),
      [],
    );
    expect(r.valid).toBe(false);
    expect(r.fieldErrors.options).toMatch(/label/i);
  });

  it("enum_string option with empty value is rejected", () => {
    const r = validateVariable(
      base({
        type: "enum_string",
        options: [{ id: "a", label: "Gold", value: "" }],
      }),
      [],
    );
    expect(r.valid).toBe(false);
    expect(r.fieldErrors.options).toMatch(/value/i);
  });

  it("enum_float option with non-numeric value is rejected", () => {
    const r = validateVariable(
      base({
        type: "enum_float",
        options: [{ id: "a", label: "Metro", value: "not-a-number" }],
      }),
      [],
    );
    expect(r.valid).toBe(false);
    expect(r.fieldErrors.options).toMatch(/number/i);
  });

  it("enum_float option with '0' passes (zero is valid)", () => {
    const r = validateVariable(
      base({
        type: "enum_float",
        options: [{ id: "a", label: "Zero", value: "0" }],
      }),
      [],
    );
    expect(r.valid).toBe(true);
  });

  it("enum_float option with negative numeric string passes", () => {
    const r = validateVariable(
      base({
        type: "enum_float",
        options: [{ id: "a", label: "Neg", value: "-10.5" }],
      }),
      [],
    );
    expect(r.valid).toBe(true);
  });
});

// ─── array_string element failures ───────────────────────────────────────────

describe("validateVariable — array_string element failures", () => {
  it("array_string with no elements is rejected", () => {
    const r = validateVariable(base({ type: "array_string", elements: [] }), []);
    expect(r.valid).toBe(false);
    expect(r.fieldErrors.elements).toMatch(/at least one/i);
  });

  it("array_string with empty-string element is rejected", () => {
    const r = validateVariable(base({ type: "array_string", elements: ["flood", ""] }), []);
    expect(r.valid).toBe(false);
    expect(r.fieldErrors.elements).toMatch(/non-empty/i);
  });

  it("array_string with duplicate elements is rejected", () => {
    const r = validateVariable(base({ type: "array_string", elements: ["flood", "flood"] }), []);
    expect(r.valid).toBe(false);
    expect(r.fieldErrors.elements).toMatch(/[Dd]uplicate/);
  });

  it("array_string with all unique non-empty elements passes", () => {
    const r = validateVariable(
      base({ type: "array_string", elements: ["flood", "fire", "theft"] }),
      [],
    );
    expect(r.valid).toBe(true);
  });
});

// ─── record_list field failures ───────────────────────────────────────────────

describe("validateVariable — record_list field failures", () => {
  it("record_list with no fields is rejected", () => {
    const r = validateVariable(base({ type: "record_list", fields: [] }), []);
    expect(r.valid).toBe(false);
    expect(r.fieldErrors.fields).toMatch(/at least one/i);
  });

  it("record_list field with empty key is rejected", () => {
    const r = validateVariable(
      base({ type: "record_list", fields: [{ id: "f1", key: "", type: "float" }] }),
      [],
    );
    expect(r.valid).toBe(false);
    expect(r.fieldErrors.fields).toMatch(/key/i);
  });

  it("record_list field with uppercase key is rejected", () => {
    const r = validateVariable(
      base({ type: "record_list", fields: [{ id: "f1", key: "MyField", type: "float" }] }),
      [],
    );
    expect(r.valid).toBe(false);
    expect(r.fieldErrors.fields).toMatch(/snake_case|invalid/i);
  });

  it("record_list field with duplicate keys is rejected", () => {
    const r = validateVariable(
      base({
        type: "record_list",
        fields: [
          { id: "f1", key: "amount", type: "float" },
          { id: "f2", key: "amount", type: "string" },
        ],
      }),
      [],
    );
    expect(r.valid).toBe(false);
    expect(r.fieldErrors.fields).toMatch(/[Dd]uplicate/);
  });

  it("record_list with valid fields passes", () => {
    const r = validateVariable(
      base({
        type: "record_list",
        fields: [
          { id: "f1", key: "amount", type: "float" },
          { id: "f2", key: "region_code", type: "string" },
        ],
      }),
      [],
    );
    expect(r.valid).toBe(true);
  });
});
