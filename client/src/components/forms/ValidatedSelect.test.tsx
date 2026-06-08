import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { ValidatedSelect } from "./ValidatedSelect";

const TYPE_OPTIONS = [
  { value: "string" as const, label: "String" },
  { value: "float" as const, label: "Float" },
  { value: "array_string" as const, label: "Array of strings" },
  { value: "record_list" as const, label: "Record list" },
];

describe("ValidatedSelect", () => {
  it("renders all options", () => {
    render(
      <ValidatedSelect label="Type" value="string" onChange={() => {}} options={TYPE_OPTIONS} />,
    );
    const sel = screen.getByLabelText("Type") as HTMLSelectElement;
    expect(sel.options).toHaveLength(4);
    expect([...sel.options].map((o) => o.value)).toEqual([
      "string",
      "float",
      "array_string",
      "record_list",
    ]);
  });

  it("emits the typed value on change", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ValidatedSelect label="Type" value="string" onChange={onChange} options={TYPE_OPTIONS} />,
    );
    await user.selectOptions(screen.getByLabelText("Type"), "float");
    expect(onChange).toHaveBeenCalledWith("float");
  });

  it("renders the error inline + aria-invalid", () => {
    render(
      <ValidatedSelect
        label="Type"
        value="string"
        onChange={() => {}}
        options={TYPE_OPTIONS}
        error={{ path: "type", code: "INVALID_TYPE", message: "bad" }}
      />,
    );
    expect(screen.getByLabelText("Type").getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByTestId("field-error")).toHaveTextContent("bad");
  });

  it("disables the select when asked (immutable-type case)", () => {
    render(
      <ValidatedSelect
        label="Type"
        value="string"
        onChange={() => {}}
        options={TYPE_OPTIONS}
        disabled
      />,
    );
    expect(screen.getByLabelText("Type")).toBeDisabled();
  });
});
