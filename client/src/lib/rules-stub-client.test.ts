// Tests for the localStorage-backed rules stub. Every test gets a fresh
// RulesStubClient instance with a unique storage key so there is no cross-test
// bleed. The suite covers the full positive / negative / edge matrix mandated
// by CLAUDE.md §6.
import { afterEach, describe, expect, it, vi } from "vitest";

import { RulesStubClient } from "./rules-stub-client";
import { isOk } from "./domain-types";
import type { RuleNode, RuleVariable } from "./rules-types";

// Unique key per describe block so parallel test runners can't collide.
let keyCounter = 0;
function freshClient(): RulesStubClient {
  keyCounter += 1;
  const key = `calc-engine.rules.test.${keyCounter}`;
  window.localStorage.removeItem(key);
  return new RulesStubClient(key);
}

// Minimal deeply-nested tree for round-trip tests (3 levels of conditional).
const deepTree: RuleNode = {
  kind: "conditional",
  conditional: {
    branches: [
      {
        condition: { kind: "comparison", comparison: { left: { var: "a" }, op: "==", right: { lit: 1 } } },
        body: {
          kind: "conditional",
          conditional: {
            branches: [
              {
                condition: {
                  kind: "group",
                  group: {
                    op: "AND",
                    children: [
                      { kind: "comparison", comparison: { left: { var: "b" }, op: ">", right: { lit: 0 } } },
                      { kind: "comparison", comparison: { left: { var: "c" }, op: "!=", right: { lit: "x" } } },
                    ],
                  },
                },
                body: {
                  kind: "conditional",
                  conditional: {
                    branches: [
                      {
                        condition: {
                          kind: "comparison",
                          comparison: { left: { var: "d" }, op: "<=", right: { lit: 100 } },
                        },
                        body: { kind: "formula", formula: { expr: "{a} * {b}" } },
                      },
                    ],
                    else: { kind: "formula", formula: { expr: "0" } },
                  },
                },
              },
            ],
            else: { kind: "formula_ref", formulaRef: "def-abc" },
          },
        },
      },
    ],
    else: { kind: "formula", formula: { expr: "1" } },
  },
};

// ─── Positive ─────────────────────────────────────────────────────────────────

