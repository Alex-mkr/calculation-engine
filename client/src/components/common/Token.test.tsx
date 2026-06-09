// Tests for the Token chip component.

import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { Token } from "./Token";

describe("Token — positive", () => {
  it("renders children text", () => {
    render(<Token>CMP-1001</Token>);
    expect(screen.getByText("CMP-1001")).toBeInTheDocument();
  });

  it("applies ce-mono class", () => {
    render(<Token>CMP-1001</Token>);
    expect(screen.getByText("CMP-1001")).toHaveClass("ce-mono");
  });

  it("calls onClick when clicked", () => {
    const handler = vi.fn();
    render(<Token onClick={handler}>Clickable</Token>);
    fireEvent.click(screen.getByText("Clickable"));
    expect(handler).toHaveBeenCalledOnce();
  });
});

describe("Token — neutral tone (default)", () => {
  it("renders with default neutral tone styles", () => {
    render(<Token>neutral</Token>);
    const el = screen.getByText("neutral");
    expect(el).toHaveStyle({ background: "var(--pxl-surface-subtle)" });
  });
});

describe("Token — all tones", () => {
  const tones = ["neutral", "brand", "violet", "green"] as const;
  it.each(tones)("renders tone %s without crashing", (tone) => {
    render(<Token tone={tone}>{tone}</Token>);
    expect(screen.getByText(tone)).toBeInTheDocument();
  });
});

describe("Token — edge cases", () => {
  it("renders with a title attribute when provided", () => {
    render(<Token title="tooltip text">x</Token>);
    expect(screen.getByTitle("tooltip text")).toBeInTheDocument();
  });

  it("does not show pointer cursor when onClick is not provided", () => {
    render(<Token>no click</Token>);
    expect(screen.getByText("no click")).toHaveStyle({ cursor: "default" });
  });

  it("shows pointer cursor when onClick is provided", () => {
    render(<Token onClick={() => {}}>click</Token>);
    expect(screen.getByText("click")).toHaveStyle({ cursor: "pointer" });
  });
});
