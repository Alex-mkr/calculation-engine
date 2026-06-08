// Tests for RuleNodeEditor — recursive rule tree node editor.

import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { RuleNode, RuleVariable } from "@/lib/rules-types";
import { RuleNodeEditor, MAX_DEPTH } from "./RuleNodeEditor";

// ── Fixtures ──────────────────────────────────────────────────────────────────

function makeVar(key: string): RuleVariable {
  return { key, name: key, type: "string", required: true, isEnum: false, options: [] };
}

function formulaNode(expr = ""): RuleNode {
  return { kind: "formula", formula: { expr } };
}

function refNode(id = ""): RuleNode {
  return { kind: "formula_ref", formulaRef: id };
}

function conditionalNode(): RuleNode {
  return {
    kind: "conditional",
    conditional: {
      branches: [
        {
          condition: { kind: "comparison", comparison: { left: { lit: "" }, op: "==", right: { lit: "" } } },
          body: formulaNode(),
        },
      ],
      else: formulaNode("0"),
    },
  };
}

function renderNode(
  node: RuleNode | null,
  vars: RuleVariable[] = [],
  onChange = vi.fn(),
  depth = 0,
) {
  render(
    <RuleNodeEditor node={node} variables={vars} onChange={onChange} depth={depth} />,
  );
}

// ── Null node ─────────────────────────────────────────────────────────────────

describe("RuleNodeEditor — null node", () => {
  it("renders empty-tree affordance", () => {
    renderNode(null);
    expect(screen.getByTestId("rule-node-empty")).toBeInTheDocument();
  });

  it("Start → formula button initializes a formula node", async () => {
    const onChange = vi.fn();
    renderNode(null, [], onChange);
    await userEvent.click(screen.getByTestId("rule-node-start-formula"));
    expect(onChange).toHaveBeenCalledWith({ kind: "formula", formula: { expr: "" } });
  });

  it("Start → conditional button initializes a conditional node with one branch", async () => {
    const onChange = vi.fn();
    renderNode(null, [], onChange);
    await userEvent.click(screen.getByTestId("rule-node-start-conditional"));
    const called = onChange.mock.calls[0][0] as RuleNode;
    expect(called.kind).toBe("conditional");
    expect(called.conditional?.branches).toHaveLength(1);
    expect(called.conditional?.else).toBeDefined();
  });

  it("Start → formula_ref initializes a formula_ref node", async () => {
    const onChange = vi.fn();
    renderNode(null, [], onChange);
    await userEvent.click(screen.getByTestId("rule-node-start-formula_ref"));
    expect(onChange).toHaveBeenCalledWith({ kind: "formula_ref", formulaRef: "" });
  });
});

// ── formula leaf ──────────────────────────────────────────────────────────────

describe("RuleNodeEditor — formula leaf", () => {
  it("renders formula editor when kind=formula", () => {
    renderNode(formulaNode());
    expect(screen.getByTestId("formula-editor")).toBeInTheDocument();
  });

  it("formula_ref leaf renders ref editor", () => {
    renderNode(refNode());
    expect(screen.getByTestId("formula-ref-editor")).toBeInTheDocument();
  });

  it("conditional renders conditional editor", () => {
    renderNode(conditionalNode());
    expect(screen.getByTestId("conditional-editor")).toBeInTheDocument();
  });
});

// ── Kind switching ────────────────────────────────────────────────────────────

describe("RuleNodeEditor — kind switching", () => {
  it("switching empty formula → conditional fires onChange with conditional default", async () => {
    const onChange = vi.fn();
    renderNode(formulaNode(""), [], onChange);
    // Empty formula is non-trivial only if expr non-empty; confirm() shouldn't be needed
    await userEvent.click(screen.getByTestId("rule-node-kind-conditional"));
    const called = onChange.mock.calls[0][0] as RuleNode;
    expect(called.kind).toBe("conditional");
  });

  it("switching non-empty formula → conditional triggers confirm; confirm=true switches", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const onChange = vi.fn();
    renderNode(formulaNode("base * rate"), [], onChange);
    await userEvent.click(screen.getByTestId("rule-node-kind-conditional"));
    expect(window.confirm).toHaveBeenCalled();
    const called = onChange.mock.calls[0][0] as RuleNode;
    expect(called.kind).toBe("conditional");
    // The formula expr is wiped
    expect(called.formula).toBeUndefined();
  });

  it("switching non-empty formula → conditional triggers confirm; cancel=false stays", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(false);
    const onChange = vi.fn();
    renderNode(formulaNode("base * rate"), [], onChange);
    await userEvent.click(screen.getByTestId("rule-node-kind-conditional"));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("switching conditional → formula triggers confirm; confirm wipes conditional", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const onChange = vi.fn();
    renderNode(conditionalNode(), [], onChange);
    // scope to the root editor to avoid matching nested node kind buttons
    const rootEditor = screen.getByTestId("rule-node-editor-0");
    const formulaBtn = within(rootEditor).getAllByTestId("rule-node-kind-formula")[0];
    await userEvent.click(formulaBtn);
    const called = onChange.mock.calls[0][0] as RuleNode;
    expect(called.kind).toBe("formula");
    expect(called.conditional).toBeUndefined();
  });

  it("onChange fires with new node shape on every meaningful edit (formula expr)", async () => {
    const onChange = vi.fn();
    renderNode(formulaNode(), [makeVar("x")], onChange);
    await userEvent.type(screen.getByTestId("formula-expr-input"), "x");
    expect(onChange).toHaveBeenCalledWith({ kind: "formula", formula: { expr: "x" } });
  });
});

// ── Depth guard ───────────────────────────────────────────────────────────────

describe("RuleNodeEditor — max depth guard", () => {
  it("shows max-depth warning at depth >= MAX_DEPTH", () => {
    renderNode(conditionalNode(), [], vi.fn(), MAX_DEPTH);
    expect(screen.getByTestId("rule-node-max-depth")).toBeInTheDocument();
  });

  it("does not show max-depth warning at depth < MAX_DEPTH (formula leaf)", () => {
    // A formula leaf at depth MAX_DEPTH-1 has no nested editors, so no warning.
    renderNode(formulaNode(), [], vi.fn(), MAX_DEPTH - 1);
    expect(screen.queryByTestId("rule-node-max-depth")).toBeNull();
  });

  it("renders without crashing at depth 0", () => {
    renderNode(formulaNode(), [], vi.fn(), 0);
    expect(screen.getByTestId("formula-editor")).toBeInTheDocument();
  });

  it("renders without crashing at depth 5", () => {
    renderNode(formulaNode(), [], vi.fn(), 5);
    expect(screen.getByTestId("formula-editor")).toBeInTheDocument();
  });

  it("renders without crashing at depth 10", () => {
    renderNode(formulaNode(), [], vi.fn(), 10);
    expect(screen.getByTestId("formula-editor")).toBeInTheDocument();
  });
});
