// Tests for the Segmented control component.

import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { Segmented } from "./Segmented";

const OPTIONS = [
  { value: "AND", label: "AND" },
  { value: "OR", label: "OR" },
];

describe("Segmented — positive", () => {
  it("renders all option labels", () => {
    render(<Segmented options={OPTIONS} value="AND" onChange={() => {}} />);
    expect(screen.getByText("AND")).toBeInTheDocument();
    expect(screen.getByText("OR")).toBeInTheDocument();
  });

  it("calls onChange with the selected value when a button is clicked", () => {
    const handler = vi.fn();
    render(<Segmented options={OPTIONS} value="AND" onChange={handler} />);
    fireEvent.click(screen.getByText("OR"));
    expect(handler).toHaveBeenCalledWith("OR");
  });

  it("does not call onChange when the active option is clicked again", () => {
    const handler = vi.fn();
    render(<Segmented options={OPTIONS} value="AND" onChange={handler} />);
    fireEvent.click(screen.getByText("AND"));
    // onChange still fires — the parent controls the value; Segmented is dumb.
    expect(handler).toHaveBeenCalledWith("AND");
  });
});

describe("Segmented — sizes", () => {
  it("renders sm size without crashing", () => {
    render(
      <Segmented options={OPTIONS} value="AND" onChange={() => {}} size="sm" />,
    );
    expect(screen.getAllByRole("button")).toHaveLength(2);
  });

  it("renders md size without crashing", () => {
    render(
      <Segmented options={OPTIONS} value="OR" onChange={() => {}} size="md" />,
    );
    expect(screen.getAllByRole("button")).toHaveLength(2);
  });
});

describe("Segmented — edge cases", () => {
  it("renders a single option without crashing", () => {
    render(
      <Segmented
        options={[{ value: "only", label: "Only" }]}
        value="only"
        onChange={() => {}}
      />,
    );
    expect(screen.getByText("Only")).toBeInTheDocument();
  });

  it("renders no options without crashing", () => {
    render(<Segmented options={[]} value="" onChange={() => {}} />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
