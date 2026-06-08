import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";

import type { EnumOption, VarType } from "@/lib/domain-types";
import { OptionsEditor, blankOption } from "./OptionsEditor";

// Controlled wrapper used by tests that need React's state to flow through
// the editor across multiple user events. It exposes a `recordChange` spy so
// assertions can introspect every emission.
function ControlledEditor({
  type,
  initial,
  spy,
  disabled,
}: {
  type: VarType;
  initial: EnumOption[];
  spy?: (next: EnumOption[]) => void;
  disabled?: boolean;
}) {
  const [opts, setOpts] = useState<EnumOption[]>(initial);
  return (
    <OptionsEditor
      type={type}
      options={opts}
      disabled={disabled}
      onChange={(next) => {
        spy?.(next);
        setOpts(next);
      }}
    />
  );
}

describe("blankOption", () => {
  it("uses empty string for string variables", () => {
    expect(blankOption("string")).toEqual({ key: "", value: "" });
  });
  it("uses 0 for float variables", () => {
    expect(blankOption("float")).toEqual({ key: "", value: 0 });
  });
  it("uses [] for array_string variables", () => {
    expect(blankOption("array_string")).toEqual({ key: "", value: [] });
  });
  it("uses empty string for record_list (enum not allowed but has a safe default)", () => {
    expect(blankOption("record_list")).toEqual({ key: "", value: "" });
  });
});

describe("OptionsEditor — positive flows", () => {
  it("renders the empty state when there are no options", () => {
    render(<OptionsEditor type="string" options={[]} onChange={() => {}} />);
    expect(screen.getByText("No options yet. Add at least one.")).toBeInTheDocument();
  });

  it("adds a new option on + click", async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    render(<ControlledEditor type="string" initial={[]} spy={spy} />);
    await user.click(screen.getByTestId("options-add"));
    expect(spy).toHaveBeenCalledWith([{ key: "", value: "" }]);
  });

  it("updates a key on edit", async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    render(<ControlledEditor type="string" initial={[{ key: "k", value: "v" }]} spy={spy} />);
    await user.type(screen.getByTestId("option-key-0"), "1");
    expect(spy).toHaveBeenLastCalledWith([{ key: "k1", value: "v" }]);
  });

  it("updates a value on edit", async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    render(<ControlledEditor type="string" initial={[{ key: "k", value: "v" }]} spy={spy} />);
    await user.type(screen.getByTestId("option-value-0"), "X");
    expect(spy).toHaveBeenLastCalledWith([{ key: "k", value: "vX" }]);
  });

  it("removes an option and re-indexes the remaining rows", async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    render(
      <ControlledEditor
        type="string"
        initial={[
          { key: "a", value: "1" },
          { key: "b", value: "2" },
          { key: "c", value: "3" },
        ]}
        spy={spy}
      />,
    );
    await user.click(screen.getByTestId("option-remove-1"));
    expect(spy).toHaveBeenCalledWith([
      { key: "a", value: "1" },
      { key: "c", value: "3" },
    ]);
    // After re-render, the second row (index 1) should be the "c" option.
    expect((screen.getByTestId("option-key-1") as HTMLInputElement).value).toBe("c");
  });

  it("reorders via up/down buttons", async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    render(
      <ControlledEditor
        type="string"
        initial={[
          { key: "a", value: "1" },
          { key: "b", value: "2" },
          { key: "c", value: "3" },
        ]}
        spy={spy}
      />,
    );
    await user.click(screen.getByTestId("option-down-0"));
    expect(spy).toHaveBeenLastCalledWith([
      { key: "b", value: "2" },
      { key: "a", value: "1" },
      { key: "c", value: "3" },
    ]);
    await user.click(screen.getByTestId("option-up-2"));
    expect(spy).toHaveBeenLastCalledWith([
      { key: "b", value: "2" },
      { key: "c", value: "3" },
      { key: "a", value: "1" },
    ]);
  });

  it("disables move-up on the first row and move-down on the last row", () => {
    render(
      <OptionsEditor
        type="string"
        options={[
          { key: "a", value: "1" },
          { key: "b", value: "2" },
        ]}
        onChange={() => {}}
      />,
    );
    expect(screen.getByTestId("option-up-0")).toBeDisabled();
    expect(screen.getByTestId("option-down-1")).toBeDisabled();
  });
});

