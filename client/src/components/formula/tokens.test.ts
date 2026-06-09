// tokens.test.ts — Round-trip tests for feTokenize / feSerialize and helpers.
// Covers BUSINESS_CASE Case 1 formulas plus edge cases.

import { describe, it, expect } from "vitest";
import {
  feTokenize,
  feSerialize,
  fePad,
  feParseFn,
  feBuildFn,
  feSplitTop,
  feAbsOffset,
  feLocate,
  FN_IS_IFS,
} from "./tokens";

// ─── Round-trip: serialize(tokenize(s)) === s ──────────────────────────────────

describe("feSerialize(feTokenize(s)) === s", () => {
  const cases = [
    "",
    "42",
    "{region} * 10",
    "{sum_insured} * 0.025 * ({region} / 100) * 1.25",
    "{sum_insured} * 0.025 * ({region} / 100)",
    // Case 1 formulas from BUSINESS_CASE.md
    "{region} * 10",
    "{sum_insured} * 0.025 * ({region} / 100) * 1.25",
    // functions
    "SUM({vehicles}, #.value)",
    "AVERAGE({vehicles}, #.value)",
    "MIN({vehicles}, #.value)",
    "MAX({vehicles}, #.value)",
    "SUMIFS({vehicles}, #.value * 0.025, #.coverage == \"comprehensive\")",
    "AVERAGEIFS({vehicles}, #.value, #.coverage == \"comprehensive\")",
    "MINIFS({vehicles}, #.claims, #.coverage == \"comprehensive\")",
    "MAXIFS({vehicles}, #.value, #.region == 130)",
    // multi-token mix
    "{var_a} + {var_b} * (2 + {var_c})",
    "SUM({coll}, #.field) + {offset}",
    // nested parens inside function args
    "SUMIFS({vehicles}, #.value * 0.025 * #.region / 100, #.coverage == \"comprehensive\")",
  ];

  for (const s of cases) {
    it(JSON.stringify(s), () => {
      expect(feSerialize(feTokenize(s))).toBe(s);
    });
  }
});

// ─── feTokenize: token shapes ─────────────────────────────────────────────────

describe("feTokenize token types", () => {
  it("empty string → empty array", () => {
    expect(feTokenize("")).toEqual([]);
  });

  it("plain text", () => {
    const toks = feTokenize("42 + 1");
    expect(toks).toEqual([{ t: "text", value: "42 + 1" }]);
  });

  it("single variable", () => {
    const toks = feTokenize("{foo}");
    expect(toks).toEqual([{ t: "var", key: "foo" }]);
  });

  it("variable surrounded by text", () => {
    const toks = feTokenize("2 * {x} + 1");
    expect(toks).toEqual([
      { t: "text", value: "2 * " },
      { t: "var", key: "x" },
      { t: "text", value: " + 1" },
    ]);
  });

  it("function token", () => {
    const toks = feTokenize("SUM({coll}, #.field)");
    expect(toks).toHaveLength(1);
    expect(toks[0].t).toBe("fn");
    if (toks[0].t === "fn") {
      expect(toks[0].name).toBe("SUM");
      expect(toks[0].args).toBe("{coll}, #.field");
    }
  });

  it("IFS function token", () => {
    const toks = feTokenize('SUMIFS({coll}, #.val, #.x == "y")');
    expect(toks[0].t).toBe("fn");
    if (toks[0].t === "fn") {
      expect(toks[0].name).toBe("SUMIFS");
    }
  });

  it("function name not followed by ( becomes its own text token", () => {
    // The tokenizer reads "SUM" as text since it is not followed by "(",
    // then reads " is great" as another text token.
    const toks = feTokenize("SUM is great");
    // All tokens are text tokens
    expect(toks.every((t) => t.t === "text")).toBe(true);
    // Serializing gives back the original string
    expect(feSerialize(toks)).toBe("SUM is great");
  });

  it("multiple variables", () => {
    const toks = feTokenize("{a} + {b}");
    expect(toks).toHaveLength(3);
    expect(toks[0]).toEqual({ t: "var", key: "a" });
    expect(toks[1]).toEqual({ t: "text", value: " + " });
    expect(toks[2]).toEqual({ t: "var", key: "b" });
  });
});

// ─── fePad ────────────────────────────────────────────────────────────────────

