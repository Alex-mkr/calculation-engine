// varTypeBridge.test.ts — round-trip tests for each of the six UI variable types.
// Vitest + no DOM needed.

import { describe, it, expect } from "vitest";
import { toBackend, toUI, newUIVariable } from "./varTypeBridge";
import type { UIVariable } from "./varTypeBridge";
import type { Variable } from "@/lib/api";

// ─── helpers ─────────────────────────────────────────────────────────────────

function fakeBackendVar(overrides: Partial<Variable>): Variable {
  return {
    id: "var-1",
    key: "my_var",
    name: "my_var",
    type: "string",
    required: true,
    isEnum: false,
    options: [],
    fields: [],
    elements: [],
    description: "",
    createdAt: "2024-01-01T00:00:00Z",
    ...overrides,
  };
}

// ─── newUIVariable ────────────────────────────────────────────────────────────

describe("newUIVariable", () => {
  it("returns a blank float variable with required=true", () => {
    const v = newUIVariable();
    expect(v.key).toBe("");
    expect(v.type).toBe("float");
    expect(v.required).toBe(true);
    expect(v.options).toEqual([]);
    expect(v.elements).toEqual([]);
    expect(v.fields).toEqual([]);
  });
});

// ─── toBackend — each of the six UI types ─────────────────────────────────────

describe("toBackend", () => {
  it("string → type:string, isEnum:false", () => {
    const ui: UIVariable = {
      key: "region_name",
      type: "string",
      description: "Region name",
      required: false,
      options: [],
      elements: [],
      fields: [],
    };
    const be = toBackend(ui);
    expect(be.type).toBe("string");
    expect(be.isEnum).toBe(false);
    expect(be.options).toEqual([]);
    expect(be.elements).toEqual([]);
    expect(be.fields).toEqual([]);
    expect(be.key).toBe("region_name");
    expect(be.description).toBe("Region name");
    expect(be.required).toBe(false);
  });

  it("float → type:float, isEnum:false", () => {
    const ui: UIVariable = {
      key: "sum_insured",
      type: "float",
      description: "Vehicle value",
      required: true,
      options: [],
      elements: [],
      fields: [],
    };
    const be = toBackend(ui);
    expect(be.type).toBe("float");
    expect(be.isEnum).toBe(false);
    expect(be.options).toEqual([]);
  });

  it("array_string → type:array_string, isEnum:false, elements passed through", () => {
    const ui: UIVariable = {
      key: "addons",
      type: "array_string",
      description: "Add-ons",
      required: false,
      options: [],
      elements: ["flood", "roadside", "windscreen"],
      fields: [],
    };
    const be = toBackend(ui);
    expect(be.type).toBe("array_string");
    expect(be.isEnum).toBe(false);
    expect(be.elements).toEqual(["flood", "roadside", "windscreen"]);
    expect(be.options).toEqual([]);
  });

  it("enum_string → type:string, isEnum:true, options keys mapped from label", () => {
    const ui: UIVariable = {
      key: "coverage",
      type: "enum_string",
      description: "Cover type",
      required: true,
      options: [
        { id: "a", label: "Comprehensive", value: "comprehensive" },
        { id: "b", label: "Third Party", value: "third_party" },
      ],
      elements: [],
      fields: [],
    };
    const be = toBackend(ui);
    expect(be.type).toBe("string");
    expect(be.isEnum).toBe(true);
    expect(be.options).toEqual([
      { key: "Comprehensive", value: "comprehensive" },
      { key: "Third Party", value: "third_party" },
    ]);
    expect(be.elements).toEqual([]);
    expect(be.fields).toEqual([]);
  });

  it("enum_float → type:float, isEnum:true, option values coerced to numbers", () => {
    const ui: UIVariable = {
      key: "region",
      type: "enum_float",
      description: "Region loading",
      required: true,
      options: [
        { id: "x", label: "Metro", value: "130" },
        { id: "y", label: "Rural", value: "100" },
      ],
      elements: [],
      fields: [],
    };
    const be = toBackend(ui);
    expect(be.type).toBe("float");
    expect(be.isEnum).toBe(true);
    expect(be.options).toEqual([
      { key: "Metro", value: 130 },
      { key: "Rural", value: 100 },
    ]);
  });

  it("record_list → type:record_list, isEnum:false, fields mapped (id stripped)", () => {
    const ui: UIVariable = {
      key: "vehicles",
      type: "record_list",
      description: "Fleet",
      required: true,
      options: [],
      elements: [],
      fields: [
        { id: "f1", key: "value", type: "float" },
        { id: "f2", key: "region", type: "float" },
        { id: "f3", key: "coverage", type: "string" },
      ],
    };
    const be = toBackend(ui);
    expect(be.type).toBe("record_list");
    expect(be.isEnum).toBe(false);
    expect(be.fields).toEqual([
      { key: "value", type: "float" },
      { key: "region", type: "float" },
      { key: "coverage", type: "string" },
    ]);
    expect(be.options).toEqual([]);
    expect(be.elements).toEqual([]);
  });
});

