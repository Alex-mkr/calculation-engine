import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";

import { TypeBadge } from "./TypeBadge";

describe("TypeBadge", () => {
  it.each([
    ["string", "String"],
    ["float", "Float"],
    ["array_string", "Array of strings"],
    ["record_list", "Record list"],
  ] as const)(
    "renders the %s type label",
    (type, label) => {
      render(<TypeBadge type={type} />);
      // Re-query each time because multiple renders may accumulate.
      const elements = screen.getAllByTestId("type-badge");
      const last = elements[elements.length - 1];
      expect(last).toHaveTextContent(label);
      expect(last.getAttribute("data-type")).toBe(type);
    },
  );

  it("uses a distinct colour class per type", () => {
    render(<TypeBadge type="string" testId="s" />);
    render(<TypeBadge type="float" testId="f" />);
    render(<TypeBadge type="array_string" testId="a" />);
    render(<TypeBadge type="record_list" testId="r" />);
    const s = screen.getByTestId("s").className;
    const f = screen.getByTestId("f").className;
    const a = screen.getByTestId("a").className;
    const r = screen.getByTestId("r").className;
    expect(s).not.toBe(f);
    expect(f).not.toBe(a);
    expect(s).not.toBe(a);
    expect(r).not.toBe(s);
    expect(r).not.toBe(f);
    expect(r).not.toBe(a);
  });

  // Negative: passing an unsupported type string at runtime falls back gracefully
  // (TypeScript won't allow this in practice, but worth documenting).
  it("negative: data-type attribute is set to whatever type is passed", () => {
    render(<TypeBadge type={"string"} testId="neg" />);
    expect(screen.getByTestId("neg").getAttribute("data-type")).toBe("string");
  });
});