describe("fePad", () => {
  it("empty → single empty text token", () => {
    expect(fePad([])).toEqual([{ t: "text", value: "" }]);
  });

  it("chip at start gets a leading text token", () => {
    const padded = fePad([{ t: "var", key: "x" }]);
    expect(padded[0]).toEqual({ t: "text", value: "" });
    expect(padded[1]).toEqual({ t: "var", key: "x" });
    expect(padded[2]).toEqual({ t: "text", value: "" });
  });

  it("two adjacent chips get a text token between them", () => {
    const padded = fePad([
      { t: "var", key: "a" },
      { t: "var", key: "b" },
    ]);
    expect(padded[2].t).toBe("text");
  });
});

// ─── feSplitTop ───────────────────────────────────────────────────────────────

describe("feSplitTop", () => {
  it("splits at top-level commas", () => {
    expect(feSplitTop("{coll}, #.field")).toEqual(["{coll}", "#.field"]);
  });

  it("does not split inside parens", () => {
    expect(feSplitTop("a(b, c), d")).toEqual(["a(b, c)", "d"]);
  });

  it("empty string → single empty element", () => {
    expect(feSplitTop("")).toEqual([""]);
  });
});

// ─── feParseFn / feBuildFn round-trip ────────────────────────────────────────

describe("feParseFn / feBuildFn round-trip", () => {
  it("SUM: parse then build", () => {
    const args = "{vehicles}, #.value";
    const c = feParseFn("SUM", args);
    expect(c.coll).toBe("vehicles");
    expect(c.field).toBe("value");
    // rebuild
    const rebuilt = feBuildFn("SUM", c);
    expect(rebuilt).toBe(args);
  });

  it("SUMIFS: parse then build (string criteria)", () => {
    const args = '{vehicles}, #.value, #.coverage == "comprehensive"';
    const c = feParseFn("SUMIFS", args);
    expect(c.coll).toBe("vehicles");
    expect(c.valueField).toBe("value");
    expect(c.critField).toBe("coverage");
    expect(c.critOp).toBe("==");
    expect(c.critVal).toBe("comprehensive");
    const rebuilt = feBuildFn("SUMIFS", c);
    expect(rebuilt).toBe(args);
  });

  it("SUMIFS: parse then build (numeric criteria)", () => {
    const args = "{vehicles}, #.value, #.region == 130";
    const c = feParseFn("SUMIFS", args);
    expect(c.critVal).toBe("130");
    const rebuilt = feBuildFn("SUMIFS", c);
    expect(rebuilt).toBe(args);
  });
});

// ─── FN_IS_IFS ────────────────────────────────────────────────────────────────

describe("FN_IS_IFS", () => {
  it("returns true for IFS variants", () => {
    expect(FN_IS_IFS("SUMIFS")).toBe(true);
    expect(FN_IS_IFS("AVERAGEIFS")).toBe(true);
    expect(FN_IS_IFS("MINIFS")).toBe(true);
    expect(FN_IS_IFS("MAXIFS")).toBe(true);
  });

  it("returns false for non-IFS functions", () => {
    expect(FN_IS_IFS("SUM")).toBe(false);
    expect(FN_IS_IFS("AVERAGE")).toBe(false);
    expect(FN_IS_IFS("MIN")).toBe(false);
    expect(FN_IS_IFS("MAX")).toBe(false);
  });
});

// ─── feAbsOffset / feLocate ───────────────────────────────────────────────────

describe("feAbsOffset / feLocate", () => {
  it("locates position after text + var", () => {
    const toks = fePad(feTokenize("2 * {x} + 1"));
    // The serialized string is "2 * {x} + 1"
    // Absolute offset 7 is right after the closing }
    const loc = feLocate(toks, 7);
    expect(loc).toBeDefined();
  });

  it("absOffset at start of first text token is 0", () => {
    const toks = fePad(feTokenize("abc"));
    expect(feAbsOffset(toks, 0, 0)).toBe(0);
  });
});

// ─── Case 1 formula coverage ──────────────────────────────────────────────────

describe("Case 1 BUSINESS_CASE formulas", () => {
  const case1Formulas = [
    "{region} * 10",
    "{sum_insured} * 0.025 * ({region} / 100) * 1.25",
    "{sum_insured} * 0.025 * ({region} / 100)",
  ];

  for (const f of case1Formulas) {
    it(`round-trips: ${f}`, () => {
      expect(feSerialize(feTokenize(f))).toBe(f);
    });

    it(`tokenizes correctly: ${f}`, () => {
      const toks = feTokenize(f);
      // Should have at least one var token for the variables referenced
      const varToks = toks.filter((t) => t.t === "var");
      expect(varToks.length).toBeGreaterThan(0);
    });
  }
});
