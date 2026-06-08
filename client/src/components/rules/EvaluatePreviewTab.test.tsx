// Tests for EvaluatePreviewTab — the evaluate/preview pane.

import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// Helper: set the value of a textarea/input without triggering the key-by-key
// userEvent.type behaviour (which interprets `{` as a special key).
function setInputValue(element: Element, value: string) {
  fireEvent.change(element, { target: { value } });
}

import type { Rule, RulesClient } from "@/lib/rules-types";
import { EvaluatePreviewTab } from "./EvaluatePreviewTab";

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeRule(overrides: Partial<Rule> = {}): Rule {
  return {
    id: "rule-1",
    key: "bonus_calc",
    companyId: "acme",
    name: "Bonus Calc",
    status: "published",
    version: 3,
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
    validate: vi.fn(),
    publish: vi.fn(),
    evaluate: vi.fn(),
    ...overrides,
  };
}

// ── Initial render ────────────────────────────────────────────────────────────

describe("EvaluatePreviewTab — initial render", () => {
  it("renders the variables JSON textarea with empty object default", () => {
    render(<EvaluatePreviewTab rule={makeRule()} rulesClient={makeClient()} />);
    expect(screen.getByTestId("evaluate-variables-json")).toHaveValue("{}");
  });

  it("renders the evaluate button", () => {
    render(<EvaluatePreviewTab rule={makeRule()} rulesClient={makeClient()} />);
    expect(screen.getByTestId("evaluate-submit")).toBeInTheDocument();
  });

  it("does not show the unpublished warning for a published rule", () => {
    render(<EvaluatePreviewTab rule={makeRule({ status: "published" })} rulesClient={makeClient()} />);
    expect(screen.queryByTestId("evaluate-unpublished-warning")).toBeNull();
  });

  it("shows the unpublished warning for a draft rule", () => {
    render(<EvaluatePreviewTab rule={makeRule({ status: "draft" })} rulesClient={makeClient()} />);
    expect(screen.getByTestId("evaluate-unpublished-warning")).toBeInTheDocument();
  });

  it("include-trace checkbox is checked by default", () => {
    render(<EvaluatePreviewTab rule={makeRule()} rulesClient={makeClient()} />);
    expect(screen.getByTestId("evaluate-include-trace")).toBeChecked();
  });

  it("evaluate button is enabled with valid default JSON", () => {
    render(<EvaluatePreviewTab rule={makeRule()} rulesClient={makeClient()} />);
    expect(screen.getByTestId("evaluate-submit")).not.toBeDisabled();
  });
});

// ── JSON validation ───────────────────────────────────────────────────────────

describe("EvaluatePreviewTab — JSON validation", () => {
  it("shows JSON error when the textarea is not valid JSON", () => {
    render(<EvaluatePreviewTab rule={makeRule()} rulesClient={makeClient()} />);
    const ta = screen.getByTestId("evaluate-variables-json");
    setInputValue(ta, "{invalid");
    expect(screen.getByTestId("evaluate-json-error")).toBeInTheDocument();
  });

  it("disables the evaluate button when JSON is invalid", () => {
    render(<EvaluatePreviewTab rule={makeRule()} rulesClient={makeClient()} />);
    const ta = screen.getByTestId("evaluate-variables-json");
    setInputValue(ta, "not json");
    expect(screen.getByTestId("evaluate-submit")).toBeDisabled();
  });

  it("clears JSON error when valid JSON is entered", () => {
    render(<EvaluatePreviewTab rule={makeRule()} rulesClient={makeClient()} />);
    const ta = screen.getByTestId("evaluate-variables-json");
    setInputValue(ta, "bad");
    expect(screen.getByTestId("evaluate-json-error")).toBeInTheDocument();
    setInputValue(ta, '{"a":1}');
    expect(screen.queryByTestId("evaluate-json-error")).toBeNull();
  });

  it("shows error when JSON is a JSON array (not an object)", async () => {
    const user = userEvent.setup();
    render(<EvaluatePreviewTab rule={makeRule()} rulesClient={makeClient()} />);
    const ta = screen.getByTestId("evaluate-variables-json");
    setInputValue(ta, "[]");
    await user.click(screen.getByTestId("evaluate-submit"));
    // JSON is syntactically valid but semantically wrong (array ≠ object)
    await waitFor(() =>
      expect(screen.getByTestId("evaluate-json-error")).toBeInTheDocument(),
    );
  });
});

// ── Happy-path evaluation ─────────────────────────────────────────────────────

