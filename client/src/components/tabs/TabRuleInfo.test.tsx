// Tests for TabRuleInfo component.
// Covers: renders with seed rule, blur triggers save with correct patch, errors
// appear next to the right field, no save when field value unchanged is not
// tested (that's a nice-to-have, blur always calls save).

import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { TabRuleInfo } from "./TabRuleInfo";
import type { RuleDetailData } from "@/components/rules/RuleDetail/types";

// ─── Helpers ─────────────────────────────────────────────────────────────────

// Mock the DS so we don't need the UMD bundle in jsdom.
vi.mock("@/ds", () => ({
  Card: ({ children, ...rest }: React.PropsWithChildren<Record<string, unknown>>) => (
    <div data-ds="card" {...rest}>{children}</div>
  ),
  Input: ({
    label,
    value,
    onChange,
    onBlur,
    "data-testid": testId,
    caption,
    required,
  }: {
    label?: string;
    value?: string;
    onChange?: React.ChangeEventHandler<HTMLInputElement>;
    onBlur?: React.FocusEventHandler<HTMLInputElement>;
    "data-testid"?: string;
    caption?: string;
    required?: boolean;
  }) => (
    <div>
      {label && <label>{label}{required ? " *" : ""}</label>}
      <input
        data-testid={testId}
        value={value}
        onChange={onChange}
        onBlur={onBlur}
      />
      {caption && <span>{caption}</span>}
    </div>
  ),
}));

vi.mock("@/components/common", () => ({
  Field: ({
    label,
    caption,
    children,
  }: {
    label?: string;
    caption?: string;
    children?: React.ReactNode;
  }) => (
    <div>
      {label && <label>{label}</label>}
      {children}
      {caption && <span>{caption}</span>}
    </div>
  ),
}));

const seed: RuleDetailData = {
  id: "rule-001",
  key: "test_rule",
  name: "Test Rule",
  description: "A test description",
  companyId: "CMP-1",
  createdAt: "2024-01-01T00:00:00Z",
  variables: [],
  status: "draft",
};

// ─── Render ───────────────────────────────────────────────────────────────────

describe("TabRuleInfo — render", () => {
  it("renders with seed values pre-filled", () => {
    const save = vi.fn();
    render(
      <TabRuleInfo rule={seed} save={save} status="idle" fieldErrors={{}} />,
    );

    expect(
      (screen.getByTestId("input-company-id") as HTMLInputElement).value,
    ).toBe("CMP-1");
    expect(
      (screen.getByTestId("input-name") as HTMLInputElement).value,
    ).toBe("Test Rule");
    expect(
      (screen.getByTestId("input-description") as HTMLTextAreaElement).value,
    ).toBe("A test description");
  });

  it("renders the header text", () => {
    render(
      <TabRuleInfo rule={seed} save={vi.fn()} status="idle" fieldErrors={{}} />,
    );
    expect(screen.getByText("Rule details")).toBeInTheDocument();
    expect(screen.getByText("Identifying information for this calculation rule.")).toBeInTheDocument();
  });

  it("shows the Company ID caption", () => {
    render(
      <TabRuleInfo rule={seed} save={vi.fn()} status="idle" fieldErrors={{}} />,
    );
    expect(screen.getByText("Scopes the rule to a tenant / company.")).toBeInTheDocument();
  });
});

// ─── Blur / save ──────────────────────────────────────────────────────────────

