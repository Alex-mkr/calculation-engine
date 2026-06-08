// Tests for OperandEditor — var/lit/lits mode, type coercion, enum dropdown.

import { describe, expect, it, vi } from "vitest";
import { render, screen, within, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { Operand, RuleVariable } from "@/lib/rules-types";
import { OperandEditor } from "./OperandEditor";

// ── Fixtures ──────────────────────────────────────────────────────────────────

function makeVar(key: string, type: RuleVariable["type"] = "string", isEnum = false, options: RuleVariable["options"] = []): RuleVariable {
  return { key, name: `Var ${key}`, type, required: true, isEnum, options };
}

function makeEnumVar(key: string, opts: Array<{ key: string; value: unknown }>): RuleVariable {
  return { key, name: `Enum ${key}`, type: "string", required: true, isEnum: true, options: opts };
}

function renderOp(
  operand: Operand,
  variables: RuleVariable[] = [],
  companionVar?: RuleVariable,
  onChange = vi.fn(),
) {
  render(
    <OperandEditor
      operand={operand}
      variables={variables}
      companionVar={companionVar}
      onChange={onChange}
      testIdPrefix="operand"
    />,
  );
}

// ── Positive ──────────────────────────────────────────────────────────────────

describe("OperandEditor — var mode", () => {
  it("shows variable picker with all vars listed", () => {
    const vars = [makeVar("a"), makeVar("b"), makeVar("c")];
    renderOp({ var: "" }, vars);
    const sel = screen.getByTestId("operand-var-select");
    const opts = within(sel).getAllByRole("option");
    // First option is the placeholder
    expect(opts[1]).toHaveTextContent("a");
    expect(opts[2]).toHaveTextContent("b");
    expect(opts[3]).toHaveTextContent("c");
  });

  it("shows var name and type badge in option text", () => {
    const vars = [makeVar("salary", "float")];
    renderOp({ var: "" }, vars);
    const sel = screen.getByTestId("operand-var-select");
    expect(sel).toHaveTextContent("salary");
    expect(sel).toHaveTextContent("float");
  });

  it("calls onChange with the selected var key", async () => {
    const vars = [makeVar("x"), makeVar("y")];
    const onChange = vi.fn();
    render(
      <OperandEditor
        operand={{ var: "" }}
        variables={vars}
        onChange={onChange}
        testIdPrefix="operand"
      />,
    );
    await userEvent.selectOptions(screen.getByTestId("operand-var-select"), "x");
    expect(onChange).toHaveBeenCalledWith({ var: "x" });
  });
});

describe("OperandEditor — lit mode (string)", () => {
  it("renders text input for string companion", () => {
    const companion = makeVar("name", "string");
    renderOp({ lit: "" }, [], companion);
    expect(screen.getByTestId("operand-lit-input")).toBeInTheDocument();
  });

  it("calls onChange with string value on change", () => {
    const onChange = vi.fn();
    const companion = makeVar("name", "string");
    render(
      <OperandEditor
        operand={{ lit: "" }}
        variables={[]}
        companionVar={companion}
        onChange={onChange}
        testIdPrefix="operand"
      />,
    );
    // Use fireEvent.change since the component is uncontrolled from test's perspective
    fireEvent.change(screen.getByTestId("operand-lit-input"), { target: { value: "hello" } });
    expect(onChange).toHaveBeenCalledWith({ lit: "hello" });
  });
});

describe("OperandEditor — lit mode (float)", () => {
  it("parses numeric input via fireEvent.change", () => {
    const onChange = vi.fn();
    const companion = makeVar("amount", "float");
    render(
      <OperandEditor
        operand={{ lit: "" }}
        variables={[]}
        companionVar={companion}
        onChange={onChange}
        testIdPrefix="operand"
      />,
    );
    fireEvent.change(screen.getByTestId("operand-lit-input"), { target: { value: "42" } });
    expect(onChange).toHaveBeenCalledWith({ lit: 42 });
  });

  it("parses decimal float input", () => {
    const onChange = vi.fn();
    const companion = makeVar("rate", "float");
    render(
      <OperandEditor
        operand={{ lit: "" }}
        variables={[]}
        companionVar={companion}
        onChange={onChange}
        testIdPrefix="operand"
      />,
    );
    fireEvent.change(screen.getByTestId("operand-lit-input"), { target: { value: "1.5" } });
    expect(onChange).toHaveBeenCalledWith({ lit: 1.5 });
  });

  it("shows error hint for non-numeric input — operand.lit is a non-numeric string", () => {
    const companion = makeVar("amount", "float");
    // When operand.lit is "abc" (a string), the component should show the float error.
    // The error appears when: isFloat AND lit is a string AND doesn't parse as a number.
    render(
      <OperandEditor
        operand={{ lit: "abc" }}
        variables={[]}
        companionVar={companion}
        onChange={vi.fn()}
        testIdPrefix="operand"
      />,
    );
    expect(screen.getByTestId("operand-lit-float-error")).toBeInTheDocument();
  });
});

describe("OperandEditor — lit mode (enum)", () => {
  it("renders enum dropdown instead of text input", () => {
    const enumVar = makeEnumVar("tier", [
      { key: "Basic tier", value: "basic" },
      { key: "Premium tier", value: "premium" },
    ]);
    renderOp({ lit: "" }, [], enumVar);
    expect(screen.getByTestId("operand-lit-enum-select")).toBeInTheDocument();
    expect(screen.queryByTestId("operand-lit-input")).toBeNull();
  });

  it("shows option keys as labels in the enum dropdown", () => {
    const enumVar = makeEnumVar("tier", [
      { key: "Basic tier", value: "basic" },
      { key: "Premium tier", value: "premium" },
    ]);
    renderOp({ lit: "" }, [], enumVar);
    const sel = screen.getByTestId("operand-lit-enum-select");
    expect(sel).toHaveTextContent("Basic tier");
    expect(sel).toHaveTextContent("Premium tier");
  });

  it("calls onChange with the enum value string on selection", async () => {
    const onChange = vi.fn();
    const enumVar = makeEnumVar("tier", [
      { key: "Basic tier", value: "basic" },
      { key: "Premium tier", value: "premium" },
    ]);
    render(
      <OperandEditor
        operand={{ lit: "" }}
        variables={[]}
        companionVar={enumVar}
        onChange={onChange}
        testIdPrefix="operand"
      />,
    );
    await userEvent.selectOptions(screen.getByTestId("operand-lit-enum-select"), "basic");
    expect(onChange).toHaveBeenCalledWith({ lit: "basic" });
  });

  it("renders 50 enum options without truncation", () => {
    const options = Array.from({ length: 50 }, (_, i) => ({ key: `Key ${i}`, value: `val${i}` }));
    const enumVar = makeEnumVar("big", options);
    renderOp({ lit: "" }, [], enumVar);
    const sel = screen.getByTestId("operand-lit-enum-select");
    // placeholder + 50 options
    expect(within(sel).getAllByRole("option")).toHaveLength(51);
  });
});

describe("OperandEditor — lits mode", () => {
  it("renders an add item button", () => {
    renderOp({ lits: [] });
    expect(screen.getByTestId("operand-lits-add")).toBeInTheDocument();
  });

  it("adds a row when Add item clicked", async () => {
    const onChange = vi.fn();
    render(
      <OperandEditor
        operand={{ lits: [] }}
        variables={[]}
        onChange={onChange}
        testIdPrefix="operand"
      />,
    );
    await userEvent.click(screen.getByTestId("operand-lits-add"));
    expect(onChange).toHaveBeenCalledWith({ lits: [""] });
  });

  it("removes a row when × clicked", async () => {
    const onChange = vi.fn();
    render(
      <OperandEditor
        operand={{ lits: ["a", "b", "c"] }}
        variables={[]}
        onChange={onChange}
        testIdPrefix="operand"
      />,
    );
    await userEvent.click(screen.getByTestId("operand-lits-remove-1"));
    expect(onChange).toHaveBeenCalledWith({ lits: ["a", "c"] });
  });

  it("edits a row value via fireEvent.change", () => {
    const onChange = vi.fn();
    render(
      <OperandEditor
        operand={{ lits: [""] }}
        variables={[]}
        onChange={onChange}
        testIdPrefix="operand"
      />,
    );
    fireEvent.change(screen.getByTestId("operand-lits-item-0"), { target: { value: "hello" } });
    expect(onChange).toHaveBeenCalledWith({ lits: ["hello"] });
  });

  it("renders 100 items without crashing", () => {
    const lits = Array.from({ length: 100 }, (_, i) => `item${i}`);
    renderOp({ lits });
    expect(screen.getByTestId("operand-lits-item-99")).toBeInTheDocument();
  });

  it("uses enum dropdown for each item when companion is enum", () => {
    const enumVar = makeEnumVar("tier", [{ key: "Basic", value: "basic" }]);
    renderOp({ lits: ["basic"] }, [], enumVar);
    expect(screen.getByTestId("operand-lits-item-0-enum")).toBeInTheDocument();
    expect(screen.queryByTestId("operand-lits-item-0")).toBeNull();
  });

  it("parses numeric list items when companion is float-typed", () => {
    const companion = makeVar("amount", "float");
    const onChange = vi.fn();
    render(
      <OperandEditor
        operand={{ lits: [""] }}
        variables={[]}
        companionVar={companion}
        onChange={onChange}
        testIdPrefix="operand"
      />,
    );
    fireEvent.change(screen.getByTestId("operand-lits-item-0"), { target: { value: "7" } });
    expect(onChange).toHaveBeenCalledWith({ lits: [7] });
  });
});

// ── Negative ─────────────────────────────────────────────────────────────────

describe("OperandEditor — negative", () => {
  it("shows no-vars hint when var mode selected with empty variable list", () => {
    renderOp({ var: "" }, []);
    expect(screen.getByTestId("operand-no-vars-hint")).toBeInTheDocument();
    expect(screen.queryByTestId("operand-var-select")).toBeNull();
  });
});

// ── Kind switching ────────────────────────────────────────────────────────────

describe("OperandEditor — kind switching", () => {
  it("switches to var mode when var button clicked", async () => {
    const onChange = vi.fn();
    render(
      <OperandEditor
        operand={{ lit: "hello" }}
        variables={[makeVar("x")]}
        onChange={onChange}
        testIdPrefix="operand"
      />,
    );
    await userEvent.click(screen.getByTestId("operand-kind-var"));
    expect(onChange).toHaveBeenCalledWith({ var: "" });
  });

  it("switches to lits mode when lits button clicked", async () => {
    const onChange = vi.fn();
    render(
      <OperandEditor
        operand={{ lit: "hello" }}
        variables={[]}
        onChange={onChange}
        testIdPrefix="operand"
      />,
    );
    await userEvent.click(screen.getByTestId("operand-kind-lits"));
    expect(onChange).toHaveBeenCalledWith({ lits: [] });
  });

  it("switches to lit mode when lit button clicked", async () => {
    const onChange = vi.fn();
    render(
      <OperandEditor
        operand={{ var: "x" }}
        variables={[makeVar("x")]}
        onChange={onChange}
        testIdPrefix="operand"
      />,
    );
    await userEvent.click(screen.getByTestId("operand-kind-lit"));
    expect(onChange).toHaveBeenCalledWith({ lit: "" });
  });
});