// ─── toUI — each of the six backend representations ───────────────────────────

describe("toUI", () => {
  it("type:string + isEnum:false → UI string", () => {
    const v = fakeBackendVar({ type: "string", isEnum: false });
    const ui = toUI(v);
    expect(ui.type).toBe("string");
    expect(ui.options).toEqual([]);
  });

  it("type:float + isEnum:false → UI float", () => {
    const v = fakeBackendVar({ type: "float", isEnum: false });
    const ui = toUI(v);
    expect(ui.type).toBe("float");
  });

  it("type:array_string + isEnum:false → UI array_string with elements", () => {
    const v = fakeBackendVar({
      type: "array_string",
      isEnum: false,
      elements: ["flood", "fire"],
    });
    const ui = toUI(v);
    expect(ui.type).toBe("array_string");
    expect(ui.elements).toEqual(["flood", "fire"]);
  });

  it("type:string + isEnum:true → UI enum_string, options label/value mapped", () => {
    const v = fakeBackendVar({
      type: "string",
      isEnum: true,
      options: [
        { key: "Comprehensive", value: "comprehensive" },
        { key: "Third Party", value: "third_party" },
      ],
    });
    const ui = toUI(v);
    expect(ui.type).toBe("enum_string");
    expect(ui.options).toHaveLength(2);
    expect(ui.options[0].label).toBe("Comprehensive");
    expect(ui.options[0].value).toBe("comprehensive");
    expect(ui.options[1].label).toBe("Third Party");
    expect(ui.options[1].value).toBe("third_party");
    // id should be assigned by toUI
    expect(ui.options[0].id).toBeTruthy();
  });

  it("type:float + isEnum:true → UI enum_float, values remain as strings", () => {
    const v = fakeBackendVar({
      type: "float",
      isEnum: true,
      options: [
        { key: "Metro", value: 130 },
        { key: "Rural", value: 100 },
      ],
    });
    const ui = toUI(v);
    expect(ui.type).toBe("enum_float");
    expect(ui.options[0].label).toBe("Metro");
    expect(ui.options[0].value).toBe("130");
    expect(ui.options[1].value).toBe("100");
  });

  it("type:record_list + isEnum:false → UI record_list with fields", () => {
    const v = fakeBackendVar({
      type: "record_list",
      isEnum: false,
      fields: [
        { key: "value", type: "float" },
        { key: "region", type: "float" },
      ],
    });
    const ui = toUI(v);
    expect(ui.type).toBe("record_list");
    expect(ui.fields).toHaveLength(2);
    expect(ui.fields[0].key).toBe("value");
    expect(ui.fields[0].type).toBe("float");
    // UI id should be assigned
    expect(ui.fields[0].id).toBeTruthy();
  });

  it("description and required are preserved", () => {
    const v = fakeBackendVar({ description: "Some desc", required: false });
    const ui = toUI(v);
    expect(ui.description).toBe("Some desc");
    expect(ui.required).toBe(false);
  });

  it("missing optional fields default to empty arrays", () => {
    // Simulate a backend that omits fields/elements/options
    const v = fakeBackendVar({ options: [], fields: undefined as unknown as never[], elements: undefined as unknown as never[] });
    const ui = toUI(v);
    expect(ui.options).toEqual([]);
    expect(ui.fields).toEqual([]);
    expect(ui.elements).toEqual([]);
  });
});

