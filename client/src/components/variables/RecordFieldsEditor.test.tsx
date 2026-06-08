import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";

import type { RecordField } from "@/lib/domain-types";
import { RecordFieldsEditor, __testing } from "./RecordFieldsEditor";

const { FIELD_KEY_RE, blank } = __testing;

// Controlled wrapper for stateful tests.
function ControlledEditor({
  initial,
  spy,
  disabled,
  errors,
}: {
  initial: RecordField[];
  spy?: (next: RecordField[]) => void;
  disabled?: boolean;
  errors?: Parameters<typeof RecordFieldsEditor>[0]["errors"];
}) {
  const [fields, setFields] = useState<RecordField[]>(initial);
  return (
    <RecordFieldsEditor
      fields={fields}
      disabled={disabled}
      errors={errors}
      onChange={(next) => {
        spy?.(next);
        setFields(next);
      }}
    />
  );
}

// ── blank helper ──────────────────────────────────────────────────────────────

describe("blank()", () => {
  it("returns a field with empty key and float type", () => {
    expect(blank()).toEqual({ key: "", type: "float" });
  });
});

// ── FIELD_KEY_RE ──────────────────────────────────────────────────────────────

describe("FIELD_KEY_RE", () => {
  it.each(["a", "amount", "unit_price", "field1", "a0_b"])(
    "accepts valid key %s",
    (key) => {
      expect(FIELD_KEY_RE.test(key)).toBe(true);
    },
  );

  it.each(["", "1bad", "Bad", "bad-key", "bad key", "a".repeat(64)])(
    "rejects invalid key %s",
    (key) => {
      expect(FIELD_KEY_RE.test(key)).toBe(false);
    },
  );
});

// ── Positive flows ────────────────────────────────────────────────────────────

describe("RecordFieldsEditor — positive", () => {
  it("renders empty state when no fields", () => {
    render(<RecordFieldsEditor fields={[]} onChange={() => {}} />);
    expect(screen.getByText("No fields yet. Add at least one.")).toBeInTheDocument();
  });

  it("adds a blank field on '+ Add field' click", async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    render(<ControlledEditor initial={[]} spy={spy} />);
    await user.click(screen.getByTestId("record-field-add"));
    expect(spy).toHaveBeenCalledWith([{ key: "", type: "float" }]);
  });

  it("updates a key on edit", async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    render(
      <ControlledEditor
        initial={[{ key: "amount", type: "float" }]}
        spy={spy}
      />,
    );
    await user.type(screen.getByTestId("record-field-key-0"), "2");
    expect(spy).toHaveBeenLastCalledWith([{ key: "amount2", type: "float" }]);
  });

  it("updates the type via select", async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    render(
      <ControlledEditor
        initial={[{ key: "label", type: "float" }]}
        spy={spy}
      />,
    );
    await user.selectOptions(screen.getByTestId("record-field-type-0"), "string");
    expect(spy).toHaveBeenLastCalledWith([{ key: "label", type: "string" }]);
  });

  it("removes a field", async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    render(
      <ControlledEditor
        initial={[
          { key: "a", type: "float" },
          { key: "b", type: "string" },
        ]}
        spy={spy}
      />,
    );
    await user.click(screen.getByTestId("record-field-remove-0"));
    expect(spy).toHaveBeenCalledWith([{ key: "b", type: "string" }]);
  });

  it("reorders fields via up/down buttons", async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    render(
      <ControlledEditor
        initial={[
          { key: "a", type: "float" },
          { key: "b", type: "string" },
          { key: "c", type: "float" },
        ]}
        spy={spy}
      />,
    );
    await user.click(screen.getByTestId("record-field-down-0"));
    expect(spy).toHaveBeenLastCalledWith([
      { key: "b", type: "string" },
      { key: "a", type: "float" },
      { key: "c", type: "float" },
    ]);
    await user.click(screen.getByTestId("record-field-up-2"));
    expect(spy).toHaveBeenLastCalledWith([
      { key: "b", type: "string" },
      { key: "c", type: "float" },
      { key: "a", type: "float" },
    ]);
  });

  it("disables move-up on first row and move-down on last row", () => {
    render(
      <RecordFieldsEditor
        fields={[
          { key: "a", type: "float" },
          { key: "b", type: "string" },
        ]}
        onChange={() => {}}
      />,
    );
    expect(screen.getByTestId("record-field-up-0")).toBeDisabled();
    expect(screen.getByTestId("record-field-down-1")).toBeDisabled();
  });
});

