import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { Variable } from "@/lib/domain-types";
import { VariableForm } from "./VariableForm";

const baseString: Variable = {
  id: "id-1",
  key: "tier",
  name: "Tier",
  type: "string",
  required: true,
  default: null,
  isEnum: false,
  options: [],
  fields: [],
  createdAt: "2026-01-01T00:00:00.000000Z",
};

const enumString: Variable = {
  ...baseString,
  isEnum: true,
  options: [
    { key: "Premium", value: "premium" },
    { key: "Standard", value: "standard" },
  ],
};

describe("VariableForm — create mode", () => {
  it("submits the typed payload to onSubmit", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(null);
    render(<VariableForm onSubmit={onSubmit} />);
    await user.type(screen.getByTestId("variable-key-input"), "var_a");
    await user.type(screen.getByTestId("variable-name-input"), "Variable A");
    await user.click(screen.getByTestId("variable-submit"));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({
      key: "var_a",
      name: "Variable A",
      type: "string",
      required: true,
      isEnum: false,
      options: [],
    });
  });

  it.each(["string", "float", "array_string"] as const)(
    "submits the right type when the picker is set to %s",
    async (type) => {
      const user = userEvent.setup();
      const onSubmit = vi.fn().mockResolvedValue(null);
      render(<VariableForm onSubmit={onSubmit} />);
      await user.type(screen.getByTestId("variable-key-input"), "v");
      await user.type(screen.getByTestId("variable-name-input"), "N");
      await user.selectOptions(screen.getByTestId("variable-type-select"), type);
      await user.click(screen.getByTestId("variable-submit"));
      expect(onSubmit.mock.calls[0][0]).toMatchObject({ type });
    },
  );

  it("disables the submit button until key + name are non-empty", () => {
    render(<VariableForm onSubmit={async () => null} />);
    expect(screen.getByTestId("variable-submit")).toBeDisabled();
  });

  it("disables the submit button when isEnum is on but options are empty", async () => {
    const user = userEvent.setup();
    render(<VariableForm onSubmit={async () => null} />);
    await user.type(screen.getByTestId("variable-key-input"), "v");
    await user.type(screen.getByTestId("variable-name-input"), "N");
    await user.click(screen.getByTestId("variable-isenum-checkbox"));
    expect(screen.getByTestId("variable-submit")).toBeDisabled();
    expect(screen.getByTestId("enum-empty-hint")).toBeInTheDocument();
  });

  it("trims whitespace around key + name on submit", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(null);
    render(<VariableForm onSubmit={onSubmit} />);
    await user.type(screen.getByTestId("variable-key-input"), "  var_a  ");
    await user.type(screen.getByTestId("variable-name-input"), "  My var  ");
    await user.click(screen.getByTestId("variable-submit"));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ key: "var_a", name: "My var" });
  });

  it("clears the options list when type changes (UX guard against type mismatches)", async () => {
    const user = userEvent.setup();
    render(<VariableForm onSubmit={async () => null} />);
    await user.type(screen.getByTestId("variable-key-input"), "v");
    await user.type(screen.getByTestId("variable-name-input"), "N");
    await user.click(screen.getByTestId("variable-isenum-checkbox"));
    await user.click(screen.getByTestId("options-add"));
    expect(screen.getByTestId("options-list")).toBeInTheDocument();
    await user.selectOptions(screen.getByTestId("variable-type-select"), "float");
    // After changing type the options list resets and the empty-state shows.
    expect(screen.queryByTestId("options-list")).toBeNull();
  });

  it("selecting record_list type hides isEnum checkbox and shows RecordFieldsEditor", async () => {
    const user = userEvent.setup();
    render(<VariableForm onSubmit={async () => null} />);
    await user.type(screen.getByTestId("variable-key-input"), "v");
    await user.type(screen.getByTestId("variable-name-input"), "N");
    await user.selectOptions(screen.getByTestId("variable-type-select"), "record_list");
    // isEnum checkbox not rendered for record_list.
    expect(screen.queryByTestId("variable-isenum-checkbox")).toBeNull();
    // RecordFieldsEditor is rendered.
    expect(screen.getByTestId("record-fields-editor")).toBeInTheDocument();
    // Submit is disabled until at least one field is added.
    expect(screen.getByTestId("variable-submit")).toBeDisabled();
    expect(screen.getByTestId("record-fields-empty-hint")).toBeInTheDocument();
  });

  it("record_list: can add a field and submit", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(null);
    render(<VariableForm onSubmit={onSubmit} />);
    await user.type(screen.getByTestId("variable-key-input"), "vehicles");
    await user.type(screen.getByTestId("variable-name-input"), "Vehicles");
    await user.selectOptions(screen.getByTestId("variable-type-select"), "record_list");
    await user.click(screen.getByTestId("record-field-add"));
    await user.type(screen.getByTestId("record-field-key-0"), "value");
    await user.selectOptions(screen.getByTestId("record-field-type-0"), "float");
    await user.click(screen.getByTestId("variable-submit"));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "record_list",
        isEnum: false,
        options: [],
        fields: [{ key: "value", type: "float" }],
      }),
    );
  });

  it("clears the options list when isEnum is toggled off", async () => {
    const user = userEvent.setup();
    render(<VariableForm onSubmit={async () => null} />);
    await user.type(screen.getByTestId("variable-key-input"), "v");
    await user.type(screen.getByTestId("variable-name-input"), "N");
    await user.click(screen.getByTestId("variable-isenum-checkbox"));
    await user.click(screen.getByTestId("options-add"));
    expect(screen.getByTestId("option-row-0")).toBeInTheDocument();
    await user.click(screen.getByTestId("variable-isenum-checkbox"));
    expect(screen.queryByTestId("option-row-0")).toBeNull();
  });
});

