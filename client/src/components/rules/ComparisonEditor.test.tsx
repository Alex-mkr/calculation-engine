// Tests for ComparisonEditor — op filtering, operand wiring, type hints.

import { describe, expect, it, vi } from "vitest";
import { render, screen, within, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { Comparison, RuleVariable } from "@/lib/rules-types";
import { ComparisonEditor } from "./ComparisonEditor";

// ── Fixtures ──────────────────────────────────────────────────────────────────

function makeVar(key: string, type: RuleVariable["type"]): RuleVariable {
  return { key, name: `Var ${key}`, type, required: true, isEnum: false, options: [] };
}

function freshComparison(): Comparison {
  return { left: { lit: "" }, op: "==", right: { lit: "" } };
}

function renderComp(
  comparison: Comparison,
  variables: RuleVariable[] = [],
  onChange = vi.fn(),
) {
  render(
    <ComparisonEditor comparison={comparison} variables={variables} onChange={onChange} />,
  );
}

// ── Operator filtering (spec §11) ─────────────────────────────────────────────

describe("ComparisonEditor — operator filtering", () => {
  it("integer-typed left var → shows == != < <= > >= only", () => {
    const vars = [makeVar("count", "integer")];
    renderComp(
      { left: { var: "count" }, op: "==", right: { lit: 0 } },
      vars,
    );
    const sel = screen.getByTestId("comparison-op-select");
    const opts = within(sel).getAllByRole("option").map((o) => o.textContent ?? "");
    expect(opts).toContain("==");
    expect(opts).toContain("!=");
    expect(opts).toContain("<");
    expect(opts).toContain("<=");
    expect(opts).toContain(">");
    expect(opts).toContain(">=");
    // IN and IS must NOT be in the normal options list
    const normalOpts = opts.filter((o) => !o.includes("(invalid"));
    expect(normalOpts).not.toContain("IN");
    expect(normalOpts).not.toContain("IS");
  });

  it("string-typed left var → shows == != only", () => {
    const vars = [makeVar("status", "string")];
    renderComp(
      { left: { var: "status" }, op: "==", right: { lit: "" } },
      vars,
    );
    const sel = screen.getByTestId("comparison-op-select");
    const opts = within(sel).getAllByRole("option").map((o) => o.textContent ?? "");
    const normalOpts = opts.filter((o) => !o.includes("(invalid"));
    expect(normalOpts).toContain("==");
    expect(normalOpts).toContain("!=");
    expect(normalOpts).not.toContain("<");
    expect(normalOpts).not.toContain("IN");
  });

  it("array_string-typed left var → shows IN IS only", () => {
    const vars = [makeVar("tags", "array_string")];
    renderComp(
      { left: { var: "tags" }, op: "IN", right: { lits: [] } },
      vars,
    );
    const sel = screen.getByTestId("comparison-op-select");
    const opts = within(sel).getAllByRole("option").map((o) => o.textContent ?? "");
    const normalOpts = opts.filter((o) => !o.includes("(invalid"));
    expect(normalOpts).toContain("IN");
    expect(normalOpts).toContain("IS");
    expect(normalOpts).not.toContain("==");
    expect(normalOpts).not.toContain("<");
  });

  it("unbound left → shows all 8 operators with a hint", () => {
    renderComp(freshComparison(), []);
    const sel = screen.getByTestId("comparison-op-select");
    const opts = within(sel).getAllByRole("option").map((o) => o.textContent ?? "");
    expect(opts).toContain("==");
    expect(opts).toContain("IN");
    expect(opts).toContain("IS");
    expect(opts).toContain(">=");
    expect(screen.getByTestId("comparison-op-hint")).toBeInTheDocument();
  });

  it("does NOT show op hint when left var has a known type", () => {
    const vars = [makeVar("x", "integer")];
    renderComp({ left: { var: "x" }, op: "==", right: { lit: 0 } }, vars);
    expect(screen.queryByTestId("comparison-op-hint")).toBeNull();
  });
});

// ── Positive ──────────────────────────────────────────────────────────────────

describe("ComparisonEditor — positive", () => {
  it("renders left operand, op select, right operand", () => {
    renderComp(freshComparison(), []);
    expect(screen.getByTestId("left-operand")).toBeInTheDocument();
    expect(screen.getByTestId("comparison-op-select")).toBeInTheDocument();
    expect(screen.getByTestId("right-operand")).toBeInTheDocument();
  });

  it("fires onChange with new op when op select changes", async () => {
    const onChange = vi.fn();
    render(
      <ComparisonEditor
        comparison={freshComparison()}
        variables={[]}
        onChange={onChange}
      />,
    );
    await userEvent.selectOptions(screen.getByTestId("comparison-op-select"), "!=");
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ op: "!=" }),
    );
  });

  it("fires onChange with new left operand when left changes", async () => {
    const onChange = vi.fn();
    const vars = [makeVar("x", "string")];
    render(
      <ComparisonEditor
        comparison={freshComparison()}
        variables={vars}
        onChange={onChange}
      />,
    );
    // Switch left operand to var mode using prefixed testid
    await userEvent.click(screen.getByTestId("left-operand-kind-var"));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ left: { var: "" } }),
    );
  });

  it("fires onChange with new right operand when right changes", () => {
    const onChange = vi.fn();
    render(
      <ComparisonEditor
        comparison={freshComparison()}
        variables={[]}
        onChange={onChange}
      />,
    );
    // Use fireEvent.change on the right operand's lit input
    fireEvent.change(screen.getByTestId("right-operand-lit-input"), { target: { value: "x" } });
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ right: { lit: "x" } }),
    );
  });
});

// ── Negative ─────────────────────────────────────────────────────────────────

describe("ComparisonEditor — negative", () => {
  it("shows no-operands hint when both operands are unset", () => {
    renderComp(freshComparison(), []);
    // Both lit inputs are empty strings — this IS considered unset in the spec sense.
    // Our impl checks if both left and right have no meaningful value.
    // Hint shown when both sides have only empty lit "".
    // The hint is informational about needing to select operands.
    // Note: empty lit "" is still a value so we check the data-testid directly.
    const hint = screen.queryByTestId("comparison-no-operands-hint");
    // hint appears only when BOTH sides are truly empty (no var, no lit, no lits set)
    expect(hint).toBeInTheDocument();
  });

  it("hides no-operands hint when left var is set", () => {
    const vars = [makeVar("x", "integer")];
    renderComp({ left: { var: "x" }, op: "==", right: { lit: "" } }, vars);
    expect(screen.queryByTestId("comparison-no-operands-hint")).toBeNull();
  });
});

// ── Two-lit comparison ────────────────────────────────────────────────────────

describe("ComparisonEditor — two literal operands", () => {
  it("is permitted; operator list shows all ops with hint", () => {
    renderComp({ left: { lit: "a" }, op: "==", right: { lit: "b" } }, []);
    expect(screen.getByTestId("comparison-op-hint")).toBeInTheDocument();
  });
});