describe("TabRuleInfo — blur calls save", () => {
  it("blurring companyId calls save with { companyId }", () => {
    const save = vi.fn();
    render(
      <TabRuleInfo rule={seed} save={save} status="idle" fieldErrors={{}} />,
    );

    const input = screen.getByTestId("input-company-id") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "CMP-999" } });
    fireEvent.blur(input);

    expect(save).toHaveBeenCalledWith({ companyId: "CMP-999" });
  });

  it("blurring name calls save with { name }", () => {
    const save = vi.fn();
    render(
      <TabRuleInfo rule={seed} save={save} status="idle" fieldErrors={{}} />,
    );

    const input = screen.getByTestId("input-name") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "New Name" } });
    fireEvent.blur(input);

    expect(save).toHaveBeenCalledWith({ name: "New Name" });
  });

  it("blurring description textarea calls save with { description }", () => {
    const save = vi.fn();
    render(
      <TabRuleInfo rule={seed} save={save} status="idle" fieldErrors={{}} />,
    );

    const ta = screen.getByTestId("input-description") as HTMLTextAreaElement;
    fireEvent.change(ta, { target: { value: "Updated desc" } });
    fireEvent.blur(ta);

    expect(save).toHaveBeenCalledWith({ description: "Updated desc" });
  });
});

// ─── Error display ────────────────────────────────────────────────────────────

describe("TabRuleInfo — error display", () => {
  it("renders companyId error next to the company id field", () => {
    render(
      <TabRuleInfo
        rule={seed}
        save={vi.fn()}
        status="error"
        fieldErrors={{ companyId: "Company ID is required." }}
      />,
    );
    expect(screen.getByTestId("error-company-id").textContent).toBe(
      "Company ID is required.",
    );
  });

  it("renders name error next to the name field", () => {
    render(
      <TabRuleInfo
        rule={seed}
        save={vi.fn()}
        status="error"
        fieldErrors={{ name: "Name is required." }}
      />,
    );
    expect(screen.getByTestId("error-name").textContent).toBe(
      "Name is required.",
    );
  });

  it("renders description error below the textarea", () => {
    render(
      <TabRuleInfo
        rule={seed}
        save={vi.fn()}
        status="error"
        fieldErrors={{ description: "Too long." }}
      />,
    );
    expect(screen.getByTestId("error-description").textContent).toBe("Too long.");
  });

  it("does not render error elements when fieldErrors is empty", () => {
    render(
      <TabRuleInfo rule={seed} save={vi.fn()} status="idle" fieldErrors={{}} />,
    );
    expect(screen.queryByTestId("error-company-id")).toBeNull();
    expect(screen.queryByTestId("error-name")).toBeNull();
    expect(screen.queryByTestId("error-description")).toBeNull();
  });

  it("renders errors for multiple fields simultaneously", () => {
    render(
      <TabRuleInfo
        rule={seed}
        save={vi.fn()}
        status="error"
        fieldErrors={{
          companyId: "Required.",
          name: "Required.",
          description: "Too long.",
        }}
      />,
    );
    expect(screen.getByTestId("error-company-id")).toBeInTheDocument();
    expect(screen.getByTestId("error-name")).toBeInTheDocument();
    expect(screen.getByTestId("error-description")).toBeInTheDocument();
  });
});

// ─── Edge cases ───────────────────────────────────────────────────────────────

describe("TabRuleInfo — edge cases", () => {
  it("renders without crashing when all rule fields are empty strings", () => {
    const empty: RuleDetailData = {
      ...seed,
      name: "",
      description: "",
      companyId: "",
    };
    render(
      <TabRuleInfo rule={empty} save={vi.fn()} status="idle" fieldErrors={{}} />,
    );
    expect(screen.getByTestId("tab-rule-info")).toBeInTheDocument();
  });

  it("calls save with the current value even when input is unchanged", () => {
    const save = vi.fn();
    render(
      <TabRuleInfo rule={seed} save={save} status="idle" fieldErrors={{}} />,
    );
    // Blur immediately without changing value.
    fireEvent.blur(screen.getByTestId("input-name"));
    expect(save).toHaveBeenCalledWith({ name: seed.name });
  });

  it("renders unicode characters in field values", () => {
    const unicode: RuleDetailData = {
      ...seed,
      name: "القاعدة ١",
      description: "وصف الحساب",
      companyId: "شركة-001",
    };
    render(
      <TabRuleInfo rule={unicode} save={vi.fn()} status="idle" fieldErrors={{}} />,
    );
    expect(
      (screen.getByTestId("input-name") as HTMLInputElement).value,
    ).toBe("القاعدة ١");
  });
});