describe("VariableForm — edit mode", () => {
  it("locks the key + type fields", () => {
    render(<VariableForm initial={baseString} onSubmit={async () => null} />);
    expect(screen.getByTestId("variable-key-input")).toBeDisabled();
    expect(screen.getByTestId("variable-type-select")).toBeDisabled();
  });

  it("prefills every field from the initial variable", () => {
    render(<VariableForm initial={enumString} onSubmit={async () => null} />);
    expect((screen.getByTestId("variable-key-input") as HTMLInputElement).value).toBe("tier");
    expect((screen.getByTestId("variable-name-input") as HTMLInputElement).value).toBe("Tier");
    expect(screen.getByTestId("option-row-0")).toBeInTheDocument();
    expect((screen.getByTestId("option-key-0") as HTMLInputElement).value).toBe("Premium");
  });

  it("submits an update without the immutable key/type changing", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(null);
    render(<VariableForm initial={baseString} onSubmit={onSubmit} />);
    await user.clear(screen.getByTestId("variable-name-input"));
    await user.type(screen.getByTestId("variable-name-input"), "New tier");
    await user.click(screen.getByTestId("variable-submit"));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      key: "tier",
      name: "New tier",
      type: "string",
    });
  });
});

describe("VariableForm — error mapping", () => {
  it("renders INVALID_KEY inline under the key field", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue({
      code: "VALIDATION_FAILED",
      message: "request failed validation",
      errors: [{ path: "key", code: "INVALID_KEY", message: "bad key" }],
    });
    render(<VariableForm onSubmit={onSubmit} />);
    await user.type(screen.getByTestId("variable-key-input"), "1abc");
    await user.type(screen.getByTestId("variable-name-input"), "Name");
    await user.click(screen.getByTestId("variable-submit"));
    const err = await screen.findByTestId("field-error");
    expect(err).toHaveTextContent("bad key");
    expect(err.getAttribute("data-error-code")).toBe("INVALID_KEY");
    expect(err.getAttribute("data-error-path")).toBe("key");
  });

  it("renders OPTION_VALUE_TYPE inline on the specific option row", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue({
      code: "VALIDATION_FAILED",
      message: "request failed validation",
      errors: [{ path: "options[1].value", code: "OPTION_VALUE_TYPE", message: "wrong type" }],
    });
    render(<VariableForm initial={enumString} onSubmit={onSubmit} />);
    await user.click(screen.getByTestId("variable-submit"));
    const err = await screen.findByTestId("option-value-error-1");
    expect(err).toHaveTextContent("wrong type");
  });

  it("renders DUPLICATE_KEY at the top via ErrorAlert (no inline path)", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue({
      code: "DUPLICATE_KEY",
      message: "variable with this key already exists",
      errors: [],
    });
    render(<VariableForm onSubmit={onSubmit} />);
    await user.type(screen.getByTestId("variable-key-input"), "tier");
    await user.type(screen.getByTestId("variable-name-input"), "Tier");
    await user.click(screen.getByTestId("variable-submit"));
    const alert = await screen.findByTestId("error-alert");
    expect(alert).toHaveTextContent("variable with this key already exists");
    expect(alert.getAttribute("data-error-code")).toBe("DUPLICATE_KEY");
  });

  it("renders EMPTY_ENUM under the options editor when the server returns it", async () => {
    const user = userEvent.setup();
    // Server-side EMPTY_ENUM is theoretically prevented by the client-side
    // submit guard, but the form must still display the error if it arrives
    // (e.g. via a concurrent edit clearing the list before submit). We seed
    // the form with one option so submit is enabled, then verify the path
    // mapping when the server replies.
    const onSubmit = vi.fn().mockResolvedValue({
      code: "VALIDATION_FAILED",
      message: "request failed validation",
      errors: [{ path: "options", code: "EMPTY_ENUM", message: "enum needs at least one option" }],
    });
    render(
      <VariableForm
        initial={{ ...baseString, isEnum: true, options: [{ key: "k", value: "v" }] }}
        onSubmit={onSubmit}
      />,
    );
    await user.click(screen.getByTestId("variable-submit"));
    const errors = await screen.findAllByTestId("field-error");
    // Several inline FieldError nodes can render; find the one for path=options.
    const target = errors.find((el) => el.getAttribute("data-error-path") === "options");
    expect(target).toBeDefined();
    expect(target).toHaveTextContent("enum needs at least one option");
  });

  it("surfaces unknown-path errors in the ErrorAlert extras list", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue({
      code: "VALIDATION_FAILED",
      message: "request failed validation",
      errors: [{ path: "totally_unknown", code: "INVALID_NAME", message: "weird" }],
    });
    render(<VariableForm initial={baseString} onSubmit={onSubmit} />);
    await user.click(screen.getByTestId("variable-submit"));
    const alert = await screen.findByTestId("error-alert");
    expect(alert).toHaveTextContent("weird");
    expect(alert).toHaveTextContent("totally_unknown");
  });
});

describe("VariableForm — inflight + cancel", () => {
  it("guards against double-submit while inflight", async () => {
    const user = userEvent.setup();
    let resolve: ((v: null) => void) = () => {};
    const onSubmit = vi.fn(
      () => new Promise<null>((r) => (resolve = r)),
    );
    render(<VariableForm initial={baseString} onSubmit={onSubmit} />);
    await user.click(screen.getByTestId("variable-submit"));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("variable-submit")).toBeDisabled();
    expect(screen.getByTestId("variable-submit")).toHaveTextContent("Saving…");
    // Resolve the inflight to keep the test clean.
    resolve(null);
  });

  it("fires onCancel when the Cancel button is clicked", async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    render(<VariableForm initial={baseString} onSubmit={async () => null} onCancel={onCancel} />);
    await user.click(screen.getByTestId("variable-cancel"));
    expect(onCancel).toHaveBeenCalled();
  });
});
