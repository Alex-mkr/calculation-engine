// Tests for the discriminated Result helpers + the constant tables. There is
// no logic here beyond `isOk`, so the suite is intentionally short — its job is
// to lock in that the constants stay in sync with the Go side. If a backend
// engineer renames an error code, this file should be the first thing to fail.
import { describe, expect, it } from "vitest";

import {
  ERROR_CODES,
  FIELD_ERROR_CODES,
  VAR_TYPES,
  isOk,
  type Result,
  type Variable,
} from "./domain-types";

describe("domain-types: VAR_TYPES", () => {
  it("lists the four declared variable types in canonical order", () => {
    expect(VAR_TYPES).toEqual(["string", "float", "array_string", "record_list"]);
  });
});

describe("domain-types: ERROR_CODES", () => {
  it("mirrors every constant declared in server/internal/api/errors.go", () => {
    // If any of these strings drifts the API contract breaks — fail loudly.
    expect(ERROR_CODES).toMatchObject({
      VALIDATION_FAILED: "VALIDATION_FAILED",
      NOT_FOUND: "NOT_FOUND",
      CONFLICT: "CONFLICT",
      IN_USE: "IN_USE",
      DUPLICATE_KEY: "DUPLICATE_KEY",
      INVALID_JSON: "INVALID_JSON",
      UNAUTHENTICATED: "UNAUTHENTICATED",
      INTERNAL: "INTERNAL_ERROR",
    });
  });

  it("adds client-only codes that the server must NEVER emit", () => {
    expect(ERROR_CODES.NETWORK).toBe("NETWORK");
    expect(ERROR_CODES.NO_COMPANY).toBe("NO_COMPANY");
  });
});

describe("domain-types: FIELD_ERROR_CODES", () => {
  it("mirrors every constant declared in server/internal/validator/variables.go", () => {
    expect(FIELD_ERROR_CODES).toMatchObject({
      INVALID_KEY: "INVALID_KEY",
      INVALID_NAME: "INVALID_NAME",
      INVALID_TYPE: "INVALID_TYPE",
      EMPTY_ENUM: "EMPTY_ENUM",
      OPTIONS_NOT_ALLOWED: "OPTIONS_NOT_ALLOWED",
      INVALID_OPTION_KEY: "INVALID_OPTION_KEY",
      DUPLICATE_OPTION_KEY: "DUPLICATE_OPTION_KEY",
      OPTION_VALUE_TYPE: "OPTION_VALUE_TYPE",
      DUPLICATE_OPTION_VALUE: "DUPLICATE_OPTION_VALUE",
      DEFAULT_TYPE: "DEFAULT_TYPE",
      IMMUTABLE_FIELD: "IMMUTABLE_FIELD",
      INVALID_ARRAY_ITEM_TYPE: "INVALID_ARRAY_ITEM_TYPE",
      MISSING_FIELD: "MISSING_FIELD",
    });
  });
});

describe("domain-types: isOk", () => {
  it("narrows to the data arm on success", () => {
    const v: Variable = {
      id: "abc",
      key: "var_a",
      name: "Variable A",
      type: "string",
      required: true,
      default: null,
      isEnum: false,
      options: [],
      fields: [],
      createdAt: "2026-01-01T00:00:00.000000Z",
    };
    const r: Result<Variable> = { data: v };
    if (!isOk(r)) {
      throw new Error("expected ok arm");
    }
    expect(r.data.key).toBe("var_a");
  });

  it("narrows to the error arm on failure", () => {
    const r: Result<Variable> = {
      error: { code: "NOT_FOUND", message: "missing", errors: [] },
    };
    expect(isOk(r)).toBe(false);
  });

  it("treats undefined error as ok even when data is null", () => {
    // Edge: 204 No Content responses come through as { data: undefined }.
    const r: Result<void> = { data: undefined };
    expect(isOk(r)).toBe(true);
  });
});
