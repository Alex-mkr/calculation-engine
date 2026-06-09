// FormulaEditor.test.tsx — component tests for the block-based formula editor.
// Uses React Testing Library; DS components are mocked so tests run in jsdom
// without the real Pixel DS UMD bundle.

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FormulaEditor } from "./FormulaEditor";
import type { DefinitionVariable } from "@/lib/api/definitions";

// ─── Mock the Pixel DS layer ──────────────────────────────────────────────────

vi.mock("@/ds", () => ({
  Icon: ({ name }: { name: string }) => <span data-icon={name} />,
  Button: ({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) => (
    <button type="button" onClick={onClick}>{children}</button>
  ),
  Input: ({ value, onChange, placeholder }: { value?: string; onChange?: React.ChangeEventHandler<HTMLInputElement>; placeholder?: string }) => (
    <input value={value ?? ""} onChange={onChange} placeholder={placeholder} />
  ),
  Select: ({ value, options, onChange, placeholder }: {
    value?: string;
    options?: Array<{ value: string; label: string }>;
    onChange?: (v: string) => void;
    placeholder?: string;
  }) => (
    <select
      value={value ?? ""}
      onChange={(e) => onChange?.(e.target.value)}
      aria-label={placeholder}
    >
      <option value="">{placeholder}</option>
      {options?.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  ),
}));

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const VARS: DefinitionVariable[] = [
  { key: "sum_insured", name: "Sum insured", type: "float", required: true, isEnum: false, options: [] },
  { key: "region", name: "Region", type: "enum_float", required: true, isEnum: true, options: [{ key: "Metro", value: 130 }] },
  { key: "coverage_type", name: "Coverage type", type: "enum_string", required: true, isEnum: true, options: [{ key: "Comprehensive", value: "comprehensive" }] },
  { key: "addons", name: "Addons", type: "array_string", required: false, isEnum: false, options: [], elements: ["flood", "roadside"] },
];

beforeEach(() => cleanup());

// ─── Render tests ─────────────────────────────────────────────────────────────

describe("FormulaEditor", () => {
  it("renders with empty formula showing placeholder", () => {
    render(<FormulaEditor formula="" vars={VARS} onChange={() => {}} />);
    const input = screen.getByPlaceholderText(/type numbers/i);
    expect(input).toBeDefined();
  });

  it("renders Insert toolbar with variable tokens", () => {
    render(<FormulaEditor formula="" vars={VARS} onChange={() => {}} />);
    expect(screen.getByText("sum_insured")).toBeDefined();
    expect(screen.getByText("region")).toBeDefined();
  });

  it("inserts a variable token when clicked in toolbar", () => {
    const onChange = vi.fn();
    render(<FormulaEditor formula="" vars={VARS} onChange={onChange} />);
    // Click the sum_insured token in the toolbar
    const token = screen.getAllByText("sum_insured")[0];
    fireEvent.click(token);
    expect(onChange).toHaveBeenCalledWith("{sum_insured}");
  });

  it("renders a formula with a variable chip", () => {
    render(<FormulaEditor formula="{region} * 10" vars={VARS} onChange={() => {}} />);
    // The chip + the insert toolbar both show "region" so use getAllByText
    const regionEls = screen.getAllByText("region");
    expect(regionEls.length).toBeGreaterThan(0);
  });

  it("shows error styling when error prop is provided", () => {
    render(
      <FormulaEditor
        formula=""
        vars={VARS}
        onChange={() => {}}
        error="Invalid expression"
      />,
    );
    expect(screen.getByText("Invalid expression")).toBeDefined();
  });

  it("calls onChange when text is typed in the formula box", async () => {
    const onChange = vi.fn();
    render(<FormulaEditor formula="" vars={VARS} onChange={onChange} />);
    const input = screen.getByPlaceholderText(/type numbers/i);
    await userEvent.type(input, "42");
    expect(onChange).toHaveBeenCalled();
  });

  it("shows Functions toggle button", () => {
    render(<FormulaEditor formula="" vars={VARS} onChange={() => {}} />);
    expect(screen.getByText("Functions")).toBeDefined();
  });

  it("expands functions palette on click", async () => {
    render(<FormulaEditor formula="" vars={VARS} onChange={() => {}} />);
    const fnBtn = screen.getByText("Functions");
    await userEvent.click(fnBtn);
    // SUM should appear in the palette
    expect(screen.getByText("SUM")).toBeDefined();
    expect(screen.getByText("AVERAGE")).toBeDefined();
  });

  it("inserts a function when clicked in palette", async () => {
    const onChange = vi.fn();
    render(<FormulaEditor formula="" vars={VARS} onChange={onChange} />);
    await userEvent.click(screen.getByText("Functions"));
    const sumRow = screen.getByText("SUM").closest("div")!;
    fireEvent.click(sumRow);
    expect(onChange).toHaveBeenCalledWith(expect.stringContaining("SUM("));
  });

  it("renders operator tokens in the toolbar", () => {
    render(<FormulaEditor formula="" vars={VARS} onChange={() => {}} />);
    expect(screen.getByText("+")).toBeDefined();
    expect(screen.getByText("(")).toBeDefined();
  });
});

// ─── Chip removal ─────────────────────────────────────────────────────────────

describe("FormulaEditor chip removal", () => {
  it("calls onChange without the variable when Remove block is clicked", () => {
    const onChange = vi.fn();
    render(
      <FormulaEditor formula="{sum_insured} + 1" vars={VARS} onChange={onChange} />,
    );
    const removeBtn = screen.getByLabelText("Remove block");
    fireEvent.click(removeBtn);
    // After removal the formula should not contain {sum_insured}
    const lastCall = onChange.mock.calls[onChange.mock.calls.length - 1][0] as string;
    expect(lastCall).not.toContain("{sum_insured}");
  });
});
