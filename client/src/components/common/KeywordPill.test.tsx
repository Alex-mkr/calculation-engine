// Tests for the KeywordPill component.

import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { KeywordPill } from "./KeywordPill";

describe("KeywordPill — positive", () => {
  it("renders children text", () => {
    render(<KeywordPill>IF</KeywordPill>);
    expect(screen.getByText("IF")).toBeInTheDocument();
  });

  it("calls onClick when clicked and handler is provided", () => {
    const handler = vi.fn();
    render(<KeywordPill onClick={handler}>THEN</KeywordPill>);
    fireEvent.click(screen.getByText("THEN"));
    expect(handler).toHaveBeenCalledOnce();
  });

  it("applies active styling when active=true", () => {
    render(<KeywordPill active>ELSE</KeywordPill>);
    const el = screen.getByText("ELSE");
    expect(el).toHaveStyle({ background: "var(--color-background-brand)" });
  });

  it("applies inactive styling when active=false (default)", () => {
    render(<KeywordPill>AND</KeywordPill>);
    const el = screen.getByText("AND");
    expect(el).toHaveStyle({ background: "var(--pxl-surface-subtle)" });
  });
});

describe("KeywordPill — edge cases", () => {
  it("renders with a React node child", () => {
    render(
      <KeywordPill>
        <span data-testid="icon" />
        IF
      </KeywordPill>,
    );
    expect(screen.getByTestId("icon")).toBeInTheDocument();
    expect(screen.getByText("IF")).toBeInTheDocument();
  });
});
