import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { Variable } from "@/lib/domain-types";
import { VariableList } from "./VariableList";

// next/link is fine to render directly in jsdom — it falls back to a regular <a>.

const sample: Variable[] = [
  {
    id: "id-1",
    key: "tier",
    name: "Tier",
    type: "string",
    required: true,
    default: null,
    isEnum: true,
    options: [
      { key: "Premium", value: "premium" },
      { key: "Standard", value: "standard" },
    ],
    fields: [],
    createdAt: "2026-01-01T00:00:00.000000Z",
  },
  {
    id: "id-2",
    key: "qty",
    name: "Quantity",
    type: "float",
    required: true,
    default: 0,
    isEnum: false,
    options: [],
    fields: [],
    createdAt: "2026-01-02T00:00:00.000000Z",
  },
];

describe("VariableList", () => {
  it("renders the loading skeleton when loading=true", () => {
    render(
      <VariableList loading variables={[]} onDelete={async () => {}} />,
    );
    expect(screen.getByTestId("variables-loading")).toBeInTheDocument();
  });

  it("renders the error alert when the API returned an error", () => {
    render(
      <VariableList
        variables={[]}
        error={{ code: "INTERNAL_ERROR", message: "server died", errors: [] }}
        onDelete={async () => {}}
      />,
    );
    expect(screen.getByTestId("error-alert")).toHaveTextContent("server died");
  });

  it("renders the empty state when there are no variables", () => {
    render(<VariableList variables={[]} onDelete={async () => {}} />);
    expect(screen.getByTestId("variables-empty")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Create your first variable/i })).toHaveAttribute(
      "href",
      "/variables/new",
    );
  });

  it("renders one row per variable with the right cells", () => {
    render(<VariableList variables={sample} onDelete={async () => {}} />);
    expect(screen.getByTestId("variable-row-tier")).toBeInTheDocument();
    expect(screen.getByTestId("variable-row-qty")).toBeInTheDocument();
    expect(screen.getAllByTestId("type-badge")).toHaveLength(2);
    // Required + Enum cells reflect the data.
    expect(screen.getByTestId("variable-row-tier")).toHaveTextContent("2 options");
    expect(screen.getByTestId("variable-row-qty")).toHaveTextContent("—");
  });

  it("wires the edit link to /variables/[id]", () => {
    render(<VariableList variables={sample} onDelete={async () => {}} />);
    expect(screen.getByTestId("variable-edit-tier")).toHaveAttribute(
      "href",
      "/variables/id-1",
    );
  });

  it("invokes onDelete with the row when the delete button is clicked", async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn().mockResolvedValue(undefined);
    render(<VariableList variables={sample} onDelete={onDelete} />);
    await user.click(screen.getByTestId("variable-delete-tier"));
    expect(onDelete).toHaveBeenCalledWith(sample[0]);
  });

  it("disables the delete button and shows the busy label when deletingId matches", () => {
    render(
      <VariableList variables={sample} deletingId="id-1" onDelete={async () => {}} />,
    );
    const btn = screen.getByTestId("variable-delete-tier") as HTMLButtonElement;
    expect(btn).toBeDisabled();
    expect(btn).toHaveTextContent("Deleting…");
    // The other row's button stays enabled.
    expect(screen.getByTestId("variable-delete-qty")).not.toBeDisabled();
  });
});
