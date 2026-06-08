// Tests for the path-matching helpers used by the form components.
import { describe, expect, it } from "vitest";

import type { FieldError } from "./domain-types";
import {
  fieldErrorsExcluding,
  findFieldError,
  findOptionError,
} from "./validation-paths";

const sample: FieldError[] = [
  { path: "key", code: "INVALID_KEY", message: "bad key" },
  { path: "name", code: "INVALID_NAME", message: "bad name" },
  { path: "options", code: "EMPTY_ENUM", message: "no options" },
  { path: "options[0].key", code: "INVALID_OPTION_KEY", message: "missing key" },
  { path: "options[1].value", code: "OPTION_VALUE_TYPE", message: "wrong type" },
  {
    path: "options[2].key",
    code: "DUPLICATE_OPTION_KEY",
    message: "duplicate of options[0].key",
  },
];

describe("findFieldError", () => {
  it("returns the matching error by exact path", () => {
    expect(findFieldError(sample, "name")?.code).toBe("INVALID_NAME");
  });

  it("returns undefined when no errors are supplied", () => {
    expect(findFieldError(undefined, "name")).toBeUndefined();
    expect(findFieldError([], "name")).toBeUndefined();
  });

  it("returns undefined when path doesn't match", () => {
    expect(findFieldError(sample, "missing-path")).toBeUndefined();
  });

  it("distinguishes between options[0].key and options[1].key", () => {
    // Edge: same suffix, different index — order sensitivity matters.
    const r0 = findFieldError(sample, "options[0].key");
    const r2 = findFieldError(sample, "options[2].key");
    expect(r0?.code).toBe("INVALID_OPTION_KEY");
    expect(r2?.code).toBe("DUPLICATE_OPTION_KEY");
  });
});

describe("findOptionError", () => {
  it("finds the .key error for a given index", () => {
    expect(findOptionError(sample, 0, "key")?.code).toBe("INVALID_OPTION_KEY");
  });

  it("finds the .value error for a given index", () => {
    expect(findOptionError(sample, 1, "value")?.code).toBe("OPTION_VALUE_TYPE");
  });

  it("returns undefined when the index has no error", () => {
    expect(findOptionError(sample, 99, "value")).toBeUndefined();
  });

  it("returns the first matching row when sub is omitted", () => {
    // Implementation note: 'any error on this row' is useful for highlighting
    // an entire option row in the UI.
    expect(findOptionError(sample, 0)?.code).toBe("INVALID_OPTION_KEY");
  });

  it("handles deeply nested paths without false matches", () => {
    // Edge: options[1] should not match options[10] just because of a prefix.
    const errs: FieldError[] = [
      { path: "options[10].value", code: "X", message: "x" },
    ];
    expect(findOptionError(errs, 1, "value")).toBeUndefined();
    expect(findOptionError(errs, 10, "value")?.code).toBe("X");
  });
});

describe("fieldErrorsExcluding", () => {
  it("returns every error whose path isn't in the shown set", () => {
    const out = fieldErrorsExcluding(sample, ["name", "options[1].value"]);
    expect(out.map((e) => e.path)).toEqual([
      "key",
      "options",
      "options[0].key",
      "options[2].key",
    ]);
  });

  it("returns [] when input is undefined", () => {
    expect(fieldErrorsExcluding(undefined, ["name"])).toEqual([]);
  });

  it("returns the whole list when nothing is shown", () => {
    expect(fieldErrorsExcluding(sample, [])).toEqual(sample);
  });
});
