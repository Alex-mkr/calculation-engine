// Tests for the Field labelled-wrapper component.

import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Field } from "./Field";

describe("Field — positive", () => {
  it("renders children", () => {
    render(
      <Field>
        <input data-testid="inner" />
      </Field>,
    );
    expect(screen.getByTestId("inner")).toBeInTheDocument();
  });

  it("renders the label when provided", () => {
    render(<Field label="Company ID"><input /></Field>);
    expect(screen.getByText("Company ID")).toBeInTheDocument();
  });

  it("shows required asterisk when required=true", () => {
    render(<Field label="Name" required><input /></Field>);
    expect(screen.getByText("*")).toBeInTheDocument();
  });

  it("does not show asterisk when required=false (default)", () => {
    render(<Field label="Name"><input /></Field>);
    expect(screen.queryByText("*")).toBeNull();
  });

  it("renders caption when provided", () => {
    render(<Field caption="Must be unique"><input /></Field>);
    expect(screen.getByText("Must be unique")).toBeInTheDocument();
  });
});

describe("Field — edge cases", () => {
  it("renders without label or caption without crashing", () => {
    render(
      <Field>
        <span>content</span>
      </Field>,
    );
    expect(screen.getByText("content")).toBeInTheDocument();
  });

  it("forwards style prop to the wrapper", () => {
    const { container } = render(
      <Field style={{ marginTop: 16 }}>
        <input />
      </Field>,
    );
    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper.style.marginTop).toBe("16px");
  });
});
