// Page-level integration tests for /rules/[id].
//
// We test RuleDetailInner directly (the component that contains all page logic)
// rather than the default-exported page wrapper (which calls React.use(params)
// and suspends in jsdom). The wrapper is a trivial one-liner; RuleDetailInner
// is where all the testable behaviour lives.
//
// next/navigation is fully mocked so useRouter / useSearchParams work in jsdom.
// The real rules-client module is replaced with the rulesStub so tests run
// without a real backend. The stub is seeded via localStorage before each test.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { RULES_STORAGE_KEY, RulesStubClient, rulesStub } from "@/lib/rules-stub-client";
import type { Rule } from "@/lib/rules-types";
import { RuleDetailInner } from "./RuleDetailInner";

// ── next/navigation mock ──────────────────────────────────────────────────────

const mockPush = vi.fn();
const mockReplace = vi.fn();
let mockTab = "variables"; // controls what useSearchParams().get("tab") returns

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
  useSearchParams: () => ({
    get: (key: string) => (key === "tab" ? mockTab : null),
    toString: () => (mockTab ? `tab=${mockTab}` : ""),
  }),
}));

// ── rules-client mock ─────────────────────────────────────────────────────────
// Replace the real fetch-backed rulesClient with the localStorage stub so tests
// work without a backend. The stub already satisfies the RulesClient interface.

vi.mock("@/lib/rules-client", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/rules-client")>();
  return {
    ...original,
    rulesClient: rulesStub,
  };
});

// ── localStorage helpers ──────────────────────────────────────────────────────
// The rulesStub is keyed at RULES_STORAGE_KEY. Seed before each test.

function seedRule(rule: Rule) {
  const raw = window.localStorage.getItem(RULES_STORAGE_KEY);
  const store = raw ? (JSON.parse(raw) as { rules: Rule[] }) : { rules: [] };
  store.rules = store.rules.filter((r) => r.id !== rule.id);
  store.rules.push(rule);
  window.localStorage.setItem(RULES_STORAGE_KEY, JSON.stringify(store));
}

function clearRules() {
  window.localStorage.removeItem(RULES_STORAGE_KEY);
}

