// Tests for ConditionalEditor — branches list, add/remove/reorder, else body.

import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { Branch, ConditionalBody } from "@/lib/rules-types";
import { freshCondition } from "./ConditionEditor";
import { ConditionalEditor } from "./ConditionalEditor";

// ── Fixtures ──────────────────────────────────────────────────────────────────

function freshBranch(): Branch {
  return {
    condition: freshCondition(),
    body: { kind: "formula", formula: { expr: "" } },
  };
}

function freshConditional(branchCount = 1): ConditionalBody {
  return {
    branches: Array.from({ length: branchCount }, () => freshBranch()),
    else: { kind: "formula", formula: { expr: "0" } },
  };
}

function renderConditional(
  conditional: ConditionalBody,
  depth = 0,
  onChange = vi.fn(),
) {
  render(
    <ConditionalEditor
      conditional={conditional}
      variables={[]}
      depth={depth}
      onChange={onChange}
    />,
  );
}

// ── Positive ──────────────────────────────────────────────────────────────────

describe("ConditionalEditor — rendering", () => {
  it("renders N branches in order", () => {
    renderConditional(freshConditional(3));
    expect(screen.getByTestId("branch-editor-0")).toBeInTheDocument();
    expect(screen.getByTestId("branch-editor-1")).toBeInTheDocument();
    expect(screen.getByTestId("branch-editor-2")).toBeInTheDocument();
  });

  it("renders the else body", () => {
    renderConditional(freshConditional(1));
    expect(screen.getByTestId("conditional-else")).toBeInTheDocument();
  });

  it("renders add-branch button", () => {
    renderConditional(freshConditional(1));
    expect(screen.getByTestId("conditional-add-branch")).toBeInTheDocument();
  });
});

describe("ConditionalEditor — add branch", () => {
  it("appends a fresh branch when Add branch clicked", async () => {
    const onChange = vi.fn();
    renderConditional(freshConditional(1), 0, onChange);
    await userEvent.click(screen.getByTestId("conditional-add-branch"));
    const next = onChange.mock.calls[0][0] as ConditionalBody;
    expect(next.branches).toHaveLength(2);
  });
});

describe("ConditionalEditor — remove branch", () => {
  it("removes the branch at the clicked index", async () => {
    const onChange = vi.fn();
    const cond = freshConditional(3);
    cond.branches[0] = {
      ...freshBranch(),
      body: { kind: "formula", formula: { expr: "A" } },
    };
    cond.branches[1] = {
      ...freshBranch(),
      body: { kind: "formula", formula: { expr: "B" } },
    };
    cond.branches[2] = {
      ...freshBranch(),
      body: { kind: "formula", formula: { expr: "C" } },
    };
    renderConditional(cond, 0, onChange);
    await userEvent.click(screen.getByTestId("branch-remove-1"));
    const next = onChange.mock.calls[0][0] as ConditionalBody;
    expect(next.branches).toHaveLength(2);
    // Remaining branches should be A and C
    expect((next.branches[0].body as { formula?: { expr: string } }).formula?.expr).toBe("A");
    expect((next.branches[1].body as { formula?: { expr: string } }).formula?.expr).toBe("C");
  });

  it("allows removing the last branch (leaves empty branches array)", async () => {
    const onChange = vi.fn();
    renderConditional(freshConditional(1), 0, onChange);
    await userEvent.click(screen.getByTestId("branch-remove-0"));
    const next = onChange.mock.calls[0][0] as ConditionalBody;
    expect(next.branches).toHaveLength(0);
  });
});

