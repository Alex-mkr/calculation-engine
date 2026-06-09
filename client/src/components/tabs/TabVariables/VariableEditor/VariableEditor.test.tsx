// VariableEditor.test.tsx — component tests for the modal editor.
// Mocks for @/ds and @/components/common use the vi.mock() factory pattern
// with import()-based React access so no require() calls are needed.

import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { VariableEditor } from "./index";
import type { UIVariable } from "../varTypeBridge";

// ─── DS mock ─────────────────────────────────────────────────────────────────

vi.mock("@/ds", async () => {
  const { createElement } = await import("react");

  const Input = ({
    label,
    placeholder,
    value,
    onChange,
    "data-testid": dtid,
    error,
    required,
  }: {
    label?: string;
    placeholder?: string;
    value?: string;
    onChange?: React.ChangeEventHandler<HTMLInputElement>;
    "data-testid"?: string;
    error?: string;
    required?: boolean;
  }) =>
    createElement("div", { "data-testid": dtid ? `${dtid}-wrapper` : undefined },
      label ? createElement("label", { key: "label" }, label, required ? " *" : "") : null,
      createElement("input", { key: "input", "data-testid": dtid, placeholder, value: value ?? "", onChange }),
      error ? createElement("span", { key: "error", role: "alert" }, error) : null,
    );

  const Select = ({
    options,
    value,
    onChange,
  }: {
    options?: Array<{ value: string; label: string }>;
    value?: string;
    onChange?: (v: string) => void;
  }) =>
    createElement(
      "select",
      { "data-testid": "ds-select", value: value ?? "", onChange: (e: React.ChangeEvent<HTMLSelectElement>) => onChange?.(e.target.value) },
      ...(options ?? []).map((o) => createElement("option", { key: o.value, value: o.value }, o.label)),
    );

  const Button = ({
    children,
    onClick,
    "data-testid": dtid,
    variant,
    leftIcon,
    style,
  }: {
    children?: React.ReactNode;
    onClick?: () => void;
    "data-testid"?: string;
    variant?: string;
    size?: string;
    leftIcon?: React.ReactNode;
    style?: React.CSSProperties;
  }) =>
    createElement("button", { "data-testid": dtid, onClick, "data-variant": variant, style }, leftIcon, children);

  const IconButton = ({
    children,
    onClick,
    ariaLabel,
  }: {
    children?: React.ReactNode;
    onClick?: () => void;
    ariaLabel?: string;
  }) =>
    createElement("button", { "aria-label": ariaLabel, onClick }, children);

  const Icon = ({ name }: { name: string; size?: number }) =>
    createElement("span", { "data-icon": name });

  const Switch = ({
    checked,
    onChange,
  }: {
    checked?: boolean;
    onChange?: (checked: boolean) => void;
  }) =>
    createElement("input", {
      type: "checkbox",
      "data-testid": "switch-required",
      checked: checked ?? false,
      onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange?.(e.target.checked),
    });

  const Banner = ({ title, variant }: { title?: string; variant?: string }) =>
    createElement("div", { role: "alert", "data-variant": variant }, title);

  const Tag = ({
    children,
    onRemove,
    "data-testid": dtid,
  }: {
    children?: React.ReactNode;
    onRemove?: () => void;
    "data-testid"?: string;
  }) =>
    createElement("span", { "data-testid": dtid },
      children,
      onRemove ? createElement("button", { key: "remove", "aria-label": "remove", onClick: onRemove }) : null,
    );

  return { Input, Select, Button, IconButton, Icon, Switch, Banner, Tag };
});

// ─── common mock ─────────────────────────────────────────────────────────────

vi.mock("@/components/common", async () => {
  const { createElement } = await import("react");

  const Modal = ({
    children,
    footer,
    title,
  }: {
    children?: React.ReactNode;
    footer?: React.ReactNode;
    title?: string;
    onClose?: () => void;
    subtitle?: string;
    width?: number;
    overflowVisible?: boolean;
  }) =>
    createElement("div", { "data-testid": "modal" },
      createElement("h2", { "data-testid": "modal-title" }, title),
      children,
      footer,
    );

  const Field = ({
    children,
    label,
    caption,
  }: {
    children?: React.ReactNode;
    label?: string;
    caption?: string;
    required?: boolean;
    style?: React.CSSProperties;
  }) =>
    createElement("div", { "data-testid": "field" },
      label ? createElement("label", { key: "label" }, label) : null,
      children,
      caption ? createElement("span", { key: "caption", "data-caption": "true" }, caption) : null,
    );

  return { Modal, Field };
});

