// transform.test.ts — round-trip tests for uiToBackend / backendToUI.
// Covers BUSINESS_CASE Case 1 and asserts lossless round-trip.

import { describe, it, expect } from "vitest";
import {
  uiToBackend,
  backendToUI,
  newLeaf,
  newBranch,
  newComparison,
  newGroup,
  type UINode,
  type UIGroup,
  type UIBranch,
} from "./transform";
import type { RuleNode } from "@/lib/api/types";

// ─── Helper: strip ids before deep-equal comparisons ─────────────────────────

function stripIds(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(stripIds);
  if (v && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (k === "id") continue;
      out[k] = stripIds(val);
    }
    return out;
  }
  return v;
}

// ─── Leaf node ────────────────────────────────────────────────────────────────

describe("leaf node", () => {
  it("uiToBackend: leaf → formula", () => {
    const node = newLeaf("{region} * 10");
    const be = uiToBackend(node);
    expect(be.kind).toBe("formula");
    expect(be.formula?.expr).toBe("{region} * 10");
  });

  it("backendToUI: formula → leaf", () => {
    const be: RuleNode = { kind: "formula", formula: { expr: "42" } };
    const ui = backendToUI(be) as import("./uiTypes").UILeaf;
    expect(ui.kind).toBe("leaf");
    expect(ui.formula).toBe("42");
  });

  it("round-trip: leaf", () => {
    const orig = newLeaf("{sum_insured} * 0.025");
    const roundTripped = backendToUI(uiToBackend(orig));
    expect(stripIds(roundTripped)).toEqual(stripIds(orig));
  });
});

// ─── Single branch (IF/THEN/ELSE) ────────────────────────────────────────────

describe("single branch", () => {
  it("uiToBackend: branch → conditional with one branch + else", () => {
    const node = newBranch();
    (node.condition as UIGroup).children = [
      newComparison("coverage_type"),
    ];
    node.then = newLeaf("{region} * 10");
    node.otherwise = newLeaf("0");

    const be = uiToBackend(node);
    expect(be.kind).toBe("conditional");
    expect(be.conditional?.branches).toHaveLength(1);
    expect(be.conditional?.else.kind).toBe("formula");
    expect(be.conditional?.else.formula?.expr).toBe("0");
  });

  it("round-trip: single branch", () => {
    const orig = newBranch();
    (orig.condition as UIGroup).children = [
      { ...newComparison("foo"), operator: "==", value: "bar", list: [] },
    ];
    orig.then = newLeaf("1");
    orig.otherwise = newLeaf("0");

    const roundTripped = backendToUI(uiToBackend(orig));
    expect(stripIds(roundTripped)).toEqual(stripIds(orig));
  });
});

// ─── ELSE-IF chain (multiple branches) ───────────────────────────────────────

describe("ELSE-IF chain", () => {
  it("uiToBackend: two-level ELSE-IF → 2 branches", () => {
    const inner = newBranch();
    inner.then = newLeaf("formula_b");
    inner.otherwise = newLeaf("formula_c");

    const outer = newBranch();
    outer.then = newLeaf("formula_a");
    outer.otherwise = inner;

    const be = uiToBackend(outer);
    expect(be.kind).toBe("conditional");
    expect(be.conditional?.branches).toHaveLength(2);
    expect(be.conditional?.else.formula?.expr).toBe("formula_c");
  });

  it("round-trip: ELSE-IF chain", () => {
    const inner = newBranch();
    inner.then = newLeaf("then_inner");
    inner.otherwise = newLeaf("else_leaf");

    const outer = newBranch();
    outer.then = newLeaf("then_outer");
    outer.otherwise = inner;

    const roundTripped = backendToUI(uiToBackend(outer));
    expect(stripIds(roundTripped)).toEqual(stripIds(outer));
  });
});

// ─── Condition types ──────────────────────────────────────────────────────────

describe("condition round-trips", () => {
  it("string comparison round-trip", () => {
    const orig: UINode = {
      ...newBranch(),
      condition: {
        ...newGroup("AND"),
        children: [
          { ...newComparison("coverage_type"), operator: "==", value: "third_party", list: [] },
        ],
      },
      then: newLeaf("formula"),
      otherwise: newLeaf("0"),
    } as UIBranch;
    expect(stripIds(backendToUI(uiToBackend(orig)))).toEqual(stripIds(orig));
  });

  it("IN operator round-trip (array_string)", () => {
    const orig: UINode = {
      ...newBranch(),
      condition: {
        ...newGroup("AND"),
        children: [
          { ...newComparison("addons"), operator: "IN", value: "", list: ["flood", "roadside"] },
        ],
      },
      then: newLeaf("formula"),
      otherwise: newLeaf("0"),
    } as UIBranch;
    expect(stripIds(backendToUI(uiToBackend(orig)))).toEqual(stripIds(orig));
  });

  it("OR group round-trip", () => {
    const orGroup = newGroup("OR");
    orGroup.children = [
      { ...newComparison("claims_count"), operator: ">=", value: "2", list: [] },
      {
        ...newGroup("AND"),
        children: [
          { ...newComparison("vehicle_age"), operator: ">", value: "12", list: [] },
          { ...newComparison("addons"), operator: "IN", value: "", list: ["flood"] },
        ],
      },
    ];

    const orig: UIBranch = {
      ...newBranch(),
      condition: orGroup,
      then: newLeaf("{sum_insured} * 0.025 * ({region} / 100) * 1.25"),
      otherwise: newLeaf("{sum_insured} * 0.025 * ({region} / 100)"),
    };
    expect(stripIds(backendToUI(uiToBackend(orig)))).toEqual(stripIds(orig));
  });
});

