import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";

import { ErrorAlert } from "./ErrorAlert";

describe("ErrorAlert", () => {
  it("renders nothing when error is undefined", () => {
    const { container } = render(<ErrorAlert />);
    expect(container.firstChild).toBeNull();
  });

  it("renders the outer message", () => {
    render(
      <ErrorAlert
        error={{ code: "DUPLICATE_KEY", message: "variable with this key already exists", errors: [] }}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("variable with this key already exists");
    expect(screen.getByTestId("error-alert").getAttribute("data-error-code")).toBe("DUPLICATE_KEY");
  });

  it("lists extraFieldErrors when they don't match any inline path", () => {
    render(
      <ErrorAlert
        error={{ code: "VALIDATION_FAILED", message: "request failed validation", errors: [] }}
        extraFieldErrors={[
          { path: "unknown_field", code: "INVALID_NAME", message: "weird" },
        ]}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("weird");
    expect(screen.getByRole("alert")).toHaveTextContent("unknown_field");
  });

  it("renders (root) for an empty path in the extras list", () => {
    // Edge: server may emit an error with an empty path for global failures.
    render(
      <ErrorAlert
        error={{ code: "VALIDATION_FAILED", message: "bad", errors: [] }}
        extraFieldErrors={[{ path: "", code: "X", message: "root-level" }]}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("(root)");
  });

  it("does not render an extras list when extras is empty", () => {
    render(
      <ErrorAlert
        error={{ code: "INTERNAL_ERROR", message: "boom", errors: [] }}
        extraFieldErrors={[]}
      />,
    );
    expect(screen.queryByRole("list")).toBeNull();
  });
});
