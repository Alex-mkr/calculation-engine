// InputControl.test.tsx — tests that each variable type renders the correct control.

import { describe, it, expect, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { InputControl } from "./InputControl";
import type { UIVariable } from "@/components/tabs/TabVariables/varTypeBridge";

// ─── DS mock ─────────────────────────────────────────────────────────────────

vi.mock("@/ds", async () => {
  const { createElement } = await import("react");

  const Input = ({
    type,
    placeholder,
    value,
    onChange,
  }: {
    type?: string;
    placeholder?: string;
    value?: string;
    onChange?: React.ChangeEventHandler<HTMLInputElement>;
  }) =>
    createElement("input", {
      "data-testid": "ds-input",
      type: type ?? "text",
      placeholder,
      value: value ?? "",
      onChange,
    });

  const Select = ({
    options,
    value,
    onChange,
    placeholder,
  }: {
    options?: Array<{ value: string; label: string }>;
    value?: string;
    onChange?: (v: string) => void;
    placeholder?: string;
  }) =>
    createElement(
      "select",
      {
        "data-testid": "ds-select",
        value: value ?? "",
        onChange: (e: React.ChangeEvent<HTMLSelectElement>) =>
          onChange?.(e.target.value),
      },
      placeholder
        ? createElement("option", { key: "__ph", value: "" }, placeholder)
        : null,
      ...(options ?? []).map((o) =>
        createElement("option", { key: o.value, value: o.value }, o.label),
      ),
    );

  const Icon = ({ name }: { name: string }) =>
    createElement("span", { "data-icon": name });

  const IconButton = ({
    children,
    onClick,
    ariaLabel,
  }: {
    children?: React.ReactNode;
    onClick?: () => void;
    ariaLabel?: string;
  }) => createElement("button", { "aria-label": ariaLabel, onClick }, children);

  const Button = ({
    children,
    onClick,
  }: {
    children?: React.ReactNode;
    onClick?: () => void;
  }) => createElement("button", { onClick }, children);

  const Badge = ({
    children,
    variant,
  }: {
    children?: React.ReactNode;
    variant?: string;
  }) => createElement("span", { "data-badge-variant": variant }, children);

  return { Input, Select, Icon, IconButton, Button, Badge };
});

// ─── common mock ─────────────────────────────────────────────────────────────

vi.mock("@/components/common", async () => {
  const { createElement } = await import("react");

  const TypeBadge = ({ type }: { type: string }) =>
    createElement("span", { "data-testid": "type-badge", "data-type": type });

  const ChipPicker = ({
    options,
    selected,
    onToggle,
    emptyHint,
  }: {
    options: string[];
    selected: string[];
    onToggle: (v: string) => void;
    emptyHint?: string;
  }) => {
    if (!options || options.length === 0) {
      return createElement(
        "span",
        { "data-testid": "chip-picker-empty" },
        emptyHint,
      );
    }
    return createElement(
      "div",
      { "data-testid": "chip-picker" },
      ...options.map((o) =>
        createElement(
          "button",
          {
            key: o,
            "data-testid": `chip-${o}`,
            "data-selected": String(selected.includes(o)),
            onClick: () => onToggle(o),
          },
          o,
        ),
      ),
    );
  };

  return { TypeBadge, ChipPicker };
});

// ─── Helpers ─────────────────────────────────────────────────────────────────

function makeVar(overrides: Partial<UIVariable> = {}): UIVariable {
  return {
    key: "test_var",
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

describe("InputControl", () => {
  it("renders a number input for float variables", () => {
    render(
      <InputControl
        v={makeVar({ key: "price", type: "float" })}
        value=""
        onChange={vi.fn()}
      />,
    );
    const input = screen.getByTestId("ds-input") as HTMLInputElement;
    expect(input.type).toBe("number");
    expect(input.placeholder).toBe("0");
  });

  it("calls onChange with numeric string on float input change", () => {
    const onChange = vi.fn();
    render(
      <InputControl
        v={makeVar({ key: "price", type: "float" })}
        value=""
        onChange={onChange}
      />,
    );
    fireEvent.change(screen.getByTestId("ds-input"), {
      target: { value: "42" },
    });
    expect(onChange).toHaveBeenCalledWith("42");
  });

  it("renders a text input for string variables", () => {
    render(
      <InputControl
        v={makeVar({ key: "name", type: "string" })}
        value=""
        onChange={vi.fn()}
      />,
    );
    const input = screen.getByTestId("ds-input") as HTMLInputElement;
    expect(input.type).toBe("text");
    expect(input.placeholder).toBe("text value");
  });

  it("renders a Select for enum_string variables with (label · value) options", () => {
    render(
      <InputControl
        v={makeVar({
          key: "coverage",
          type: "enum_string",
          options: [
            { id: "o1", label: "Comprehensive", value: "comprehensive" },
            { id: "o2", label: "Third Party Only", value: "third_party" },
          ],
        })}
        value=""
        onChange={vi.fn()}
      />,
    );
    const select = screen.getByTestId("ds-select") as HTMLSelectElement;
    expect(select).toBeInTheDocument();
    // Option labels should include both label and value
    expect(screen.getByText(/Comprehensive.*comprehensive/)).toBeInTheDocument();
    expect(screen.getByText(/Third Party Only.*third_party/)).toBeInTheDocument();
  });

  it("calls onChange with selected string value for enum_string", () => {
    const onChange = vi.fn();
    render(
      <InputControl
        v={makeVar({
          key: "coverage",
          type: "enum_string",
          options: [
            { id: "o1", label: "Comprehensive", value: "comprehensive" },
          ],
        })}
        value=""
        onChange={onChange}
      />,
    );
    fireEvent.change(screen.getByTestId("ds-select"), {
      target: { value: "comprehensive" },
    });
    expect(onChange).toHaveBeenCalledWith("comprehensive");
  });

  it("renders a Select for enum_float variables with numeric option values", () => {
    render(
      <InputControl
        v={makeVar({
          key: "region",
          type: "enum_float",
          options: [
            { id: "o1", label: "Metro", value: "130" },
            { id: "o2", label: "Urban", value: "110" },
          ],
        })}
        value=""
        onChange={vi.fn()}
      />,
    );
    expect(screen.getByTestId("ds-select")).toBeInTheDocument();
    expect(screen.getByText(/Metro.*130/)).toBeInTheDocument();
    expect(screen.getByText(/Urban.*110/)).toBeInTheDocument();
  });

  it("renders a ChipPicker for array_string with element options", () => {
    render(
      <InputControl
        v={makeVar({
          key: "addons",
          type: "array_string",
          elements: ["flood", "roadside", "windscreen"],
          required: false,
        })}
        value={[]}
        onChange={vi.fn()}
      />,
    );
    expect(screen.getByTestId("chip-picker")).toBeInTheDocument();
    expect(screen.getByTestId("chip-flood")).toBeInTheDocument();
    expect(screen.getByTestId("chip-roadside")).toBeInTheDocument();
    expect(screen.getByTestId("chip-windscreen")).toBeInTheDocument();
  });

  it("toggling a chip calls onChange with updated array", () => {
    const onChange = vi.fn();
    render(
      <InputControl
        v={makeVar({
          key: "addons",
          type: "array_string",
          elements: ["flood", "roadside"],
          required: false,
        })}
        value={[]}
        onChange={onChange}
      />,
    );
    fireEvent.click(screen.getByTestId("chip-flood"));
    expect(onChange).toHaveBeenCalledWith(["flood"]);
  });

  it("toggling a selected chip removes it from the array", () => {
    const onChange = vi.fn();
    render(
      <InputControl
        v={makeVar({
          key: "addons",
          type: "array_string",
          elements: ["flood", "roadside"],
          required: false,
        })}
        value={["flood"]}
        onChange={onChange}
      />,
    );
    fireEvent.click(screen.getByTestId("chip-flood"));
    expect(onChange).toHaveBeenCalledWith([]);
  });

  it("renders ChipPicker empty hint when no elements defined", () => {
    render(
      <InputControl
        v={makeVar({
          key: "addons",
          type: "array_string",
          elements: [],
          required: false,
        })}
        value={[]}
        onChange={vi.fn()}
      />,
    );
    expect(screen.getByTestId("chip-picker-empty")).toBeInTheDocument();
    expect(screen.getByText("no element values defined")).toBeInTheDocument();
  });

  it("renders RecordListInput hint for record_list with no fields", () => {
    render(
      <InputControl
        v={makeVar({
          key: "vehicles",
          type: "record_list",
          fields: [],
        })}
        value={[]}
        onChange={vi.fn()}
      />,
    );
    expect(
      screen.getByText(/Define record fields on the Variables tab first/),
    ).toBeInTheDocument();
  });

  it("shows the required asterisk for required variables", () => {
    render(
      <InputControl
        v={makeVar({ key: "price", type: "float", required: true })}
        value=""
        onChange={vi.fn()}
      />,
    );
    expect(screen.getByTestId("input-price")).toBeInTheDocument();
    // The asterisk is a * span inside the label
    expect(screen.getByText("*")).toBeInTheDocument();
  });

  it("does not show asterisk for optional variables", () => {
    render(
      <InputControl
        v={makeVar({ key: "addons", type: "array_string", required: false })}
        value={[]}
        onChange={vi.fn()}
      />,
    );
    expect(screen.queryByText("*")).not.toBeInTheDocument();
  });
});