// ─── BUSINESS_CASE Case 1 full tree ──────────────────────────────────────────

describe("Case 1: Vehicle Insurance Premium", () => {
  /**
   * IF {coverage_type} == "third_party":
   *   {region} * 10
   * ELSE:
   *   IF ({claims_count} >= 2) OR ({vehicle_age} > 12 AND {addons} IN ("flood")):
   *     {sum_insured} * 0.025 * ({region} / 100) * 1.25
   *   ELSE:
   *     {sum_insured} * 0.025 * ({region} / 100)
   */
  function buildCase1(): UINode {
    // Inner branch condition: claims_count >= 2 OR (vehicle_age > 12 AND addons IN flood)
    const innerAndGroup: UIGroup = {
      ...newGroup("AND"),
      children: [
        { ...newComparison("vehicle_age"), operator: ">", value: "12", list: [] },
        { ...newComparison("addons"), operator: "IN", value: "", list: ["flood"] },
      ],
    };
    const innerOrGroup: UIGroup = {
      ...newGroup("OR"),
      children: [
        { ...newComparison("claims_count"), operator: ">=", value: "2", list: [] },
        innerAndGroup,
      ],
    };

    const innerBranch: UIBranch = {
      ...newBranch(),
      condition: innerOrGroup,
      then: newLeaf("{sum_insured} * 0.025 * ({region} / 100) * 1.25"),
      otherwise: newLeaf("{sum_insured} * 0.025 * ({region} / 100)"),
    };

    // Outer branch: IF coverage_type == "third_party" THEN {region} * 10 ELSE <inner>
    const outerCondGroup: UIGroup = {
      ...newGroup("AND"),
      children: [
        { ...newComparison("coverage_type"), operator: "==", value: "third_party", list: [] },
      ],
    };

    const outerBranch: UIBranch = {
      ...newBranch(),
      condition: outerCondGroup,
      then: newLeaf("{region} * 10"),
      otherwise: innerBranch,
    };

    return outerBranch;
  }

  it("converts to backend RuleNode correctly", () => {
    const be = uiToBackend(buildCase1());
    expect(be.kind).toBe("conditional");
    // Two branches (third_party + high-risk)
    expect(be.conditional?.branches).toHaveLength(2);
    // Third-party branch THEN formula
    expect(be.conditional?.branches[0].body.formula?.expr).toBe("{region} * 10");
    // High-risk branch THEN formula
    expect(be.conditional?.branches[1].body.formula?.expr).toBe(
      "{sum_insured} * 0.025 * ({region} / 100) * 1.25",
    );
    // ELSE formula
    expect(be.conditional?.else.formula?.expr).toBe(
      "{sum_insured} * 0.025 * ({region} / 100)",
    );
  });

  it("round-trips Case 1 tree losslessly", () => {
    const orig = buildCase1();
    const roundTripped = backendToUI(uiToBackend(orig));
    expect(stripIds(roundTripped)).toEqual(stripIds(orig));
  });

  it("backend OR condition is preserved round-trip", () => {
    const be = uiToBackend(buildCase1());
    // The second branch's condition should be an OR group
    const branch1Cond = be.conditional!.branches[1].condition;
    expect(branch1Cond.kind).toBe("group");
    expect(branch1Cond.group?.op).toBe("OR");
    expect(branch1Cond.group?.children).toHaveLength(2);
    // Nested AND inside OR
    expect(branch1Cond.group?.children[1].kind).toBe("group");
    expect(branch1Cond.group?.children[1].group?.op).toBe("AND");
  });
});

// ─── Edge cases ───────────────────────────────────────────────────────────────

describe("edge cases", () => {
  it("empty formula leaf", () => {
    const orig = newLeaf("");
    expect(stripIds(backendToUI(uiToBackend(orig)))).toEqual(stripIds(orig));
  });

  it("empty condition group", () => {
    const orig: UIBranch = {
      ...newBranch(),
      condition: newGroup("AND"),
      then: newLeaf("1"),
      otherwise: newLeaf("0"),
    };
    const rt = backendToUI(uiToBackend(orig));
    expect(stripIds(rt)).toEqual(stripIds(orig));
  });

  it("deeply nested (depth ≥ 3) branches round-trip", () => {
    let node: UINode = newLeaf("base");
    for (let i = 0; i < 10; i++) {
      const b = newBranch();
      b.then = newLeaf(`then_${i}`);
      b.otherwise = node;
      node = b;
    }
    expect(stripIds(backendToUI(uiToBackend(node)))).toEqual(stripIds(node));
  });

  it("IS operator round-trip", () => {
    const orig: UIBranch = {
      ...newBranch(),
      condition: {
        ...newGroup("AND"),
        children: [
          { ...newComparison("addons"), operator: "IS", value: "", list: ["lounge_access"] },
        ],
      },
      then: newLeaf("result"),
      otherwise: newLeaf("0"),
    };
    expect(stripIds(backendToUI(uiToBackend(orig)))).toEqual(stripIds(orig));
  });

  it("numeric literal comparison preserves number", () => {
    const orig: UIBranch = {
      ...newBranch(),
      condition: {
        ...newGroup("AND"),
        children: [
          { ...newComparison("vehicle_age"), operator: ">", value: "12", list: [] },
        ],
      },
      then: newLeaf("1"),
      otherwise: newLeaf("0"),
    };
    const be = uiToBackend(orig);
    // The branch condition is an AND group containing one comparison child
    const branchCond = be.conditional?.branches[0].condition;
    expect(branchCond?.kind).toBe("group");
    const cmp = branchCond?.group?.children[0].comparison;
    // Should be stored as a number, not a string
    expect(cmp?.right.lit).toBe(12);
  });
});
