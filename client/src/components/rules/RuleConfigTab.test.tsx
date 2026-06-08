// Integration tests for RuleConfigTab — dirty state, save, discard, validate,
// publish, and error handling.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { Rule, RulesClient } from "@/lib/rules-types";
import { RuleConfigTab } from "./RuleConfigTab";

// ── Helpers ───────────────────────────────────────────────────────────────────

let keyCounter = 0;

function makeRule(overrides: Partial<Rule> = {}): Rule {
  keyCounter += 1;
  return {
    id: `rule-rct-${keyCounter}`,
    key: `rule_rct_${keyCounter}`,
    companyId: "test-co",
    name: "Test Rule",
    status: "draft",
    version: 0,
    variables: [],
    ruleTree: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeClient(overrides: Partial<RulesClient> = {}): RulesClient {
  return {
    list: vi.fn(),
    get: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    validate: vi.fn().mockResolvedValue({ data: { valid: true, errors: [] } }),
    publish: vi.fn(),
    evaluate: vi.fn(),
    ...overrides,
  };
}

beforeEach(() => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
});

afterEach(() => {
  vi.clearAllMocks();
});

function renderTab(rule: Rule, client: RulesClient = makeClient(), onSave = vi.fn()) {
  return render(<RuleConfigTab rule={rule} rulesClient={client} onSave={onSave} />);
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

  it("Validate button is enabled initially", () => {
    renderTab(makeRule());
    expect(screen.getByTestId("rule-config-validate")).not.toBeDisabled();
  });

  it("Publish button is enabled for a draft rule", () => {
    renderTab(makeRule({ status: "draft" }));
    expect(screen.getByTestId("rule-config-publish")).not.toBeDisabled();
  });

  it("Publish button is disabled for a published rule", () => {
    renderTab(makeRule({ status: "published" }));
    expect(screen.getByTestId("rule-config-publish")).toBeDisabled();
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
  it("calls rulesClient.update with the current ruleTree on save", async () => {
    const rule = makeRule({ ruleTree: null });
    const updateMock = vi.fn().mockResolvedValue({
      data: { ...rule, ruleTree: { kind: "formula", formula: { expr: "" } } },
    });
    const client = makeClient({ update: updateMock });

    renderTab(rule, client);
    await userEvent.click(screen.getByTestId("rule-node-start-formula"));
    await userEvent.click(screen.getByTestId("rule-config-save"));

    await waitFor(() => {
      expect(updateMock).toHaveBeenCalledWith(rule.id, {
        ruleTree: { kind: "formula", formula: { expr: "" } },
      });
    });
  });

  it("calls onSave with updated rule after successful save", async () => {
    const rule = makeRule({ ruleTree: null });
    const updatedRule = { ...rule, ruleTree: { kind: "formula" as const, formula: { expr: "" } } };
    const client = makeClient({ update: vi.fn().mockResolvedValue({ data: updatedRule }) });

    const onSave = vi.fn();
    renderTab(rule, client, onSave);
    await userEvent.click(screen.getByTestId("rule-node-start-formula"));
    await userEvent.click(screen.getByTestId("rule-config-save"));

    await waitFor(() => expect(onSave).toHaveBeenCalledWith(updatedRule));
  });

  it("disables Save after successful save (not dirty)", async () => {
    const rule = makeRule({ ruleTree: null });
    const updatedRule = { ...rule, ruleTree: { kind: "formula" as const, formula: { expr: "" } } };
    const client = makeClient({ update: vi.fn().mockResolvedValue({ data: updatedRule }) });

    renderTab(rule, client);
    await userEvent.click(screen.getByTestId("rule-node-start-formula"));
    await userEvent.click(screen.getByTestId("rule-config-save"));

    await waitFor(() => expect(screen.getByTestId("rule-config-save")).toBeDisabled());
  });

  it("shows Saved flash after successful save", async () => {
    const rule = makeRule({ ruleTree: null });
    const updatedRule = { ...rule, ruleTree: { kind: "formula" as const, formula: { expr: "" } } };
    const client = makeClient({ update: vi.fn().mockResolvedValue({ data: updatedRule }) });

    renderTab(rule, client);
    await userEvent.click(screen.getByTestId("rule-node-start-formula"));
    await userEvent.click(screen.getByTestId("rule-config-save"));

    await waitFor(() =>
      expect(screen.getByTestId("rule-config-saved-flash")).toBeInTheDocument(),
    );
  });

  it("saves the formula expression correctly", async () => {
    const rule = makeRule({ ruleTree: { kind: "formula", formula: { expr: "" } } });
    const updatedRule = { ...rule, ruleTree: { kind: "formula" as const, formula: { expr: "x + 1" } } };
    const updateMock = vi.fn().mockResolvedValue({ data: updatedRule });
    const client = makeClient({ update: updateMock });

    renderTab(rule, client);
    await userEvent.type(screen.getByTestId("formula-expr-input"), "x + 1");
    await userEvent.click(screen.getByTestId("rule-config-save"));

    await waitFor(() => {
      expect(updateMock).toHaveBeenCalledWith(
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
    const client = makeClient({
      update: vi.fn().mockResolvedValue({
        error: { code: "INTERNAL_ERROR", message: "Something went wrong", errors: [] },
      }),
    });

    renderTab(rule, client);
    await userEvent.click(screen.getByTestId("rule-node-start-formula"));
    await userEvent.click(screen.getByTestId("rule-config-save"));

    await waitFor(() => expect(screen.getByTestId("error-alert")).toBeInTheDocument());
  });

  it("does not call onSave on failure", async () => {
    const rule = makeRule({ ruleTree: null });
    const client = makeClient({
      update: vi.fn().mockResolvedValue({
        error: { code: "INTERNAL_ERROR", message: "fail", errors: [] },
      }),
    });

    const onSave = vi.fn();
    renderTab(rule, client, onSave);
    await userEvent.click(screen.getByTestId("rule-node-start-formula"));
    await userEvent.click(screen.getByTestId("rule-config-save"));

    await waitFor(() => expect(screen.getByTestId("error-alert")).toBeInTheDocument());
    expect(onSave).not.toHaveBeenCalled();
  });
});

// ── Validate ──────────────────────────────────────────────────────────────────

describe("RuleConfigTab — validate", () => {
  it("shows 'Valid' flash when validation succeeds", async () => {
    const rule = makeRule();
    const client = makeClient({
      validate: vi.fn().mockResolvedValue({ data: { valid: true, errors: [] } }),
    });

    renderTab(rule, client);
    await userEvent.click(screen.getByTestId("rule-config-validate"));

    await waitFor(() =>
      expect(screen.getByTestId("rule-config-validate-ok")).toBeInTheDocument(),
    );
  });

  it("shows validation errors list when validation fails", async () => {
    const rule = makeRule();
    const client = makeClient({
      validate: vi.fn().mockResolvedValue({
        data: {
          valid: false,
          errors: [{ path: "ruleTree", code: "MISSING_FIELD", message: "Rule tree is empty" }],
        },
      }),
    });

    renderTab(rule, client);
    await userEvent.click(screen.getByTestId("rule-config-validate"));

    await waitFor(() =>
      expect(screen.getByTestId("rule-config-validate-errors")).toBeInTheDocument(),
    );
    expect(screen.getByTestId("validate-error-0")).toHaveTextContent("Rule tree is empty");
  });

  it("surfaces the error path on each validate error item", async () => {
    const rule = makeRule();
    const client = makeClient({
      validate: vi.fn().mockResolvedValue({
        data: {
          valid: false,
          errors: [
            { path: "ruleTree.branches[0].condition", code: "MISSING_FIELD", message: "No condition" },
          ],
        },
      }),
    });

    renderTab(rule, client);
    await userEvent.click(screen.getByTestId("rule-config-validate"));

    await waitFor(() => expect(screen.getByTestId("validate-error-0")).toBeInTheDocument());
    expect(screen.getByTestId("validate-error-0")).toHaveAttribute(
      "data-error-path",
      "ruleTree.branches[0].condition",
    );
  });

  it("clears validate-ok when the tree changes after a valid result", async () => {
    const rule = makeRule({ ruleTree: { kind: "formula", formula: { expr: "1" } } });
    const client = makeClient({
      validate: vi.fn().mockResolvedValue({ data: { valid: true, errors: [] } }),
    });

    renderTab(rule, client);
    await userEvent.click(screen.getByTestId("rule-config-validate"));
    await waitFor(() =>
      expect(screen.getByTestId("rule-config-validate-ok")).toBeInTheDocument(),
    );

    // Make a change — the "Valid" flash should disappear.
    await userEvent.type(screen.getByTestId("formula-expr-input"), "2");
    expect(screen.queryByTestId("rule-config-validate-ok")).toBeNull();
  });

  it("shows ErrorAlert when validate network call fails", async () => {
    const rule = makeRule();
    const client = makeClient({
      validate: vi.fn().mockResolvedValue({
        error: { code: "INTERNAL_ERROR", message: "server blew up", errors: [] },
      }),
    });

    renderTab(rule, client);
    await userEvent.click(screen.getByTestId("rule-config-validate"));

    await waitFor(() => expect(screen.getByTestId("error-alert")).toBeInTheDocument());
  });
});

// ── Publish ───────────────────────────────────────────────────────────────────

describe("RuleConfigTab — publish", () => {
  it("calls rulesClient.publish with the rule id", async () => {
    const rule = makeRule({ status: "draft" });
    const publishMock = vi.fn().mockResolvedValue({ data: { ...rule, status: "published" } });
    const client = makeClient({ publish: publishMock });

    renderTab(rule, client);
    await userEvent.click(screen.getByTestId("rule-config-publish"));

    await waitFor(() => expect(publishMock).toHaveBeenCalledWith(rule.id));
  });

  it("calls onSave with the published rule", async () => {
    const rule = makeRule({ status: "draft" });
    const publishedRule = { ...rule, status: "published" as const };
    const client = makeClient({
      publish: vi.fn().mockResolvedValue({ data: publishedRule }),
    });

    const onSave = vi.fn();
    renderTab(rule, client, onSave);
    await userEvent.click(screen.getByTestId("rule-config-publish"));

    await waitFor(() => expect(onSave).toHaveBeenCalledWith(publishedRule));
  });

  it("shows Published flash after successful publish", async () => {
    const rule = makeRule({ status: "draft" });
    const client = makeClient({
      publish: vi.fn().mockResolvedValue({ data: { ...rule, status: "published" } }),
    });

    renderTab(rule, client);
    await userEvent.click(screen.getByTestId("rule-config-publish"));

    await waitFor(() =>
      expect(screen.getByTestId("rule-config-published-flash")).toBeInTheDocument(),
    );
  });

  it("shows publish error on failure", async () => {
    const rule = makeRule({ status: "draft" });
    const client = makeClient({
      publish: vi.fn().mockResolvedValue({
        error: { code: "VALIDATION_FAILED", message: "Rule has errors", errors: [] },
      }),
    });

    renderTab(rule, client);
    await userEvent.click(screen.getByTestId("rule-config-publish"));

    await waitFor(() =>
      expect(screen.getByTestId("rule-config-publish-error")).toBeInTheDocument(),
    );
  });

  it("does not call onSave on publish failure", async () => {
    const rule = makeRule({ status: "draft" });
    const client = makeClient({
      publish: vi.fn().mockResolvedValue({
        error: { code: "VALIDATION_FAILED", message: "invalid", errors: [] },
      }),
    });

    const onSave = vi.fn();
    renderTab(rule, client, onSave);
    await userEvent.click(screen.getByTestId("rule-config-publish"));

    await waitFor(() =>
      expect(screen.getByTestId("rule-config-publish-error")).toBeInTheDocument(),
    );
    expect(onSave).not.toHaveBeenCalled();
  });
});
