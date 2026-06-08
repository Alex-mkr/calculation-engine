import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";

import { FieldError } from "./FieldError";

describe("FieldError", () => {
  it("renders nothing when error is undefined", () => {
    const { container } = render(<FieldError />);
    expect(container.firstChild).toBeNull();
  });

  it("renders the message when an error is supplied", () => {
    render(<FieldError error={{ path: "key", code: "INVALID_KEY", message: "bad key" }} />);
    expect(screen.getByRole("alert")).toHaveTextContent("bad key");
  });

  it("exposes code and path via data attributes for selectors", () => {
    render(<FieldError error={{ path: "options[1].value", code: "OPTION_VALUE_TYPE", message: "bad" }} />);
    const el = screen.getByTestId("field-error");
    expect(el.getAttribute("data-error-code")).toBe("OPTION_VALUE_TYPE");
    expect(el.getAttribute("data-error-path")).toBe("options[1].value");
  });

  it("uses the provided id so inputs can aria-describedby it", () => {
    render(
      <FieldError
        id="my-field-error"
        error={{ path: "name", code: "INVALID_NAME", message: "no name" }}
      />,
    );
    expect(screen.getByRole("alert").id).toBe("my-field-error");
  });
});