describe("EvaluatePreviewTab — successful evaluation", () => {
  it("calls rulesClient.evaluate with rule.key and parsed variables", async () => {
    const user = userEvent.setup();
    const evaluateMock = vi.fn().mockResolvedValue({
      data: { value: "1000.00", ruleVersion: 3 },
    });
    const client = makeClient({ evaluate: evaluateMock });
    const rule = makeRule({ key: "bonus_calc" });

    render(<EvaluatePreviewTab rule={rule} rulesClient={client} />);
    const ta = screen.getByTestId("evaluate-variables-json");
    setInputValue(ta, '{"base_salary":5000}');
    await user.click(screen.getByTestId("evaluate-submit"));

    await waitFor(() => expect(evaluateMock).toHaveBeenCalled());
    expect(evaluateMock).toHaveBeenCalledWith(
      "bonus_calc",
      expect.objectContaining({ variables: { base_salary: 5000 } }),
    );
  });

  it("displays the result value", async () => {
    const user = userEvent.setup();
    const client = makeClient({
      evaluate: vi.fn().mockResolvedValue({
        data: { value: "4500.00", ruleVersion: 3 },
      }),
    });

    render(<EvaluatePreviewTab rule={makeRule()} rulesClient={client} />);
    await user.click(screen.getByTestId("evaluate-submit"));

    await waitFor(() => expect(screen.getByTestId("evaluate-result")).toBeInTheDocument());
    expect(screen.getByTestId("evaluate-result-value")).toHaveTextContent("4500.00");
  });

  it("displays the trace when present", async () => {
    const user = userEvent.setup();
    const client = makeClient({
      evaluate: vi.fn().mockResolvedValue({
        data: {
          value: "100.00",
          ruleVersion: 1,
          trace: {
            matchedBranch: 0,
            formula: "{base} * 2",
            conditions: [{ path: "branches[0]", result: true }],
            resolvedVars: { base: "50" },
          },
        },
      }),
    });

    render(<EvaluatePreviewTab rule={makeRule()} rulesClient={client} />);
    await user.click(screen.getByTestId("evaluate-submit"));

    await waitFor(() => expect(screen.getByTestId("trace-display")).toBeInTheDocument());
    expect(screen.getByTestId("trace-matched-branch")).toHaveTextContent("0");
    expect(screen.getByTestId("trace-formula")).toHaveTextContent("{base} * 2");
    expect(screen.getByTestId("trace-condition-0")).toHaveTextContent("branches[0]");
    expect(screen.getByTestId("trace-condition-0")).toHaveTextContent("true");
    expect(screen.getByTestId("trace-var-base")).toHaveTextContent("50");
  });

  it("sends trace: true when include-trace is checked", async () => {
    const user = userEvent.setup();
    const evaluateMock = vi.fn().mockResolvedValue({ data: { value: "1", ruleVersion: 1 } });
    const client = makeClient({ evaluate: evaluateMock });

    render(<EvaluatePreviewTab rule={makeRule()} rulesClient={client} />);
    // Checkbox starts checked.
    expect(screen.getByTestId("evaluate-include-trace")).toBeChecked();
    await user.click(screen.getByTestId("evaluate-submit"));

    await waitFor(() => expect(evaluateMock).toHaveBeenCalled());
    expect(evaluateMock).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ trace: true }),
    );
  });

  it("does not send trace when include-trace is unchecked", async () => {
    const user = userEvent.setup();
    const evaluateMock = vi.fn().mockResolvedValue({ data: { value: "1", ruleVersion: 1 } });
    const client = makeClient({ evaluate: evaluateMock });

    render(<EvaluatePreviewTab rule={makeRule()} rulesClient={client} />);
    await user.click(screen.getByTestId("evaluate-include-trace")); // uncheck
    await user.click(screen.getByTestId("evaluate-submit"));

    await waitFor(() => expect(evaluateMock).toHaveBeenCalled());
    const call = evaluateMock.mock.calls[0] as [string, { trace?: boolean }];
    expect(call[1].trace).toBeFalsy();
  });
});

// ── Error paths ───────────────────────────────────────────────────────────────