// ─── Round-trip: toUI(toBackend(v)) === v for each type ──────────────────────
//
// We can't do a perfect round-trip through toBackend → real API → toUI because
// the API assigns server-side IDs. Instead we test the UI→backend→UI transform
// by going through fakeBackendVar which mimics what the API would return.

describe("round-trip equivalence", () => {
  function roundTrip(ui: UIVariable) {
    const bePayload = toBackend(ui);
    // Simulate what the backend would store and return:
    const storedBackend = fakeBackendVar({
      id: ui.id ?? "new-id",
      key: bePayload.key,
      type: bePayload.type,
      isEnum: bePayload.isEnum ?? false,
      description: bePayload.description ?? "",
      required: bePayload.required,
      options: bePayload.options ?? [],
      fields: bePayload.fields ?? [],
      elements: bePayload.elements ?? [],
    });
    return toUI(storedBackend);
  }

  it("string round-trips correctly", () => {
    const original: UIVariable = { key: "name", type: "string", description: "x", required: false, options: [], elements: [], fields: [] };
    const rt = roundTrip(original);
    expect(rt.type).toBe("string");
    expect(rt.key).toBe("name");
    expect(rt.description).toBe("x");
  });

  it("float round-trips correctly", () => {
    const original: UIVariable = { key: "amount", type: "float", description: "", required: true, options: [], elements: [], fields: [] };
    const rt = roundTrip(original);
    expect(rt.type).toBe("float");
  });

  it("array_string round-trips correctly", () => {
    const original: UIVariable = { key: "tags", type: "array_string", description: "", required: false, options: [], elements: ["a", "b"], fields: [] };
    const rt = roundTrip(original);
    expect(rt.type).toBe("array_string");
    expect(rt.elements).toEqual(["a", "b"]);
  });

  it("enum_string round-trips correctly (label/value preserved)", () => {
    const original: UIVariable = {
      key: "tier",
      type: "enum_string",
      description: "",
      required: true,
      options: [{ id: "1", label: "Gold", value: "gold" }],
      elements: [],
      fields: [],
    };
    const rt = roundTrip(original);
    expect(rt.type).toBe("enum_string");
    expect(rt.options[0].label).toBe("Gold");
    expect(rt.options[0].value).toBe("gold");
  });

  it("enum_float round-trips correctly (values survive number→string→number→string)", () => {
    const original: UIVariable = {
      key: "region",
      type: "enum_float",
      description: "",
      required: true,
      options: [{ id: "1", label: "Metro", value: "130" }],
      elements: [],
      fields: [],
    };
    const rt = roundTrip(original);
    expect(rt.type).toBe("enum_float");
    expect(rt.options[0].label).toBe("Metro");
    expect(rt.options[0].value).toBe("130");
  });

  it("record_list round-trips correctly (fields preserved)", () => {
    const original: UIVariable = {
      key: "vehicles",
      type: "record_list",
      description: "",
      required: true,
      options: [],
      elements: [],
      fields: [{ id: "f1", key: "value", type: "float" }],
    };
    const rt = roundTrip(original);
    expect(rt.type).toBe("record_list");
    expect(rt.fields[0].key).toBe("value");
    expect(rt.fields[0].type).toBe("float");
  });
});
