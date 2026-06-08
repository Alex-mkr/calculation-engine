import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { ValidatedInput } from "./ValidatedInput";

describe("ValidatedInput", () => {
  it("renders label + input + no error by default", () => {
    render(<ValidatedInput label="Name" value="" onChange={() => {}} />);
    expect(screen.getByLabelText("Name")).toBeInTheDocument();
    expect(screen.queryByTestId("field-error")).toBeNull();
  });

  it("emits string changes via onChange", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ValidatedInput label="Name" value="" onChange={onChange} />);
    await user.type(screen.getByLabelText("Name"), "abc");
    expect(onChange).toHaveBeenCalledTimes(3);
    expect(onChange).toHaveBeenLastCalledWith("c");
  });

  it("renders the error inline and sets aria-invalid", () => {
    render(
      <ValidatedInput
        label="Key"
        value=""
        onChange={() => {}}
        error={{ path: "key", code: "INVALID_KEY", message: "key is required" }}
      />,
    );
    const input = screen.getByLabelText("Key");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByTestId("field-error")).toHaveTextContent("key is required");
  });

  it("disables the input when asked (immutable-key case)", () => {
    render(
      <ValidatedInput label="Key" value="var_a" onChange={() => {}} disabled />,
    );
    expect(screen.getByLabelText("Key")).toBeDisabled();
  });

  it("renders a required asterisk when required is true", () => {
    render(<ValidatedInput label="Key" value="" onChange={() => {}} required />);
    expect(screen.getByText("*")).toBeInTheDocument();
  });

  it("propagates the testId attribute", () => {
    render(
      <ValidatedInput
        label="Name"
        value=""
        onChange={() => {}}
        testId="variable-name-input"
      />,
    );
    expect(screen.getByTestId("variable-name-input")).toBeInTheDocument();
  });

  it("links the hint and error via aria-describedby", () => {
    render(
      <ValidatedInput
        label="Key"
        value=""
        onChange={() => {}}
        hint="snake_case"
        error={{ path: "key", code: "INVALID_KEY", message: "bad" }}
      />,
    );
    const input = screen.getByLabelText("Key");
    const describedBy = input.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    // Two IDs joined by a space — both refer to elements in the DOM.
    const ids = describedBy!.split(" ");
    expect(ids).toHaveLength(2);
    ids.forEach((id) => {
      expect(document.getElementById(id)).not.toBeNull();
    });
  });
});
