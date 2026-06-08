import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { Rule } from "@/lib/rules-types";
import { RulesTable } from "./RulesTable";

// ─── Fixtures ──────────────────────────────────────────────────────────────

function makeRule(overrides: Partial<Rule> = {}): Rule {
  return {
    id: "rule-1",
    key: "salary_calc",
    companyId: "company-a",
    name: "Salary Calc",
    status: "draft",
    version: 0,
    variables: [],
    ruleTree: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

const three: Rule[] = [
  makeRule({ id: "r1", companyId: "company-a", name: "Alpha Rule" }),
  makeRule({ id: "r2", companyId: "company-b", name: "Beta Rule" }),
  makeRule({ id: "r3", companyId: "company-c", name: "Gamma Rule" }),
];

function renderTable(
  rules: Rule[],
  opts: { sortField?: "companyId" | "name"; sortDir?: "asc" | "desc"; onEdit?: (id: string) => void; onSort?: (f: "companyId" | "name") => void } = {},
) {
  const onEdit = opts.onEdit ?? vi.fn();
  const onSort = opts.onSort ?? vi.fn();
  return render(
    <RulesTable
      rules={rules}
      onEdit={onEdit}
      sortField={opts.sortField ?? "companyId"}
      sortDir={opts.sortDir ?? "asc"}
      onSort={onSort}
    />,
  );
}

// ─── Positive tests ────────────────────────────────────────────────────────

describe("RulesTable — positive", () => {
  it("renders one row per rule with correct company + name cells", () => {
    renderTable(three);
    for (const rule of three) {
      expect(screen.getByTestId(`rule-row-${rule.id}`)).toBeInTheDocument();
      expect(screen.getByTestId(`rule-company-${rule.id}`)).toHaveTextContent(rule.companyId);
      expect(screen.getByTestId(`rule-name-${rule.id}`)).toHaveTextContent(rule.name);
    }
  });

  it("calls onEdit with the correct id when Edit is clicked", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    renderTable(three, { onEdit });
    await user.click(screen.getByTestId("rule-edit-r2"));
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onEdit).toHaveBeenCalledWith("r2");
  });

  it("renders column headers Company ID, Rule Name, Action", () => {
    renderTable(three);
    expect(screen.getByTestId("sort-companyId")).toHaveTextContent(/Company ID/i);
    expect(screen.getByTestId("sort-name")).toHaveTextContent(/Rule Name/i);
    // Action header has no sort button.
    const ths = screen.getAllByRole("columnheader");
    expect(ths[2]).toHaveTextContent("Action");
  });

  it("calls onSort with 'companyId' when the Company ID header is clicked", async () => {
    const user = userEvent.setup();
    const onSort = vi.fn();
    renderTable(three, { onSort });
    await user.click(screen.getByTestId("sort-companyId"));
    expect(onSort).toHaveBeenCalledWith("companyId");
  });

  it("calls onSort with 'name' when the Rule Name header is clicked", async () => {
    const user = userEvent.setup();
    const onSort = vi.fn();
    renderTable(three, { onSort });
    await user.click(screen.getByTestId("sort-name"));
    expect(onSort).toHaveBeenCalledWith("name");
  });

  it("shows ▲ on the active companyId asc header", () => {
    renderTable(three, { sortField: "companyId", sortDir: "asc" });
    expect(screen.getByTestId("sort-companyId").textContent).toContain("▲");
  });

  it("shows ▼ on the active companyId desc header", () => {
    renderTable(three, { sortField: "companyId", sortDir: "desc" });
    expect(screen.getByTestId("sort-companyId").textContent).toContain("▼");
  });

  it("shows ▲ on the active name asc header", () => {
    renderTable(three, { sortField: "name", sortDir: "asc" });
    expect(screen.getByTestId("sort-name").textContent).toContain("▲");
  });

  it("shows ▼ on the active name desc header", () => {
    renderTable(three, { sortField: "name", sortDir: "desc" });
    expect(screen.getByTestId("sort-name").textContent).toContain("▼");
  });

  it("sets aria-sort=ascending on the active sorted column (asc)", () => {
    renderTable(three, { sortField: "companyId", sortDir: "asc" });
    const ths = screen.getAllByRole("columnheader");
    expect(ths[0]).toHaveAttribute("aria-sort", "ascending");
    expect(ths[1]).toHaveAttribute("aria-sort", "none");
  });

  it("sets aria-sort=descending on the active sorted column (desc)", () => {
    renderTable(three, { sortField: "name", sortDir: "desc" });
    const ths = screen.getAllByRole("columnheader");
    expect(ths[0]).toHaveAttribute("aria-sort", "none");
    expect(ths[1]).toHaveAttribute("aria-sort", "descending");
  });
});

// ─── Negative tests ────────────────────────────────────────────────────────

describe("RulesTable — negative", () => {
  it("renders an empty tbody when rules array is empty", () => {
    renderTable([]);
    const table = screen.getByTestId("rules-table");
    const tbody = within(table).getAllByRole("rowgroup")[1]; // tbody is the second rowgroup
    expect(tbody.children).toHaveLength(0);
  });
});

// ─── Edge tests ────────────────────────────────────────────────────────────

describe("RulesTable — edge", () => {
  it("renders 100 rows without crashing", () => {
    const many = Array.from({ length: 100 }, (_, i) =>
      makeRule({ id: `rule-${i}`, companyId: `company-${i}`, name: `Rule ${i}` }),
    );
    renderTable(many);
    expect(screen.getAllByRole("row")).toHaveLength(101); // 100 data rows + 1 header row
  });

  it("renders Unicode in name and companyId without escaping", () => {
    const unicodeRule = makeRule({
      id: "unicode-1",
      companyId: "شركة-أ",
      name: "قاعدة الراتب",
    });
    renderTable([unicodeRule]);
    expect(screen.getByTestId("rule-company-unicode-1")).toHaveTextContent("شركة-أ");
    expect(screen.getByTestId("rule-name-unicode-1")).toHaveTextContent("قاعدة الراتب");
  });

  it("aria-sort reflects 'none' on inactive column", () => {
    renderTable(three, { sortField: "companyId", sortDir: "asc" });
    const ths = screen.getAllByRole("columnheader");
    // companyId column is active; name column must be 'none'.
    expect(ths[1]).toHaveAttribute("aria-sort", "none");
  });

  it("sort is stable: rules with equal field value preserve insertion order", () => {
    // Both rules have the same companyId — they should appear in original order.
    const sameCompany: Rule[] = [
      makeRule({ id: "r1", companyId: "acme", name: "Z Rule" }),
      makeRule({ id: "r2", companyId: "acme", name: "A Rule" }),
    ];
    renderTable(sameCompany, { sortField: "companyId", sortDir: "asc" });
    const rows = screen.getAllByRole("row").slice(1); // strip header
    expect(rows[0]).toHaveAttribute("data-testid", "rule-row-r1");
    expect(rows[1]).toHaveAttribute("data-testid", "rule-row-r2");
  });

  it("all Edit buttons are keyboard-accessible (role=button)", () => {
    renderTable(three);
    const editBtns = screen.getAllByTestId(/^rule-edit-/);
    for (const btn of editBtns) {
      expect(btn.tagName).toBe("BUTTON");
    }
  });
});