const SAMPLE_RULE: Rule = {
  id: "rule-test-1",
  key: "bonus_calc",
  companyId: "acme",
  name: "Bonus Calc",
  status: "draft",
  version: 0,
  variables: [
    { key: "tier", name: "Tier", type: "string", required: true, isEnum: true, options: [{ key: "Premium", value: "premium" }] },
    { key: "qty", name: "Quantity", type: "float", required: true, isEnum: false, options: [] },
  ],
  ruleTree: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

beforeEach(() => {
  clearRules();
  mockTab = "variables";
  mockPush.mockClear();
  mockReplace.mockClear();
});

afterEach(() => {
  clearRules();
});

// ── Positive ─────────────────────────────────────────────────────────────────

describe("RuleDetailPage — positive", () => {
  it("renders the page header with name, company badge, status badge", async () => {
    seedRule(SAMPLE_RULE);
    render(<RuleDetailInner id="rule-test-1" />);

    await waitFor(() => expect(screen.getByTestId("rule-detail-page")).toBeInTheDocument());
    expect(screen.getByTestId("rule-name-display")).toHaveTextContent("Bonus Calc");
    expect(screen.getByTestId("rule-company-badge")).toHaveTextContent("acme");
    expect(screen.getByTestId("rule-status-badge")).toHaveTextContent("draft");
  });

  it("default tab is Variables; Variables tab content is visible", async () => {
    seedRule(SAMPLE_RULE);
    render(<RuleDetailInner id="rule-test-1" />);

    await waitFor(() => expect(screen.getByTestId("rule-variables-tab")).toBeInTheDocument());
    // Variables table has the seeded variables.
    expect(screen.getByTestId("rule-variable-row-tier")).toBeInTheDocument();
    expect(screen.getByTestId("rule-variable-row-qty")).toBeInTheDocument();
    // Rule config tab is NOT visible.
    expect(screen.queryByTestId("rule-config-tab")).toBeNull();
  });

  it("clicking Rule Config tab calls router.replace with ?tab=config", async () => {
    const user = userEvent.setup();
    seedRule(SAMPLE_RULE);
    render(<RuleDetailInner id="rule-test-1" />);

    await waitFor(() => expect(screen.getByTestId("tab-config")).toBeInTheDocument());
    await user.click(screen.getByTestId("tab-config"));
    expect(mockReplace).toHaveBeenCalledWith(expect.stringContaining("tab=config"));
  });

  it("respects ?tab=config initial param and renders the rule config editor", async () => {
    mockTab = "config";
    seedRule(SAMPLE_RULE);
    render(<RuleDetailInner id="rule-test-1" />);

    await waitFor(() => expect(screen.getByTestId("rule-config-tab")).toBeInTheDocument());
    expect(screen.queryByTestId("rule-variables-tab")).toBeNull();
    // No saved tree → empty affordance
    expect(screen.getByTestId("rule-node-empty")).toBeInTheDocument();
  });

  it("Rule Config tab shows the formula editor when ruleTree is a formula node", async () => {
    mockTab = "config";
    seedRule({
      ...SAMPLE_RULE,
      ruleTree: { kind: "formula", formula: { expr: "{qty} * 10" } },
    });
    render(<RuleDetailInner id="rule-test-1" />);

    await waitFor(() => expect(screen.getByTestId("rule-config-tab")).toBeInTheDocument());
    // Formula editor should be present and contain the expression
    expect(screen.getByTestId("formula-editor")).toBeInTheDocument();
    expect(screen.getByTestId("formula-expr-input")).toHaveValue("{qty} * 10");
  });

  it("?tab=evaluate shows the evaluate preview panel", async () => {
    mockTab = "evaluate";
    seedRule(SAMPLE_RULE);
    render(<RuleDetailInner id="rule-test-1" />);

    await waitFor(() =>
      expect(screen.getByTestId("evaluate-preview-tab")).toBeInTheDocument(),
    );
    expect(screen.queryByTestId("rule-variables-tab")).toBeNull();
    expect(screen.queryByTestId("rule-config-tab")).toBeNull();
  });

  it("clicking Evaluate tab calls router.replace with ?tab=evaluate", async () => {
    const user = userEvent.setup();
    seedRule(SAMPLE_RULE);
    render(<RuleDetailInner id="rule-test-1" />);

    await waitFor(() => expect(screen.getByTestId("tab-evaluate")).toBeInTheDocument());
    await user.click(screen.getByTestId("tab-evaluate"));
    expect(mockReplace).toHaveBeenCalledWith(expect.stringContaining("tab=evaluate"));
  });

  it("editing the rule name in the header persists via stub", async () => {
    const user = userEvent.setup();
    seedRule(SAMPLE_RULE);
    render(<RuleDetailInner id="rule-test-1" />);

    await waitFor(() => expect(screen.getByTestId("rule-name-display")).toBeInTheDocument());
    // Open inline edit.
    await user.click(screen.getByTestId("rule-name-display"));
    const input = await screen.findByTestId("rule-name-input");
    await user.clear(input);
    await user.type(input, "New Name");
    // Commit via Enter.
    await user.keyboard("{Enter}");
    await waitFor(() => expect(screen.getByTestId("rule-name-display")).toHaveTextContent("New Name"));

    // Verify persistence through the stub.
    const c = new RulesStubClient();
    const r = await c.get("rule-test-1");
    expect(r.data?.name).toBe("New Name");
  });

  it("editing name to empty string shows inline error and keeps input open", async () => {
    const user = userEvent.setup();
    seedRule(SAMPLE_RULE);
    render(<RuleDetailInner id="rule-test-1" />);

    await waitFor(() => expect(screen.getByTestId("rule-name-display")).toBeInTheDocument());
    await user.click(screen.getByTestId("rule-name-display"));
    const input = await screen.findByTestId("rule-name-input");
    await user.clear(input);
    await user.keyboard("{Enter}");
    // Input stays open.
    expect(screen.getByTestId("rule-name-input")).toBeInTheDocument();
    // Error message appears.
    await waitFor(() => expect(screen.getByTestId("rule-name-error")).toBeInTheDocument());
    expect(screen.getByTestId("rule-name-error")).toHaveTextContent("required");
  });

  it("does not double-commit when Enter triggers commit (onBlur re-entry guard)", async () => {
    // Regression test for the onBlur + Enter double-commit bug. Pressing Enter
    // disables the input, which causes onBlur to fire — without the savingName
    // re-entry guard, commitName would be called twice and issue two updates.
    const user = userEvent.setup();
    seedRule(SAMPLE_RULE);
    const spy = vi.spyOn(rulesStub, "update");
    try {
      render(<RuleDetailInner id="rule-test-1" />);
      await waitFor(() => expect(screen.getByTestId("rule-name-display")).toBeInTheDocument());
      await user.click(screen.getByTestId("rule-name-display"));
      const input = await screen.findByTestId("rule-name-input");
      await user.clear(input);
      await user.type(input, "Renamed Once");
      await user.keyboard("{Enter}");
      await waitFor(() =>
        expect(screen.getByTestId("rule-name-display")).toHaveTextContent("Renamed Once"),
      );
      expect(spy).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
    }
  });

  it("shows Variables tab content when ?tab=variables is set explicitly", async () => {
    mockTab = "variables";
    seedRule(SAMPLE_RULE);
    render(<RuleDetailInner id="rule-test-1" />);

    await waitFor(() => expect(screen.getByTestId("rule-variables-tab")).toBeInTheDocument());
  });
});

// ── Not-found state ───────────────────────────────────────────────────────────

describe("RuleDetailPage — not found", () => {
  it("renders the not-found state when the rule doesn't exist", async () => {
    render(<RuleDetailInner id="does-not-exist" />);

    await waitFor(() => expect(screen.getByTestId("rule-detail-not-found")).toBeInTheDocument());
    // The tab UI must NOT be rendered.
    expect(screen.queryByTestId("tab-variables")).toBeNull();
    // A back link is present.
    expect(screen.getByRole("link", { name: /back to rules/i })).toBeInTheDocument();
  });
});

// ── Tab switching ─────────────────────────────────────────────────────────────

describe("RuleDetailPage — tab switching", () => {
  it("clicking Variables tab calls router.replace with ?tab=variables", async () => {
    const user = userEvent.setup();
    mockTab = "config";
    seedRule(SAMPLE_RULE);
    render(<RuleDetailInner id="rule-test-1" />);

    await waitFor(() => expect(screen.getByTestId("tab-variables")).toBeInTheDocument());
    await user.click(screen.getByTestId("tab-variables"));
    expect(mockReplace).toHaveBeenCalledWith(expect.stringContaining("tab=variables"));
  });
});