describe("list — positive", () => {
  it("returns { rules: [] } from a fresh store", async () => {
    const c = freshClient();
    const r = await c.list();
    expect(isOk(r)).toBe(true);
    if (!isOk(r)) return;
    expect(r.data.rules).toEqual([]);
  });

  it("create returns a fully-populated rule", async () => {
    const c = freshClient();
    const r = await c.create({ companyId: "acme", name: "Bonus" });
    expect(isOk(r)).toBe(true);
    if (!isOk(r)) return;
    const rule = r.data;
    expect(rule.id).toBeTruthy();
    expect(rule.companyId).toBe("acme");
    expect(rule.name).toBe("Bonus");
    expect(rule.status).toBe("draft");
    expect(rule.variables).toEqual([]);
    expect(rule.ruleTree).toBeNull();
    expect(rule.createdAt).toBeTruthy();
    expect(rule.updatedAt).toBeTruthy();
  });

  it("stored shape matches the returned shape", async () => {
    const c = freshClient();
    await c.create({ companyId: "acme", name: "Bonus" });
    const listR = await c.list();
    expect(isOk(listR)).toBe(true);
    if (!isOk(listR)) return;
    expect(listR.data.rules).toHaveLength(1);
    expect(listR.data.rules[0].name).toBe("Bonus");
  });

  it("list returns 3 rules across 2 companies sorted newest-first", async () => {
    vi.useFakeTimers();
    const c = freshClient();

    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
    await c.create({ companyId: "acme", name: "Rule A" });

    vi.setSystemTime(new Date("2026-01-02T00:00:00.000Z"));
    await c.create({ companyId: "acme", name: "Rule B" });

    vi.setSystemTime(new Date("2026-01-03T00:00:00.000Z"));
    await c.create({ companyId: "beta", name: "Rule C" });

    vi.useRealTimers();

    const r = await c.list();
    expect(isOk(r)).toBe(true);
    if (!isOk(r)) return;
    const names = r.data.rules.map((x) => x.name);
    expect(names).toEqual(["Rule C", "Rule B", "Rule A"]);
  });

  it("get returns the rule when present", async () => {
    const c = freshClient();
    const cr = await c.create({ companyId: "acme", name: "Alpha" });
    expect(isOk(cr)).toBe(true);
    if (!isOk(cr)) return;
    const gr = await c.get(cr.data.id);
    expect(isOk(gr)).toBe(true);
    if (!isOk(gr)) return;
    expect(gr.data.id).toBe(cr.data.id);
    expect(gr.data.name).toBe("Alpha");
  });

  it("update mutates only name, bumps updatedAt, leaves other fields alone", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T10:00:00.000Z"));
    const c = freshClient();
    const cr = await c.create({ companyId: "acme", name: "Old" });
    expect(isOk(cr)).toBe(true);
    if (!isOk(cr)) return;

    vi.setSystemTime(new Date("2026-01-01T11:00:00.000Z"));
    const ur = await c.update(cr.data.id, { name: "Bonus 2025" });
    vi.useRealTimers();

    expect(isOk(ur)).toBe(true);
    if (!isOk(ur)) return;
    expect(ur.data.name).toBe("Bonus 2025");
    expect(ur.data.variables).toEqual([]);
    expect(ur.data.ruleTree).toBeNull();
    expect(ur.data.updatedAt).toBe("2026-01-01T11:00:00.000Z");
    expect(ur.data.createdAt).toBe("2026-01-01T10:00:00.000Z");
  });

  it("update replaces the variables array atomically", async () => {
    const c = freshClient();
    const cr = await c.create({ companyId: "acme", name: "Vars" });
    expect(isOk(cr)).toBe(true);
    if (!isOk(cr)) return;

    const vars: RuleVariable[] = [
      { key: "v1", name: "Var 1", type: "float", required: true, isEnum: false, options: [] },
    ];
    const ur = await c.update(cr.data.id, { variables: vars });
    expect(isOk(ur)).toBe(true);
    if (!isOk(ur)) return;
    expect(ur.data.variables).toEqual(vars);
  });

  it("update accepts a deeply nested ruleTree and round-trips it byte-stable", async () => {
    const c = freshClient();
    const cr = await c.create({ companyId: "acme", name: "Deep" });
    expect(isOk(cr)).toBe(true);
    if (!isOk(cr)) return;

    const ur = await c.update(cr.data.id, { ruleTree: deepTree });
    expect(isOk(ur)).toBe(true);
    if (!isOk(ur)) return;

    // Round-trip via get to confirm persistence.
    const gr = await c.get(cr.data.id);
    expect(isOk(gr)).toBe(true);
    if (!isOk(gr)) return;
    expect(JSON.stringify(gr.data.ruleTree)).toBe(JSON.stringify(deepTree));
  });
});

// ─── Negative ─────────────────────────────────────────────────────────────────

describe("create — negative", () => {
  it("defaults companyId to \"default\" when the caller sends an empty string (SPA single-tenant mode)", async () => {
    const c = freshClient();
    const r = await c.create({ companyId: "", name: "X" });
    expect(r.error).toBeUndefined();
    expect(r.data?.companyId).toBe("default");
  });

  it("returns rule_name_required when name is empty", async () => {
    const c = freshClient();
    const r = await c.create({ companyId: "acme", name: "" });
    expect(r.error?.code).toBe("rule_name_required");
  });

  it("returns rule_name_required when name is whitespace-only", async () => {
    const c = freshClient();
    const r = await c.create({ companyId: "acme", name: "  " });
    expect(r.error?.code).toBe("rule_name_required");
  });

  it("returns rule_name_too_long when name exceeds 200 chars", async () => {
    const c = freshClient();
    const r = await c.create({ companyId: "acme", name: "X".repeat(201) });
    expect(r.error?.code).toBe("rule_name_too_long");
  });

  it("returns rule_name_too_long at exactly 201 chars but accepts 200", async () => {
    const c = freshClient();
    const exactlyMax = await c.create({ companyId: "acme", name: "X".repeat(200) });
    expect(isOk(exactlyMax)).toBe(true);
    const overMax = await c.create({ companyId: "acme", name: "Y".repeat(201) });
    expect(overMax.error?.code).toBe("rule_name_too_long");
  });

  it("returns rule_duplicate_name for same (companyId, name)", async () => {
    const c = freshClient();
    await c.create({ companyId: "acme", name: "Bonus" });
    const dup = await c.create({ companyId: "acme", name: "Bonus" });
    expect(dup.error?.code).toBe("rule_duplicate_name");
  });

  it("allows the same name under a different companyId", async () => {
    const c = freshClient();
    await c.create({ companyId: "acme", name: "Bonus" });
    const r = await c.create({ companyId: "beta", name: "Bonus" });
    expect(isOk(r)).toBe(true);
  });
});