describe("ConditionalEditor — reorder branches", () => {
  it("moves a branch up when Move Up clicked", async () => {
    const onChange = vi.fn();
    const cond = freshConditional(3);
    cond.branches[0] = { ...freshBranch(), body: { kind: "formula", formula: { expr: "A" } } };
    cond.branches[1] = { ...freshBranch(), body: { kind: "formula", formula: { expr: "B" } } };
    cond.branches[2] = { ...freshBranch(), body: { kind: "formula", formula: { expr: "C" } } };
    renderConditional(cond, 0, onChange);
    await userEvent.click(screen.getByTestId("branch-move-up-1"));
    const next = onChange.mock.calls[0][0] as ConditionalBody;
    // B moves up: now A becomes [1], B is [0], C stays [2]
    expect((next.branches[0].body as { formula?: { expr: string } }).formula?.expr).toBe("B");
    expect((next.branches[1].body as { formula?: { expr: string } }).formula?.expr).toBe("A");
    expect((next.branches[2].body as { formula?: { expr: string } }).formula?.expr).toBe("C");
  });

  it("moves a branch down when Move Down clicked", async () => {
    const onChange = vi.fn();
    const cond = freshConditional(2);
    cond.branches[0] = { ...freshBranch(), body: { kind: "formula", formula: { expr: "A" } } };
    cond.branches[1] = { ...freshBranch(), body: { kind: "formula", formula: { expr: "B" } } };
    renderConditional(cond, 0, onChange);
    await userEvent.click(screen.getByTestId("branch-move-down-0"));
    const next = onChange.mock.calls[0][0] as ConditionalBody;
    expect((next.branches[0].body as { formula?: { expr: string } }).formula?.expr).toBe("B");
    expect((next.branches[1].body as { formula?: { expr: string } }).formula?.expr).toBe("A");
  });

  it("Move Up at index 0 is disabled", () => {
    renderConditional(freshConditional(2));
    expect(screen.getByTestId("branch-move-up-0")).toBeDisabled();
  });

  it("Move Down at last index is disabled", () => {
    renderConditional(freshConditional(2));
    expect(screen.getByTestId("branch-move-down-1")).toBeDisabled();
  });
});

describe("ConditionalEditor — editing branch condition/body", () => {
  it("fires onChange with updated condition embedded in correct branch", async () => {
    const onChange = vi.fn();
    renderConditional(freshConditional(2), 0, onChange);
    // Toggle condition kind for branch 0 → fires onChange
    await userEvent.click(screen.getAllByTestId("condition-kind-group")[0]);
    const next = onChange.mock.calls[0][0] as ConditionalBody;
    expect(next.branches[0].condition.kind).toBe("group");
    // Branch 1 should be untouched
    expect(next.branches[1].condition.kind).toBe("comparison");
  });
});

describe("ConditionalEditor — else body", () => {
  it("fires onChange with updated else when else body changes", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const onChange = vi.fn();
    // Use an empty formula for else so confirm isn't needed, or mock confirm
    const cond: ConditionalBody = {
      branches: [freshBranch()],
      else: { kind: "formula", formula: { expr: "" } },
    };
    render(
      <ConditionalEditor
        conditional={cond}
        variables={[]}
        depth={0}
        onChange={onChange}
      />,
    );
    // Switch else from formula to formula_ref using within scoping
    // Empty formula: isNonTrivial is false, no confirm needed
    const elseSection = screen.getByTestId("conditional-else");
    const refButton = within(elseSection).getByTestId("rule-node-kind-formula_ref");
    await userEvent.click(refButton);
    const next = onChange.mock.calls[0][0] as ConditionalBody;
    expect(next.else.kind).toBe("formula_ref");
  });
});

// ── Edge ──────────────────────────────────────────────────────────────────────

describe("ConditionalEditor — edge cases", () => {
  it("renders 20 branches without crashing", () => {
    renderConditional(freshConditional(20));
    for (let i = 0; i < 20; i++) {
      expect(screen.getByTestId(`branch-editor-${i}`)).toBeInTheDocument();
    }
  });

  it("branch body that is itself a conditional renders recursively", () => {
    const cond: ConditionalBody = {
      branches: [
        {
          condition: freshCondition(),
          body: {
            kind: "conditional",
            conditional: {
              branches: [{ condition: freshCondition(), body: { kind: "formula", formula: { expr: "inner" } } }],
              else: { kind: "formula", formula: { expr: "inner_else" } },
            },
          },
        },
      ],
      else: { kind: "formula", formula: { expr: "0" } },
    };
    renderConditional(cond, 0);
    // Should render at least 2 conditional-editor sections (outer + inner)
    expect(screen.getAllByTestId("conditional-editor").length).toBeGreaterThanOrEqual(2);
  });
});