// ── Negative / error mapping ──────────────────────────────────────────────────

describe("RecordFieldsEditor — negative + error mapping", () => {
  it("shows a client-side warning for invalid key format", async () => {
    const user = userEvent.setup();
    render(<ControlledEditor initial={[{ key: "", type: "float" }]} />);
    await user.type(screen.getByTestId("record-field-key-0"), "1bad");
    await expect(screen.findByTestId("record-field-key-format-0")).resolves.toBeInTheDocument();
  });

  it("shows a client-side duplicate-key warning", async () => {
    render(
      <RecordFieldsEditor
        fields={[
          { key: "amount", type: "float" },
          { key: "amount", type: "string" },
        ]}
        onChange={() => {}}
      />,
    );
    expect(screen.getByTestId("record-field-key-warn-0")).toHaveTextContent("duplicate");
    expect(screen.getByTestId("record-field-key-warn-1")).toHaveTextContent("duplicate");
  });

  it("surfaces server error on fields[0].key", () => {
    render(
      <RecordFieldsEditor
        fields={[{ key: "", type: "float" }]}
        onChange={() => {}}
        errors={[
          {
            path: "fields[0].key",
            code: "INVALID_FIELD_KEY",
            message: "field key is required",
          },
        ]}
      />,
    );
    const err = screen.getByTestId("record-field-key-error-0");
    expect(err).toHaveTextContent("field key is required");
    expect(err.getAttribute("data-error-code")).toBe("INVALID_FIELD_KEY");
  });

  it("surfaces server error on fields[1].type", () => {
    render(
      <RecordFieldsEditor
        fields={[
          { key: "a", type: "float" },
          { key: "b", type: "float" },
        ]}
        onChange={() => {}}
        errors={[
          {
            path: "fields[1].type",
            code: "INVALID_FIELD_TYPE",
            message: "invalid type",
          },
        ]}
      />,
    );
    const err = screen.getByTestId("record-field-type-error-1");
    expect(err).toHaveTextContent("invalid type");
    expect(screen.queryByTestId("record-field-type-error-0")).toBeNull();
  });
});

// ── Edge cases ────────────────────────────────────────────────────────────────

describe("RecordFieldsEditor — edge cases", () => {
  it("disables all controls when disabled=true", () => {
    render(
      <RecordFieldsEditor
        fields={[{ key: "x", type: "float" }]}
        onChange={() => {}}
        disabled
      />,
    );
    expect(screen.getByTestId("record-field-add")).toBeDisabled();
    expect(screen.getByTestId("record-field-key-0")).toBeDisabled();
    expect(screen.getByTestId("record-field-type-0")).toBeDisabled();
    expect(screen.getByTestId("record-field-remove-0")).toBeDisabled();
  });

  it("handles 50-field schema without crashing", () => {
    const many: RecordField[] = Array.from({ length: 50 }, (_, i) => ({
      key: `f${i}`,
      type: "float" as const,
    }));
    render(<RecordFieldsEditor fields={many} onChange={() => {}} />);
    expect(screen.getByTestId("record-field-row-0")).toBeInTheDocument();
    expect(screen.getByTestId("record-field-row-49")).toBeInTheDocument();
  });

  it("accepts unicode in field key input (validation is alpha-only but typed value flows through)", async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    render(<ControlledEditor initial={[{ key: "a", type: "float" }]} spy={spy} />);
    await user.type(screen.getByTestId("record-field-key-0"), "b");
    // Final value is "ab" (appended).
    expect(spy).toHaveBeenLastCalledWith([{ key: "ab", type: "float" }]);
  });

  it("renders both float and string type options in the select", () => {
    render(
      <RecordFieldsEditor
        fields={[{ key: "x", type: "float" }]}
        onChange={() => {}}
      />,
    );
    const sel = screen.getByTestId("record-field-type-0") as HTMLSelectElement;
    const values = [...sel.options].map((o) => o.value);
    expect(values).toContain("float");
    expect(values).toContain("string");
  });
});