describe("get — negative", () => {
  it("returns NOT_FOUND for a nonexistent id", async () => {
    const c = freshClient();
    const r = await c.get("nonexistent");
    expect(r.error?.code).toBe("NOT_FOUND");
    expect(r.data).toBeUndefined();
  });
});

describe("update — negative", () => {
  it("returns NOT_FOUND when the rule doesn't exist", async () => {
    const c = freshClient();
    const r = await c.update("nonexistent", { name: "X" });
    expect(r.error?.code).toBe("NOT_FOUND");
  });

  it("returns rule_name_required when name is updated to empty string", async () => {
    const c = freshClient();
    const cr = await c.create({ companyId: "acme", name: "Old" });
    expect(isOk(cr)).toBe(true);
    if (!isOk(cr)) return;
    const r = await c.update(cr.data.id, { name: "" });
    expect(r.error?.code).toBe("rule_name_required");
  });

  it("returns rule_name_required when name is updated to whitespace-only", async () => {
    const c = freshClient();
    const cr = await c.create({ companyId: "acme", name: "Old" });
    expect(isOk(cr)).toBe(true);
    if (!isOk(cr)) return;
    const r = await c.update(cr.data.id, { name: "   " });
    expect(r.error?.code).toBe("rule_name_required");
  });
});

// ─── Edge ─────────────────────────────────────────────────────────────────────

