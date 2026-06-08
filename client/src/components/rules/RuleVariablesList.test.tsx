// Tests for RuleVariablesList — the per-rule variable table.

import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { RuleVariable } from "@/lib/rules-types";
import { RuleVariablesList } from "./RuleVariablesList";

const SAMPLE: RuleVariable[] = [
  {
    key: "tier",
    name: "Tier",
    type: "string",
    required: true,
    isEnum: true,
    options: [{ key: "Premium", value: "premium" }],
  },
  {
    key: "qty",
    name: "Quantity",
    type: "integer",
    required: false,
    isEnum: false,
    options: [],
  },
];

describe("RuleVariablesList", () => {
  it("renders the empty state when variables array is empty", () => {
    render(<RuleVariablesList variables={[]} onEdit={() => {}} onDelete={() => {}} />);
    expect(screen.getByTestId("rule-variables-empty")).toBeInTheDocument();
  });

  it("renders one row per variable", () => {
    render(<RuleVariablesList variables={SAMPLE} onEdit={() => {}} onDelete={() => {}} />);
    expect(screen.getByTestId("rule-variable-row-tier")).toBeInTheDocument();
    expect(screen.getByTestId("rule-variable-row-qty")).toBeInTheDocument();
  });

  it("shows type badges for each row", () => {
    render(<RuleVariablesList variables={SAMPLE} onEdit={() => {}} onDelete={() => {}} />);
    const badges = screen.getAllByTestId("type-badge");
    expect(badges).toHaveLength(2);
  });

  it("shows enum option count for enum variables", () => {
    render(<RuleVariablesList variables={SAMPLE} onEdit={() => {}} onDelete={() => {}} />);
    expect(screen.getByTestId("rule-variable-row-tier")).toHaveTextContent("1 options");
    expect(screen.getByTestId("rule-variable-row-qty")).toHaveTextContent("—");
  });

  it("calls onEdit with the key when Edit is clicked", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    render(<RuleVariablesList variables={SAMPLE} onEdit={onEdit} onDelete={() => {}} />);
    await user.click(screen.getByTestId("rule-variable-edit-tier"));
    expect(onEdit).toHaveBeenCalledWith("tier");
  });

  it("calls onDelete with the key when Delete is clicked", async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    render(<RuleVariablesList variables={SAMPLE} onEdit={() => {}} onDelete={onDelete} />);
    await user.click(screen.getByTestId("rule-variable-delete-qty"));
    expect(onDelete).toHaveBeenCalledWith("qty");
  });

  it("disables the delete button and shows 'Deleting…' for the deletingKey row", () => {
    render(
      <RuleVariablesList variables={SAMPLE} deletingKey="tier" onEdit={() => {}} onDelete={() => {}} />,
    );
    const btn = screen.getByTestId("rule-variable-delete-tier") as HTMLButtonElement;
    expect(btn).toBeDisabled();
    expect(btn).toHaveTextContent("Deleting…");
    // Other row's button stays enabled.
    expect(screen.getByTestId("rule-variable-delete-qty")).not.toBeDisabled();
  });

  it("shows required 'yes' or 'no' correctly", () => {
    render(<RuleVariablesList variables={SAMPLE} onEdit={() => {}} onDelete={() => {}} />);
    const tierRow = screen.getByTestId("rule-variable-row-tier");
    const qtyRow = screen.getByTestId("rule-variable-row-qty");
    expect(tierRow).toHaveTextContent("yes");
    expect(qtyRow).toHaveTextContent("no");
  });
});