describe("OptionsEditor — negative + error mapping", () => {
  it("surfaces the server error on options[0].key", () => {
    render(
      <OptionsEditor
        type="string"
        options={[{ key: "", value: "v" }]}
        onChange={() => {}}
        errors={[
          { path: "options[0].key", code: "INVALID_OPTION_KEY", message: "option key is required" },
        ]}
      />,
    );
    const err = screen.getByTestId("option-key-error-0");
    expect(err).toHaveTextContent("option key is required");
    expect(err.getAttribute("data-error-code")).toBe("INVALID_OPTION_KEY");
    expect(screen.getByTestId("option-key-0").getAttribute("aria-invalid")).toBe("true");
  });

  it("surfaces the server error on options[1].value", () => {
    render(
      <OptionsEditor
        type="float"
        options={[
          { key: "a", value: 1 },
          { key: "b", value: 2 },
        ]}
        onChange={() => {}}
        errors={[
          { path: "options[1].value", code: "OPTION_VALUE_TYPE", message: "wrong type" },
        ]}
      />,
    );
    const err = screen.getByTestId("option-value-error-1");
    expect(err).toHaveTextContent("wrong type");
    expect(screen.getByTestId("option-value-1").getAttribute("aria-invalid")).toBe("true");
    // The first row stays clean.
    expect(screen.queryByTestId("option-value-error-0")).toBeNull();
  });

  it("shows a client-side warning for duplicate keys (before server roundtrip)", () => {
    render(
      <OptionsEditor
        type="string"
        options={[
          { key: "dup", value: "1" },
          { key: "dup", value: "2" },
        ]}
        onChange={() => {}}
      />,
    );
    expect(screen.getByTestId("option-key-warn-0")).toHaveTextContent("duplicate key");
    expect(screen.getByTestId("option-key-warn-1")).toHaveTextContent("duplicate key");
  });
});

describe("OptionsEditor — type-specific value inputs", () => {
  it("float: parses numeric input and emits a number", () => {
    const spy = vi.fn();
    render(<ControlledEditor type="float" initial={[{ key: "a", value: 1 }]} spy={spy} />);
    // fireEvent.change is the simplest path here — userEvent.type would
    // generate one keystroke per character and we'd assert on intermediate
    // states. We want the final emit shape.
    fireEvent.change(screen.getByTestId("option-value-0"), { target: { value: "42" } });
    expect(spy).toHaveBeenLastCalledWith([{ key: "a", value: 42 }]);
  });

  it("float: accepts decimal values (e.g. 1.5)", () => {
    const spy = vi.fn();
    render(<ControlledEditor type="float" initial={[{ key: "a", value: 1 }]} spy={spy} />);
    fireEvent.change(screen.getByTestId("option-value-0"), { target: { value: "1.5" } });
    expect(spy).toHaveBeenLastCalledWith([{ key: "a", value: 1.5 }]);
  });

  it("float: emits 0 for an empty input (keeps the value defined)", () => {
    const spy = vi.fn();
    render(<ControlledEditor type="float" initial={[{ key: "a", value: 5 }]} spy={spy} />);
    fireEvent.change(screen.getByTestId("option-value-0"), { target: { value: "" } });
    expect(spy).toHaveBeenLastCalledWith([{ key: "a", value: 0 }]);
  });

  it("array_string: splits on commas and trims", () => {
    const spy = vi.fn();
    render(<ControlledEditor type="array_string" initial={[{ key: "a", value: [] }]} spy={spy} />);
    fireEvent.change(screen.getByTestId("option-value-0"), { target: { value: "x, y , z" } });
    expect(spy).toHaveBeenLastCalledWith([{ key: "a", value: ["x", "y", "z"] }]);
  });

  it("array_string: empty input becomes []", () => {
    const spy = vi.fn();
    render(
      <ControlledEditor type="array_string" initial={[{ key: "a", value: ["x"] }]} spy={spy} />,
    );
    fireEvent.change(screen.getByTestId("option-value-0"), { target: { value: "" } });
    expect(spy).toHaveBeenLastCalledWith([{ key: "a", value: [] }]);
  });
});

describe("OptionsEditor — edge cases", () => {
  it("handles 500-option enum without crashing", () => {
    const huge: EnumOption[] = Array.from({ length: 500 }, (_, i) => ({
      key: `k${i}`,
      value: `v${i}`,
    }));
    render(<OptionsEditor type="string" options={huge} onChange={() => {}} />);
    expect(screen.getByTestId("option-row-0")).toBeInTheDocument();
    expect(screen.getByTestId("option-row-499")).toBeInTheDocument();
  });

  it("disables every interactive control when disabled=true", () => {
    render(
      <OptionsEditor
        type="string"
        options={[{ key: "a", value: "1" }]}
        onChange={() => {}}
        disabled
      />,
    );
    expect(screen.getByTestId("options-add")).toBeDisabled();
    expect(screen.getByTestId("option-key-0")).toBeDisabled();
    expect(screen.getByTestId("option-value-0")).toBeDisabled();
    expect(screen.getByTestId("option-remove-0")).toBeDisabled();
  });

  it("preserves unicode in option keys and values", async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    render(<ControlledEditor type="string" initial={[{ key: "α", value: "β" }]} spy={spy} />);
    await user.type(screen.getByTestId("option-key-0"), "γ");
    expect(spy).toHaveBeenLastCalledWith([{ key: "αγ", value: "β" }]);
  });
});