describe("edge cases", () => {
  // Guarantee real timers are restored even if a test fails mid-fake-timer block.
  afterEach(() => {
    vi.useRealTimers();
  });
  it("list with 0 rules returns { rules: [] } — not null, not undefined", async () => {
    const c = freshClient();
    const r = await c.list();
    expect(isOk(r)).toBe(true);
    if (!isOk(r)) return;
    expect(r.data.rules).not.toBeNull();
    expect(r.data.rules).not.toBeUndefined();
    expect(r.data.rules).toEqual([]);
  });

  it("list with 100 rules returns all of them sorted, no truncation", async () => {
    vi.useFakeTimers();
    const c = freshClient();
    const base = new Date("2026-01-01T00:00:00.000Z").getTime();
    for (let i = 0; i < 100; i++) {
      // Each rule is 1 minute apart so timestamps are always valid.
      vi.setSystemTime(new Date(base + i * 60_000));
      await c.create({ companyId: "acme", name: `Rule ${i}` });
    }
    vi.useRealTimers();
    const r = await c.list();
    expect(isOk(r)).toBe(true);
    if (!isOk(r)) return;
    expect(r.data.rules).toHaveLength(100);
    // Verify sort: index 0 is the most recent (i=99).
    expect(r.data.rules[0].name).toBe("Rule 99");
    expect(r.data.rules[99].name).toBe("Rule 0");
  });

  it("Unicode in name round-trips losslessly", async () => {
    const c = freshClient();
    const name = "Bônus ✨ مكافأة";
    const r = await c.create({ companyId: "acme", name });
    expect(isOk(r)).toBe(true);
    if (!isOk(r)) return;
    expect(r.data.name).toBe(name);
    const gr = await c.get(r.data.id);
    expect(isOk(gr)).toBe(true);
    if (!isOk(gr)) return;
    expect(gr.data.name).toBe(name);
  });

  it("special chars in companyId (spaces, /, :) are accepted as opaque strings", async () => {
    const c = freshClient();
    const ids = ["company/one", "company:two", "company three"];
    for (const companyId of ids) {
      const r = await c.create({ companyId, name: "R" });
      // Each uses a different name effectively per iteration since name must be
      // unique per companyId and these are distinct companyIds.
      expect(isOk(r)).toBe(true);
      if (!isOk(r)) continue;
      expect(r.data.companyId).toBe(companyId);
    }
  });

  it("IDs from randomUUID are unique across 100 sequential creates", async () => {
    const c = freshClient();
    const ids = new Set<string>();
    for (let i = 0; i < 100; i++) {
      const r = await c.create({ companyId: "acme", name: `Rule ${i}` });
      if (isOk(r)) ids.add(r.data.id);
    }
    expect(ids.size).toBe(100);
  });

  it("createdAt === updatedAt immediately after create", async () => {
    const c = freshClient();
    const r = await c.create({ companyId: "acme", name: "New" });
    expect(isOk(r)).toBe(true);
    if (!isOk(r)) return;
    expect(r.data.createdAt).toBe(r.data.updatedAt);
  });

  it("updatedAt is strictly later than createdAt after an update", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-01T12:00:00.000Z"));
    const c = freshClient();
    const cr = await c.create({ companyId: "acme", name: "Before" });
    expect(isOk(cr)).toBe(true);
    if (!isOk(cr)) return;

    vi.setSystemTime(new Date("2026-06-01T13:00:00.000Z"));
    const ur = await c.update(cr.data.id, { name: "After" });
    vi.useRealTimers();

    expect(isOk(ur)).toBe(true);
    if (!isOk(ur)) return;
    const created = new Date(ur.data.createdAt).getTime();
    const updated = new Date(ur.data.updatedAt).getTime();
    expect(updated).toBeGreaterThan(created);
  });

  it("storage is isolated between client instances (different keys)", async () => {
    const c1 = freshClient();
    const c2 = freshClient();
    await c1.create({ companyId: "acme", name: "In C1" });
    const r = await c2.list();
    expect(isOk(r)).toBe(true);
    if (!isOk(r)) return;
    expect(r.data.rules).toHaveLength(0);
  });

  it("list returns safe empty result when window is undefined (SSR simulation)", async () => {
    const c = freshClient();
    // Stub window away to simulate SSR.
    const origWindow = globalThis.window;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).window = undefined;
    try {
      const r = await c.list();
      expect(isOk(r)).toBe(true);
      if (!isOk(r)) return;
      expect(r.data.rules).toEqual([]);
    } finally {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (globalThis as any).window = origWindow;
    }
  });

  it("get returns NOT_FOUND when window is undefined (SSR simulation)", async () => {
    const c = freshClient();
    const origWindow = globalThis.window;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).window = undefined;
    try {
      const r = await c.get("any-id");
      expect(r.error?.code).toBe("NOT_FOUND");
    } finally {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (globalThis as any).window = origWindow;
    }
  });

  it("create returns an error (not a throw) when window is undefined (SSR simulation)", async () => {
    const c = freshClient();
    const origWindow = globalThis.window;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).window = undefined;
    try {
      const r = await c.create({ companyId: "acme", name: "SSR" });
      // An error is returned rather than throwing.
      expect(r.error).toBeDefined();
    } finally {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (globalThis as any).window = origWindow;
    }
  });

  it("update returns an error (not a throw) when window is undefined (SSR simulation)", async () => {
    const c = freshClient();
    const origWindow = globalThis.window;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).window = undefined;
    try {
      const r = await c.update("any-id", { name: "SSR" });
      expect(r.error).toBeDefined();
    } finally {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (globalThis as any).window = origWindow;
    }
  });

  it("companyId is not overwritten by update", async () => {
    const c = freshClient();
    const cr = await c.create({ companyId: "acme", name: "Test" });
    expect(isOk(cr)).toBe(true);
    if (!isOk(cr)) return;

    // UpdateRuleRequest has no companyId field; verify the shape enforces this
    // by checking the stored value is unchanged after a name update.
    const ur = await c.update(cr.data.id, { name: "Updated" });
    expect(isOk(ur)).toBe(true);
    if (!isOk(ur)) return;
    expect(ur.data.companyId).toBe("acme");
  });

  it("partial update with only ruleTree leaves name and variables unchanged", async () => {
    const c = freshClient();
    const cr = await c.create({ companyId: "acme", name: "Partial" });
    expect(isOk(cr)).toBe(true);
    if (!isOk(cr)) return;
    const vars: RuleVariable[] = [
      { key: "v", name: "V", type: "string", required: false, isEnum: false, options: [] },
    ];
    await c.update(cr.data.id, { variables: vars });
    const ur = await c.update(cr.data.id, { ruleTree: { kind: "formula", formula: { expr: "1" } } });
    expect(isOk(ur)).toBe(true);
    if (!isOk(ur)) return;
    expect(ur.data.name).toBe("Partial");
    expect(ur.data.variables).toEqual(vars);
  });
});

// ─── After each cleanup ───────────────────────────────────────────────────────

afterEach(() => {
  // Belt-and-suspenders: clear any keys our tests wrote. The per-test unique
  // keys already isolate tests; this prevents leftover entries from leaking
  // between suites if the counter somehow resets.
  for (let i = 0; i <= keyCounter; i++) {
    window.localStorage.removeItem(`calc-engine.rules.test.${i}`);
  }
});
