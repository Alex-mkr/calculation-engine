// Tests for the Overline component.

import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Overline } from "./Overline";

describe("Overline", () => {
  it("renders children", () => {
    render(<Overline>Section Title</Overline>);
    expect(screen.getByText("Section Title")).toBeInTheDocument();
  });

  it("applies the pxl-overline class", () => {
    render(<Overline>Test</Overline>);
    expect(screen.getByText("Test")).toHaveClass("pxl-overline");
  });

  it("forwards style prop", () => {
    render(<Overline style={{ color: "red" }}>Styled</Overline>);
    const el = screen.getByText("Styled");
    // jsdom normalises "red" → "rgb(255, 0, 0)" — match the computed value.
    expect(el).toHaveStyle({ color: "rgb(255, 0, 0)" });
  });

  it("renders null children without crashing", () => {
    // Edge: empty children
    render(<Overline>{null}</Overline>);
    // Just verify no throw — component renders an empty span.
  });
});
