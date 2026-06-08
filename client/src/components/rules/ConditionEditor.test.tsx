// Tests for ConditionEditor, ComparisonEditor inline, and GroupEditor inline.

import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { Condition } from "@/lib/rules-types";
import { ConditionEditor, freshCondition } from "./ConditionEditor";

// ── Helpers ───────────────────────────────────────────────────────────────────

function renderCond(condition: Condition, onChange = vi.fn()) {
  render(<ConditionEditor condition={condition} variables={[]} onChange={onChange} />);
}

// ── ConditionEditor positive ──────────────────────────────────────────────────

describe("ConditionEditor — kind toggle", () => {
  it("renders comparison editor when kind=comparison", () => {
    renderCond(freshCondition());
    expect(screen.getByTestId("comparison-editor")).toBeInTheDocument();
    expect(screen.queryByTestId("group-editor")).toBeNull();
  });

  it("renders group editor when kind=group", () => {
    renderCond({ kind: "group", group: { op: "AND", children: [] } });
    expect(screen.getByTestId("group-editor")).toBeInTheDocument();
    expect(screen.queryByTestId("comparison-editor")).toBeNull();
  });

  it("switching comparison → group calls onChange with fresh group", async () => {
    const onChange = vi.fn();
    renderCond(freshCondition(), onChange);
    await userEvent.click(screen.getByTestId("condition-kind-group"));
    expect(onChange).toHaveBeenCalledWith({
      kind: "group",
      group: { op: "AND", children: [] },
    });
  });

  it("switching group → comparison calls onChange with fresh comparison", async () => {
    const onChange = vi.fn();
    renderCond({ kind: "group", group: { op: "AND", children: [] } }, onChange);
    await userEvent.click(screen.getByTestId("condition-kind-comparison"));
    expect(onChange).toHaveBeenCalledWith({
      kind: "comparison",
      comparison: expect.objectContaining({ op: "==" }),
    });
  });

  it("switching to the same kind is a no-op", async () => {
    const onChange = vi.fn();
    renderCond(freshCondition(), onChange);
    await userEvent.click(screen.getByTestId("condition-kind-comparison"));
    expect(onChange).not.toHaveBeenCalled();
  });
});

// ── GroupEditor positive ──────────────────────────────────────────────────────

describe("GroupEditor", () => {
  it("toggles AND ↔ OR on button click", async () => {
    const onChange = vi.fn();
    render(
      <ConditionEditor
        condition={{ kind: "group", group: { op: "AND", children: [] } }}
        variables={[]}
        onChange={onChange}
      />,
    );
    await userEvent.click(screen.getByTestId("group-op-toggle"));
    expect(onChange).toHaveBeenCalledWith({
      kind: "group",
      group: { op: "OR", children: [] },
    });
  });

  it("adds a child condition when Add condition clicked", async () => {
    const onChange = vi.fn();
    render(
      <ConditionEditor
        condition={{ kind: "group", group: { op: "AND", children: [] } }}
        variables={[]}
        onChange={onChange}
      />,
    );
    await userEvent.click(screen.getByTestId("group-add-child"));
    const called = onChange.mock.calls[0][0] as Condition;
    expect(called.group?.children).toHaveLength(1);
  });

  it("removes a child condition when × clicked", async () => {
    const onChange = vi.fn();
    render(
      <ConditionEditor
        condition={{
          kind: "group",
          group: {
            op: "AND",
            children: [freshCondition(), freshCondition()],
          },
        }}
        variables={[]}
        onChange={onChange}
      />,
    );
    await userEvent.click(screen.getByTestId("group-remove-child-0"));
    const called = onChange.mock.calls[0][0] as Condition;
    expect(called.group?.children).toHaveLength(1);
  });

  it("shows empty-group hint when children.length === 0", () => {
    renderCond({ kind: "group", group: { op: "AND", children: [] } });
    expect(screen.getByTestId("group-empty-hint")).toBeInTheDocument();
  });

  it("shows empty-group hint mentioning OR when op is OR", () => {
    renderCond({ kind: "group", group: { op: "OR", children: [] } });
    expect(screen.getByTestId("group-empty-hint")).toHaveTextContent("OR");
  });

  it("renders recursive nested group without crashing", () => {
    const nested: Condition = {
      kind: "group",
      group: {
        op: "OR",
        children: [
          {
            kind: "group",
            group: { op: "AND", children: [freshCondition()] },
          },
        ],
      },
    };
    renderCond(nested);
    // Both group editors should render
    expect(screen.getAllByTestId("group-editor")).toHaveLength(2);
  });
});

// ── Negative / edge ───────────────────────────────────────────────────────────

describe("ConditionEditor — edge cases", () => {
  it("preserves nothing across kind toggle — fresh defaults only", async () => {
    const onChange = vi.fn();
    render(
      <ConditionEditor
        condition={{
          kind: "comparison",
          comparison: { left: { var: "x" }, op: ">=", right: { lit: 5 } },
        }}
        variables={[]}
        onChange={onChange}
      />,
    );
    await userEvent.click(screen.getByTestId("condition-kind-group"));
    const called = onChange.mock.calls[0][0] as Condition;
    // Should not carry over the comparison data
    expect(called.comparison).toBeUndefined();
    expect(called.group?.op).toBe("AND");
    expect(called.group?.children).toHaveLength(0);
  });
});
