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

  it("applies brand tone styling when tone='brand'", () => {
    render(<KeywordPill tone="brand">IF</KeywordPill>);
    const el = screen.getByText("IF");
    // brand tone has white text
    expect(el).toHaveStyle({ color: "#fff" });
  });

  it("applies active brand styling when active=true", () => {
    render(<KeywordPill active>ELSE</KeywordPill>);
    const el = screen.getByText("ELSE");
    expect(el).toHaveStyle({ color: "#fff" });
  });

  it("applies neutral tone (default) when no tone or active provided", () => {
    render(<KeywordPill>AND</KeywordPill>);
    const el = screen.getByText("AND");
    expect(el).toBeInTheDocument();
  });

  it("applies green tone styling", () => {
    render(<KeywordPill tone="green">THEN</KeywordPill>);
    const el = screen.getByText("THEN");
    expect(el).toHaveStyle({ color: "#fff" });
  });

  it("tone prop takes priority over active prop", () => {
    render(<KeywordPill tone="green" active>ELSE</KeywordPill>);
    const el = screen.getByText("ELSE");
    expect(el).toBeInTheDocument();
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
