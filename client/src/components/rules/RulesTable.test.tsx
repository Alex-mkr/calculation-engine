// RulesTable unit tests — Vitest + React Testing Library.
//
// The DS bundle (window.MekariPixelDesignSystem_513218) is not available in
// jsdom, so we mock @/ds with lightweight shims that render plain HTML.
// next/navigation is mocked so useRouter doesn't blow up outside Next.js.

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import type { RuleSummary } from "./types";

// ─── Mocks ────────────────────────────────────────────────────────────────────

const mockPush = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

vi.mock("@/ds", () => ({
  Icon: ({ name }: { name: string }) => <span data-testid={`icon-${name}`} />,
  IconButton: ({
    children,
    onClick,
    ariaLabel,
    "data-testid": dtid,
  }: {
    children: React.ReactNode;
    onClick?: () => void;
    ariaLabel?: string;
    "data-testid"?: string;
  }) => (
    <button aria-label={ariaLabel} data-testid={dtid} onClick={onClick}>
      {children}
    </button>
  ),
  Tooltip: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  usePixelReady: () => true,
}));

// ─── Helpers ──────────────────────────────────────────────────────────────────

function rule(overrides: Partial<RuleSummary> = {}): RuleSummary {
  return {
    id: "r1",
    key: "test_rule",
    name: "Test Rule",
    description: "A description",
    companyId: "CMP-1001",
    createdAt: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

// Dynamic import after mocks are set up.
async function getTable() {
  const mod = await import("./RulesTable");
  return mod.RulesTable;
}

// ─── Empty list ───────────────────────────────────────────────────────────────

describe("RulesTable — empty list", () => {
  it("renders nothing when rules array is empty", async () => {
    const RulesTable = await getTable();
    const { container } = render(
      <RulesTable rules={[]} onOpen={vi.fn()} onDelete={vi.fn()} />,
    );
    // Only the header row is rendered (no data rows).
    expect(
      container.querySelectorAll('[data-testid^="rule-row-"]'),
    ).toHaveLength(0);
  });

  it("renders column headers in an empty state", async () => {
    const RulesTable = await getTable();
    render(<RulesTable rules={[]} onOpen={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.getByText("Company ID")).toBeInTheDocument();
    expect(screen.getByText("Rule name")).toBeInTheDocument();
    expect(screen.getByText("Description")).toBeInTheDocument();
    expect(screen.getByText("Action")).toBeInTheDocument();
  });
});

// ─── Single rule ──────────────────────────────────────────────────────────────

describe("RulesTable — single rule", () => {
  beforeEach(() => {
    mockPush.mockClear();
  });

  it("renders the rule name and companyId", async () => {
    const RulesTable = await getTable();
    render(
      <RulesTable rules={[rule()]} onOpen={vi.fn()} onDelete={vi.fn()} />,
    );
    expect(screen.getByText("Test Rule")).toBeInTheDocument();
    expect(screen.getByText("CMP-1001")).toBeInTheDocument();
  });

  it("renders the description text", async () => {
    const RulesTable = await getTable();
    render(
      <RulesTable rules={[rule()]} onOpen={vi.fn()} onDelete={vi.fn()} />,
    );
    expect(screen.getByText("A description")).toBeInTheDocument();
  });

  it("renders italic placeholder '—' when description is empty", async () => {
    const RulesTable = await getTable();
    render(
      <RulesTable
        rules={[rule({ description: "" })]}
        onOpen={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    // The description cell falls back to the em-dash placeholder.
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
  });

  it("clicking the row calls onOpen with the rule id", async () => {
    const RulesTable = await getTable();
    const onOpen = vi.fn();
    render(<RulesTable rules={[rule()]} onOpen={onOpen} onDelete={vi.fn()} />);
    fireEvent.click(screen.getByTestId("rule-row-r1"));
    expect(onOpen).toHaveBeenCalledWith("r1");
  });

  it("clicking the row pushes to /rules/{id}", async () => {
    const RulesTable = await getTable();
    render(
      <RulesTable rules={[rule()]} onOpen={vi.fn()} onDelete={vi.fn()} />,
    );
    fireEvent.click(screen.getByTestId("rule-row-r1"));
    expect(mockPush).toHaveBeenCalledWith("/rules/r1");
  });

  it("clicking the trash button calls onDelete with the rule", async () => {
    const RulesTable = await getTable();
    const onDelete = vi.fn();
    render(
      <RulesTable rules={[rule()]} onOpen={vi.fn()} onDelete={onDelete} />,
    );
    fireEvent.click(screen.getByTestId("delete-btn-r1"));
    expect(onDelete).toHaveBeenCalledWith(rule());
  });

  it("clicking the trash button does NOT call onOpen", async () => {
    const RulesTable = await getTable();
    const onOpen = vi.fn();
    render(<RulesTable rules={[rule()]} onOpen={onOpen} onDelete={vi.fn()} />);
    fireEvent.click(screen.getByTestId("delete-btn-r1"));
    // stopPropagation must prevent row click from firing.
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("clicking the trash button does NOT push the router", async () => {
    const RulesTable = await getTable();
    render(
      <RulesTable rules={[rule()]} onOpen={vi.fn()} onDelete={vi.fn()} />,
    );
    fireEvent.click(screen.getByTestId("delete-btn-r1"));
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("clicking the edit button pushes to /rules/{id}", async () => {
    const RulesTable = await getTable();
    render(
      <RulesTable rules={[rule()]} onOpen={vi.fn()} onDelete={vi.fn()} />,
    );
    fireEvent.click(screen.getByTestId("edit-btn-r1"));
    expect(mockPush).toHaveBeenCalledWith("/rules/r1");
  });
});

// ─── Multiple rules ───────────────────────────────────────────────────────────

describe("RulesTable — three rules", () => {
  const threeRules: RuleSummary[] = [
    rule({ id: "r1", name: "Alpha" }),
    rule({ id: "r2", name: "Beta", companyId: "CMP-2" }),
    rule({ id: "r3", name: "Gamma", description: "" }),
  ];

  it("renders a row for each rule", async () => {
    const RulesTable = await getTable();
    render(
      <RulesTable rules={threeRules} onOpen={vi.fn()} onDelete={vi.fn()} />,
    );
    expect(screen.getByText("Alpha")).toBeInTheDocument();
    expect(screen.getByText("Beta")).toBeInTheDocument();
    expect(screen.getByText("Gamma")).toBeInTheDocument();
  });

  it("clicking the second row calls onOpen with its id", async () => {
    const RulesTable = await getTable();
    const onOpen = vi.fn();
    render(
      <RulesTable rules={threeRules} onOpen={onOpen} onDelete={vi.fn()} />,
    );
    fireEvent.click(screen.getByTestId("rule-row-r2"));
    expect(onOpen).toHaveBeenCalledWith("r2");
  });

  it("deleting the third row calls onDelete with its rule object", async () => {
    const RulesTable = await getTable();
    const onDelete = vi.fn();
    render(
      <RulesTable rules={threeRules} onOpen={vi.fn()} onDelete={onDelete} />,
    );
    fireEvent.click(screen.getByTestId("delete-btn-r3"));
    expect(onDelete).toHaveBeenCalledWith(
      expect.objectContaining({ id: "r3" }),
    );
  });
});

// ─── Edge cases ───────────────────────────────────────────────────────────────

describe("RulesTable — edge cases", () => {
  it("renders companyId fallback '—' when companyId is empty", async () => {
    const RulesTable = await getTable();
    render(
      <RulesTable
        rules={[rule({ companyId: "" })]}
        onOpen={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    // At least one '—' should appear (companyId cell).
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
  });

  it("does not crash with a very long rule name", async () => {
    const RulesTable = await getTable();
    const longName = "A".repeat(300);
    render(
      <RulesTable
        rules={[rule({ name: longName })]}
        onOpen={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    expect(screen.getByText(longName)).toBeInTheDocument();
  });

  it("renders 10 rules without crashing", async () => {
    const RulesTable = await getTable();
    const manyRules = Array.from({ length: 10 }, (_, i) =>
      rule({ id: `r${i}`, name: `Rule ${i}`, key: `rule_${i}` }),
    );
    render(
      <RulesTable rules={manyRules} onOpen={vi.fn()} onDelete={vi.fn()} />,
    );
    expect(screen.getByText("Rule 0")).toBeInTheDocument();
    expect(screen.getByText("Rule 9")).toBeInTheDocument();
  });
});
