// Tests for FormulaEditor — referenced-variable detection and hint rendering.

import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { RuleVariable } from "@/lib/rules-types";
import { FormulaEditor, extractVarRefs } from "./FormulaEditor";

// ── Helper ────────────────────────────────────────────────────────────────────

function makeVar(key: string): RuleVariable {
  return {
    key,
    name: `Var ${key}`,
    type: "integer",
    required: true,
    isEnum: false,
    options: [],
  };
}

function renderEditor(
  expr: string,
  variables: RuleVariable[],
  onChange = vi.fn(),
) {
  render(<FormulaEditor expr={expr} variables={variables} onChange={onChange} />);
}

// ── extractVarRefs unit tests ─────────────────────────────────────────────────

describe("extractVarRefs", () => {
  it("extracts a single reference", () => {
    expect(extractVarRefs("{foo}")).toEqual(["foo"]);
  });

  it("extracts multiple references", () => {
    expect(extractVarRefs("{a} + {b} * {c}")).toEqual(["a", "b", "c"]);
  });

  it("handles underscores and digits in names", () => {
    expect(extractVarRefs("{_var} + {Var_42}")).toEqual(["_var", "Var_42"]);
  });

  it("{1var} is NOT matched — digit start", () => {
    expect(extractVarRefs("{1var}")).toEqual([]);
  });

  it("{} is NOT matched — empty", () => {
    expect(extractVarRefs("{}")).toEqual([]);
  });

  it("{a-b} is NOT matched — hyphen", () => {
    expect(extractVarRefs("{a-b}")).toEqual([]);
  });

  it("{_var} IS matched — underscore start", () => {
    expect(extractVarRefs("{_var}")).toEqual(["_var"]);
  });

  it("{Var_42} IS matched — mixed case and digits", () => {
    expect(extractVarRefs("{Var_42}")).toEqual(["Var_42"]);
  });

  it("returns empty array for plain text", () => {
    expect(extractVarRefs("100 + 200")).toEqual([]);
  });

  it("does not deduplicate — caller handles that", () => {
    expect(extractVarRefs("{a} + {a}")).toEqual(["a", "a"]);
  });
});

// ── FormulaEditor component tests ─────────────────────────────────────────────

describe("FormulaEditor", () => {
  it("renders textarea with the provided expr", () => {
    renderEditor("base + 1", [makeVar("base")]);
    expect(screen.getByTestId("formula-expr-input")).toHaveValue("base + 1");
  });

  it("does not show warning when all refs are declared", () => {
    renderEditor("{base_salary} * 2", [makeVar("base_salary")]);
    expect(screen.queryByTestId("formula-undeclared-vars")).toBeNull();
  });

  it("shows warning for one undeclared var", () => {
    renderEditor("{undeclared_var} + 1", []);
    expect(screen.getByTestId("formula-undeclared-vars")).toHaveTextContent("undeclared_var");
  });

  it("shows warning listing all undeclared vars", () => {
    renderEditor("{a} + {b} + {c}", [makeVar("a")]);
    const warning = screen.getByTestId("formula-undeclared-vars");
    expect(warning).toHaveTextContent("{b}");
    expect(warning).toHaveTextContent("{c}");
    expect(warning).not.toHaveTextContent("{a}");
  });

  it("clears warning when re-rendered with vars that now cover all refs", () => {
    const { rerender } = render(
      <FormulaEditor expr="{missing}" variables={[]} onChange={vi.fn()} />,
    );
    expect(screen.getByTestId("formula-undeclared-vars")).toBeInTheDocument();

    rerender(
      <FormulaEditor expr="{missing}" variables={[makeVar("missing")]} onChange={vi.fn()} />,
    );
    expect(screen.queryByTestId("formula-undeclared-vars")).toBeNull();
  });

  it("calls onChange when user types", async () => {
    const onChange = vi.fn();
    render(<FormulaEditor expr="" variables={[]} onChange={onChange} />);
    await userEvent.type(screen.getByTestId("formula-expr-input"), "x");
    expect(onChange).toHaveBeenCalledWith("x");
  });

  it("deduplicates undeclared vars in the warning", () => {
    renderEditor("{x} + {x} + {x}", []);
    const warning = screen.getByTestId("formula-undeclared-vars");
    // Should only appear once.
    const text = warning.textContent ?? "";
    const count = (text.match(/\{x\}/g) ?? []).length;
    expect(count).toBe(1);
  });

  // Edge: non-matching braces are silently ignored
  it("does not warn for empty braces", () => {
    renderEditor("{} + 1", []);
    expect(screen.queryByTestId("formula-undeclared-vars")).toBeNull();
  });

  it("does not warn for hyphenated names in braces", () => {
    renderEditor("{a-b}", []);
    expect(screen.queryByTestId("formula-undeclared-vars")).toBeNull();
  });
});