// ─── Helpers ─────────────────────────────────────────────────────────────────

function baseVar(overrides: Partial<UIVariable> = {}): UIVariable {
  return {
    key: "",
    type: "float",
    description: "",
    required: true,
    options: [],
    elements: [],
    fields: [],
    ...overrides,
  };
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("VariableEditor", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let onSaveMock: ReturnType<typeof vi.fn<any>>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let onCloseMock: ReturnType<typeof vi.fn<any>>;
  let onSave: (v: UIVariable) => void;
  let onClose: () => void;

  beforeEach(() => {
    onSaveMock = vi.fn();
    onCloseMock = vi.fn();
    onSave = onSaveMock as unknown as (v: UIVariable) => void;
    onClose = onCloseMock as unknown as () => void;
  });

  it("renders with title 'New variable' for a blank variable", () => {
    render(
      <VariableEditor
        variable={baseVar()}
        existingKeys={[]}
        onSave={onSave}
        onClose={onClose}
      />,
    );
    expect(screen.getByTestId("modal-title")).toHaveTextContent("New variable");
  });

  it("renders with title 'Edit variable' when variable has an id", () => {
    render(
      <VariableEditor
        variable={baseVar({ id: "var-1", key: "my_var" })}
        existingKeys={[]}
        onSave={onSave}
        onClose={onClose}
      />,
    );
    expect(screen.getByTestId("modal-title")).toHaveTextContent("Edit variable");
  });

  it("calls onClose when Cancel is clicked", () => {
    render(
      <VariableEditor
        variable={baseVar()}
        existingKeys={[]}
        onSave={onSave}
        onClose={onClose}
      />,
    );
    fireEvent.click(screen.getByText("Cancel"));
    expect(onCloseMock).toHaveBeenCalledOnce();
  });

  it("shows key error on submit when key is empty", async () => {
    render(
      <VariableEditor
        variable={baseVar({ key: "" })}
        existingKeys={[]}
        onSave={onSave}
        onClose={onClose}
      />,
    );
    fireEvent.click(screen.getByTestId("save-variable-btn"));
    expect(onSaveMock).not.toHaveBeenCalled();
    // Multiple alert roles may render (banner + field inline error); at least one must be visible.
    const alerts = screen.getAllByRole("alert");
    expect(alerts.length).toBeGreaterThan(0);
    expect(alerts[0]).toBeVisible();
  });

  it("calls onSave with trimmed key for a valid float variable", async () => {
    render(
      <VariableEditor
        variable={baseVar({ key: "" })}
        existingKeys={[]}
        onSave={onSave}
        onClose={onClose}
      />,
    );
    const keyInput = screen.getByTestId("input-var-key");
    await userEvent.clear(keyInput);
    await userEvent.type(keyInput, "sum_insured");

    fireEvent.click(screen.getByTestId("save-variable-btn"));
    expect(onSaveMock).toHaveBeenCalledOnce();
    const saved = onSaveMock.mock.calls[0][0] as UIVariable;
    expect(saved.key).toBe("sum_insured");
    expect(saved.type).toBe("float");
  });

  // ── Type switching swaps the correct sub-editor ────────────────────────────

  it("switching to enum_string shows the enum options sub-editor", async () => {
    render(
      <VariableEditor
        variable={baseVar({ key: "my_var" })}
        existingKeys={[]}
        onSave={onSave}
        onClose={onClose}
      />,
    );
    const select = screen.getByTestId("ds-select");
    await userEvent.selectOptions(select, "enum_string");
    expect(screen.getByTestId("enum-options-list")).toBeInTheDocument();
  });

  it("switching to enum_float shows the enum options sub-editor", async () => {
    render(
      <VariableEditor
        variable={baseVar({ key: "my_var" })}
        existingKeys={[]}
        onSave={onSave}
        onClose={onClose}
      />,
    );
    const select = screen.getByTestId("ds-select");
    await userEvent.selectOptions(select, "enum_float");
    expect(screen.getByTestId("enum-options-list")).toBeInTheDocument();
  });

  it("switching to array_string shows the array elements sub-editor", async () => {
    render(
      <VariableEditor
        variable={baseVar({ key: "my_var" })}
        existingKeys={[]}
        onSave={onSave}
        onClose={onClose}
      />,
    );
    const select = screen.getByTestId("ds-select");
    await userEvent.selectOptions(select, "array_string");
    expect(screen.getByTestId("array-elements-container")).toBeInTheDocument();
  });

  it("switching to record_list shows the record fields sub-editor", async () => {
    render(
      <VariableEditor
        variable={baseVar({ key: "my_var" })}
        existingKeys={[]}
        onSave={onSave}
        onClose={onClose}
      />,
    );
    const select = screen.getByTestId("ds-select");
    await userEvent.selectOptions(select, "record_list");
    expect(screen.getByTestId("record-fields-list")).toBeInTheDocument();
  });

  it("switching to string or float hides all sub-editors", async () => {
    render(
      <VariableEditor
        variable={baseVar({ key: "my_var" })}
        existingKeys={[]}
        onSave={onSave}
        onClose={onClose}
      />,
    );
    const select = screen.getByTestId("ds-select");
    // Switch to record_list first so we know it was visible
    await userEvent.selectOptions(select, "record_list");
    expect(screen.getByTestId("record-fields-list")).toBeInTheDocument();
    // Switch back to string
    await userEvent.selectOptions(select, "string");
    expect(screen.queryByTestId("record-fields-list")).not.toBeInTheDocument();
    expect(screen.queryByTestId("enum-options-list")).not.toBeInTheDocument();
    expect(screen.queryByTestId("array-elements-container")).not.toBeInTheDocument();
  });

  // ── record_list save shape ─────────────────────────────────────────────────

  it("saving a record_list with two fields calls onSave with the expected shape", async () => {
    render(
      <VariableEditor
        variable={baseVar({
          key: "vehicles",
          type: "record_list",
          fields: [
            { id: "f1", key: "value", type: "float" },
            { id: "f2", key: "region", type: "float" },
          ],
        })}
        existingKeys={[]}
        onSave={onSave}
        onClose={onClose}
      />,
    );
    fireEvent.click(screen.getByTestId("save-variable-btn"));
    expect(onSaveMock).toHaveBeenCalledOnce();
    const saved = onSaveMock.mock.calls[0][0] as UIVariable;
    expect(saved.type).toBe("record_list");
    expect(saved.fields).toHaveLength(2);
    expect(saved.fields[0].key).toBe("value");
    expect(saved.fields[1].key).toBe("region");
  });

  // ── duplicate key blocked ─────────────────────────────────────────────────

  it("shows error when key matches an existing variable", async () => {
    render(
      <VariableEditor
        variable={baseVar({ key: "existing_var" })}
        existingKeys={["existing_var"]}
        onSave={onSave}
        onClose={onClose}
      />,
    );
    fireEvent.click(screen.getByTestId("save-variable-btn"));
    expect(onSaveMock).not.toHaveBeenCalled();
    // Multiple alert roles may render (banner + field inline error); at least one
    // should contain the "already exists" message.
    const alerts = screen.getAllByRole("alert");
    const hasMatch = alerts.some((el) => /already exists/.test(el.textContent ?? ""));
    expect(hasMatch).toBe(true);
  });

  // ── required toggle ────────────────────────────────────────────────────────

  it("toggling the required switch changes the required value", async () => {
    render(
      <VariableEditor
        variable={baseVar({ key: "my_var", required: true })}
        existingKeys={[]}
        onSave={onSave}
        onClose={onClose}
      />,
    );
    const switchEl = screen.getByTestId("switch-required");
    expect(switchEl).toBeChecked();
    await userEvent.click(switchEl);
    // Now submit; the saved variable should have required=false
    fireEvent.click(screen.getByTestId("save-variable-btn"));
    const saved = onSaveMock.mock.calls[0][0] as UIVariable;
    expect(saved.required).toBe(false);
  });
});
