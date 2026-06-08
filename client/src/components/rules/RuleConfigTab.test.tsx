// Integration tests for RuleConfigTab — dirty state, save, discard, error handling.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { Rule } from "@/lib/rules-types";
import { RuleConfigTab } from "./RuleConfigTab";

// ── Mock rulesStub ────────────────────────────────────────────────────────────
// vi.hoisted runs before vi.mock so we can reference the mock function safely.
const { mockUpdate } = vi.hoisted(() => ({ mockUpdate: vi.fn() }));

vi.mock("@/lib/rules-stub-client", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/rules-stub-client")>();
  return {
    ...original,
    rulesStub: {
      list: vi.fn(),
      get: vi.fn(),
      create: vi.fn(),
      update: mockUpdate,
    },
  };
});

// ── Helpers ───────────────────────────────────────────────────────────────────

let keyCounter = 0;

function makeRule(overrides: Partial<Rule> = {}): Rule {
  keyCounter += 1;
  return {
    id: `rule-rct-${keyCounter}`,
    companyId: "test-co",
    name: "Test Rule",
    status: "draft",
    variables: [],
    ruleTree: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

beforeEach(() => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
});

afterEach(() => {
  vi.clearAllMocks();
});

function renderTab(rule: Rule, onSave = vi.fn()) {
  return render(<RuleConfigTab rule={rule} onSave={onSave} />);
}

// ── Initial render ────────────────────────────────────────────────────────────

describe("RuleConfigTab — initial render", () => {
  it("shows empty-tree affordance when rule.ruleTree is null", () => {
    renderTab(makeRule({ ruleTree: null }));
    expect(screen.getByTestId("rule-node-empty")).toBeInTheDocument();
  });

  it("Save button is disabled initially (no changes)", () => {
    renderTab(makeRule());
    expect(screen.getByTestId("rule-config-save")).toBeDisabled();
  });

  it("Discard button is disabled initially", () => {
    renderTab(makeRule());
    expect(screen.getByTestId("rule-config-discard")).toBeDisabled();
  });
});

// ── Dirty tracking ────────────────────────────────────────────────────────────

describe("RuleConfigTab — dirty tracking", () => {
  it("enables Save and Discard after making a change", async () => {
    renderTab(makeRule({ ruleTree: null }));
    await userEvent.click(screen.getByTestId("rule-node-start-formula"));
    expect(screen.getByTestId("rule-config-save")).not.toBeDisabled();
    expect(screen.getByTestId("rule-config-discard")).not.toBeDisabled();
  });

  it("Discard reverts to original ruleTree and resets dirty state", async () => {
    const rule = makeRule({ ruleTree: null });
    renderTab(rule);
    await userEvent.click(screen.getByTestId("rule-node-start-formula"));
    // Now dirty — a formula editor should be showing
    expect(screen.getByTestId("formula-editor")).toBeInTheDocument();
    await userEvent.click(screen.getByTestId("rule-config-discard"));
    // Back to empty
    expect(screen.getByTestId("rule-node-empty")).toBeInTheDocument();
    // Save disabled again
    expect(screen.getByTestId("rule-config-save")).toBeDisabled();
  });
});

// ── Save ─────────────────────────────────────────────────────────────────────

describe("RuleConfigTab — save", () => {
  it("calls rulesStub.update with the current ruleTree on save", async () => {
    const rule = makeRule({ ruleTree: null });
    mockUpdate.mockResolvedValueOnce({ data: { ...rule, ruleTree: { kind: "formula", formula: { expr: "" } } } });

    renderTab(rule);
    await userEvent.click(screen.getByTestId("rule-node-start-formula"));
    await userEvent.click(screen.getByTestId("rule-config-save"));

    await waitFor(() => {
      expect(mockUpdate).toHaveBeenCalledWith(
        rule.id,
        { ruleTree: { kind: "formula", formula: { expr: "" } } },
      );
    });
  });

  it("calls onSave with updated rule after successful save", async () => {
    const rule = makeRule({ ruleTree: null });
    const updatedRule = { ...rule, ruleTree: { kind: "formula" as const, formula: { expr: "" } } };
    mockUpdate.mockResolvedValueOnce({ data: updatedRule });

    const onSave = vi.fn();
    renderTab(rule, onSave);
    await userEvent.click(screen.getByTestId("rule-node-start-formula"));
    await userEvent.click(screen.getByTestId("rule-config-save"));

    await waitFor(() => expect(onSave).toHaveBeenCalledWith(updatedRule));
  });

  it("disables Save after successful save (not dirty)", async () => {
    const rule = makeRule({ ruleTree: null });
    const updatedRule = { ...rule, ruleTree: { kind: "formula" as const, formula: { expr: "" } } };
    mockUpdate.mockResolvedValueOnce({ data: updatedRule });

    renderTab(rule);
    await userEvent.click(screen.getByTestId("rule-node-start-formula"));
    await userEvent.click(screen.getByTestId("rule-config-save"));

    await waitFor(() => expect(screen.getByTestId("rule-config-save")).toBeDisabled());
  });

  it("shows Saved flash after successful save", async () => {
    const rule = makeRule({ ruleTree: null });
    const updatedRule = { ...rule, ruleTree: { kind: "formula" as const, formula: { expr: "" } } };
    mockUpdate.mockResolvedValueOnce({ data: updatedRule });

    renderTab(rule);
    await userEvent.click(screen.getByTestId("rule-node-start-formula"));
    await userEvent.click(screen.getByTestId("rule-config-save"));

    await waitFor(() => expect(screen.getByTestId("rule-config-saved-flash")).toBeInTheDocument());
  });

  it("saves the formula expression correctly", async () => {
    const rule = makeRule({ ruleTree: { kind: "formula", formula: { expr: "" } } });
    const updatedRule = { ...rule, ruleTree: { kind: "formula" as const, formula: { expr: "x + 1" } } };
    mockUpdate.mockResolvedValueOnce({ data: updatedRule });

    renderTab(rule);
    await userEvent.type(screen.getByTestId("formula-expr-input"), "x + 1");
    await userEvent.click(screen.getByTestId("rule-config-save"));

    await waitFor(() => {
      expect(mockUpdate).toHaveBeenCalledWith(
        rule.id,
        { ruleTree: expect.objectContaining({ formula: { expr: "x + 1" } }) },
      );
    });
  });
});

// ── Save error ────────────────────────────────────────────────────────────────

describe("RuleConfigTab — save error", () => {
  it("renders ErrorAlert on save failure", async () => {
    const rule = makeRule({ ruleTree: null });
    mockUpdate.mockResolvedValueOnce({
      error: { code: "INTERNAL_ERROR", message: "Something went wrong", errors: [] },
    });

    renderTab(rule);
    await userEvent.click(screen.getByTestId("rule-node-start-formula"));
    await userEvent.click(screen.getByTestId("rule-config-save"));

    await waitFor(() => expect(screen.getByTestId("error-alert")).toBeInTheDocument());
  });

  it("does not call onSave on failure", async () => {
    const rule = makeRule({ ruleTree: null });
    mockUpdate.mockResolvedValueOnce({
      error: { code: "INTERNAL_ERROR", message: "fail", errors: [] },
    });

    const onSave = vi.fn();
    renderTab(rule, onSave);
    await userEvent.click(screen.getByTestId("rule-node-start-formula"));
    await userEvent.click(screen.getByTestId("rule-config-save"));

    await waitFor(() => expect(screen.getByTestId("error-alert")).toBeInTheDocument());
    expect(onSave).not.toHaveBeenCalled();
  });
});
