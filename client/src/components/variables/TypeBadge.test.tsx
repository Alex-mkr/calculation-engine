import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";

import { TypeBadge } from "./TypeBadge";

describe("TypeBadge", () => {
  it.each(["string", "integer", "array_string"] as const)(
    "renders the %s type label",
    (type) => {
      render(<TypeBadge type={type} />);
      const el = screen.getByTestId("type-badge");
      expect(el).toHaveTextContent(type);
      expect(el.getAttribute("data-type")).toBe(type);
    },
  );

  it("uses a distinct colour class per type", () => {
    render(<TypeBadge type="string" testId="s" />);
    render(<TypeBadge type="integer" testId="i" />);
    render(<TypeBadge type="array_string" testId="a" />);
    const s = screen.getByTestId("s").className;
    const i = screen.getByTestId("i").className;
    const a = screen.getByTestId("a").className;
    expect(s).not.toBe(i);
    expect(i).not.toBe(a);
    expect(s).not.toBe(a);
  });
});