describe("EvaluatePreviewTab — error paths", () => {
  it("shows ErrorAlert when evaluate returns an API error", async () => {
    const user = userEvent.setup();
    const client = makeClient({
      evaluate: vi.fn().mockResolvedValue({
        error: { code: "NOT_FOUND", message: "No published version", errors: [] },
      }),
    });

    render(<EvaluatePreviewTab rule={makeRule()} rulesClient={client} />);
    await user.click(screen.getByTestId("evaluate-submit"));

    await waitFor(() => expect(screen.getByTestId("error-alert")).toBeInTheDocument());
    expect(screen.getByTestId("error-alert")).toHaveTextContent("No published version");
  });

  it("clears previous result when a new evaluation returns an error", async () => {
    const user = userEvent.setup();
    const evaluateMock = vi
      .fn()
      .mockResolvedValueOnce({ data: { value: "10.00", ruleVersion: 1 } })
      .mockResolvedValueOnce({
        error: { code: "INTERNAL_ERROR", message: "exploded", errors: [] },
      });
    const client = makeClient({ evaluate: evaluateMock });

    render(<EvaluatePreviewTab rule={makeRule()} rulesClient={client} />);
    await user.click(screen.getByTestId("evaluate-submit"));
    await waitFor(() => expect(screen.getByTestId("evaluate-result")).toBeInTheDocument());

    await user.click(screen.getByTestId("evaluate-submit"));
    await waitFor(() => expect(screen.getByTestId("error-alert")).toBeInTheDocument());
    expect(screen.queryByTestId("evaluate-result")).toBeNull();
  });

  it("does not call evaluate while a prior call is in flight", async () => {
    const user = userEvent.setup();
    let resolve: (v: unknown) => void;
    const evaluateMock = vi.fn().mockReturnValue(
      new Promise((res) => {
        resolve = res;
      }),
    );
    const client = makeClient({ evaluate: evaluateMock });

    render(<EvaluatePreviewTab rule={makeRule()} rulesClient={client} />);
    await user.click(screen.getByTestId("evaluate-submit"));
    // Try to click again while in flight.
    await user.click(screen.getByTestId("evaluate-submit"));
    // Resolve
    resolve!({ data: { value: "1", ruleVersion: 1 } });
    await waitFor(() => expect(screen.getByTestId("evaluate-result")).toBeInTheDocument());
    // Should have been called only once.
    expect(evaluateMock).toHaveBeenCalledTimes(1);
  });
});

// ── Edge cases ────────────────────────────────────────────────────────────────

describe("EvaluatePreviewTab — edge cases", () => {
  it("handles a trace with no conditions gracefully", async () => {
    const user = userEvent.setup();
    const client = makeClient({
      evaluate: vi.fn().mockResolvedValue({
        data: {
          value: "5.00",
          ruleVersion: 2,
          trace: { formula: "5", resolvedVars: {} },
        },
      }),
    });

    render(<EvaluatePreviewTab rule={makeRule()} rulesClient={client} />);
    await user.click(screen.getByTestId("evaluate-submit"));

    await waitFor(() => expect(screen.getByTestId("trace-display")).toBeInTheDocument());
    expect(screen.queryByTestId("trace-conditions")).toBeNull();
  });

  it("handles a result with no trace (trace not included)", async () => {
    const user = userEvent.setup();
    const client = makeClient({
      evaluate: vi.fn().mockResolvedValue({
        data: { value: "7.00", ruleVersion: 1 },
      }),
    });

    render(<EvaluatePreviewTab rule={makeRule()} rulesClient={client} />);
    await user.click(screen.getByTestId("evaluate-submit"));

    await waitFor(() => expect(screen.getByTestId("evaluate-result")).toBeInTheDocument());
    expect(screen.queryByTestId("trace-display")).toBeNull();
  });

  it("handles deeply nested variables JSON without crashing", async () => {
    const user = userEvent.setup();
    const client = makeClient({
      evaluate: vi.fn().mockResolvedValue({ data: { value: "0", ruleVersion: 1 } }),
    });

    render(<EvaluatePreviewTab rule={makeRule()} rulesClient={client} />);
    const ta = screen.getByTestId("evaluate-variables-json");
    setInputValue(ta, '{"a":{"b":{"c":1}}}');
    await user.click(screen.getByTestId("evaluate-submit"));
    await waitFor(() => expect(screen.getByTestId("evaluate-result")).toBeInTheDocument());
  });

  it("preserves unpublished warning even after evaluation attempt", async () => {
    const user = userEvent.setup();
    const client = makeClient({
      evaluate: vi.fn().mockResolvedValue({
        error: { code: "NOT_FOUND", message: "no published version", errors: [] },
      }),
    });
    const rule = makeRule({ status: "draft" });

    render(<EvaluatePreviewTab rule={rule} rulesClient={client} />);
    expect(screen.getByTestId("evaluate-unpublished-warning")).toBeInTheDocument();
    await user.click(screen.getByTestId("evaluate-submit"));

    await waitFor(() => expect(screen.getByTestId("error-alert")).toBeInTheDocument());
    expect(screen.getByTestId("evaluate-unpublished-warning")).toBeInTheDocument();
  });
});
