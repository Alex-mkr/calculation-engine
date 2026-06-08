import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { RulesStubClient } from "@/lib/rules-stub-client";
import type { RulesClient, Rule } from "@/lib/rules-types";
import RulesPage from "./page";

// ─── next/navigation mock ──────────────────────────────────────────────────

const mockPush = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

// ─── Helpers ───────────────────────────────────────────────────────────────

let testKey = 0;
function freshClient(): RulesStubClient {
  return new RulesStubClient(`page-test-${++testKey}`);
}

async function seedRules(client: RulesStubClient, seeds: { companyId: string; name: string }[]) {
  for (const s of seeds) {
    await client.create(s);
  }
}

// ─── Load on mount ─────────────────────────────────────────────────────────

describe("RulesPage — load on mount", () => {
  it("shows the loading indicator initially then renders rules", async () => {
    let resolveList!: (v: { data: { rules: Rule[] } }) => void;
    // A manually-controlled client lets us assert on the loading state before it resolves.
    const controlledClient: RulesClient = {
      list: vi.fn(
        () =>
          new Promise<{ data: { rules: Rule[] } }>((r) => {
            resolveList = r;
          }),
      ),
      get: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      validate: vi.fn(),
      publish: vi.fn(),
      evaluate: vi.fn(),
    };
    render(<RulesPage client={controlledClient} />);
    // The promise hasn't resolved yet, so loading is shown.
    expect(screen.getByTestId("rules-loading")).toBeInTheDocument();
    // Now resolve with two rules.
    resolveList({
      data: {
        rules: [
          {
            id: "r1", key: "rule_a", companyId: "acme", name: "Rule A", status: "draft",
            version: 0, variables: [], ruleTree: null,
            createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z",
          },
          {
            id: "r2", key: "rule_b", companyId: "corp", name: "Rule B", status: "draft",
            version: 0, variables: [], ruleTree: null,
            createdAt: "2026-01-02T00:00:00.000Z", updatedAt: "2026-01-02T00:00:00.000Z",
          },
        ],
      },
    });
    await waitFor(() => expect(screen.getByTestId("rules-table")).toBeInTheDocument());
    expect(screen.queryByTestId("rules-loading")).toBeNull();
  });

  it("renders a row for each rule after load", async () => {
    const client = freshClient();
    await seedRules(client, [
      { companyId: "acme", name: "Rule A" },
      { companyId: "corp", name: "Rule B" },
      { companyId: "corp", name: "Rule C" },
    ]);
    render(<RulesPage client={client} />);
    await waitFor(() => expect(screen.getAllByRole("row").length).toBeGreaterThan(1));
    // 3 data rows + 1 header = 4 rows total.
    expect(screen.getAllByRole("row")).toHaveLength(4);
  });

  it("shows ErrorAlert when the stub returns an error", async () => {
    const client: RulesClient = {
      list: vi.fn().mockResolvedValue({
        error: { code: "INTERNAL_ERROR", message: "storage exploded", errors: [] },
      }),
      get: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      validate: vi.fn(),
      publish: vi.fn(),
      evaluate: vi.fn(),
    };
    render(<RulesPage client={client} />);
    await waitFor(() =>
      expect(screen.getByTestId("error-alert")).toBeInTheDocument(),
    );
    expect(screen.getByTestId("error-alert")).toHaveTextContent("storage exploded");
  });

  it("shows the empty state when no rules exist", async () => {
    const client = freshClient();
    render(<RulesPage client={client} />);
    await waitFor(() => expect(screen.getByTestId("rules-empty")).toBeInTheDocument());
    expect(screen.queryByTestId("rules-table")).toBeNull();
  });
});

// ─── Create flow ───────────────────────────────────────────────────────────

describe("RulesPage — create flow", () => {
  it("opens the create modal when the Create rule button is clicked", async () => {
    const user = userEvent.setup();
    const client = freshClient();
    render(<RulesPage client={client} />);
    // Wait for load to finish.
    await waitFor(() => expect(screen.queryByTestId("rules-loading")).toBeNull());
    await user.click(screen.getByTestId("create-rule-btn"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("opens the create modal from the empty-state button", async () => {
    const user = userEvent.setup();
    const client = freshClient();
    render(<RulesPage client={client} />);
    await waitFor(() => expect(screen.getByTestId("rules-empty")).toBeInTheDocument());
    await user.click(screen.getByTestId("create-rule-empty-btn"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("closes the modal and refreshes table on successful create; navigates to /rules/<id>", async () => {
    const user = userEvent.setup();
    const client = freshClient();
    render(<RulesPage client={client} />);
    await waitFor(() => expect(screen.queryByTestId("rules-loading")).toBeNull());
    // Open create modal.
    await user.click(screen.getByTestId("create-rule-btn"));
    await user.type(screen.getByTestId("create-rule-company-input"), "acme");
    await user.type(screen.getByTestId("create-rule-name-input"), "New Rule");
    await user.click(screen.getByTestId("create-rule-submit"));
    // Modal should close.
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    // Table should now show the new rule.
    await waitFor(() => expect(screen.getByTestId("rules-table")).toBeInTheDocument());
    // Router.push should have been called with /rules/<id>.
    await waitFor(() =>
      expect(mockPush).toHaveBeenCalledWith(expect.stringMatching(/^\/rules\/.+/)),
    );
  });

  it("does not navigate if create fails", async () => {
    const user = userEvent.setup();
    const client: RulesClient = {
      list: vi.fn().mockResolvedValue({ data: { rules: [] } }),
      get: vi.fn(),
      update: vi.fn(),
      validate: vi.fn(),
      publish: vi.fn(),
      evaluate: vi.fn(),
      create: vi.fn().mockResolvedValue({
        error: { code: "rule_duplicate_name", message: "duplicate", errors: [] },
      }),
    };
    mockPush.mockClear();
    render(<RulesPage client={client} />);
    await waitFor(() => expect(screen.queryByTestId("rules-loading")).toBeNull());
    await user.click(screen.getByTestId("create-rule-btn"));
    await user.type(screen.getByTestId("create-rule-company-input"), "acme");
    await user.type(screen.getByTestId("create-rule-name-input"), "Dup");
    await user.click(screen.getByTestId("create-rule-submit"));
    await waitFor(() =>
      expect(screen.getByTestId("field-error")).toBeInTheDocument(),
    );
    expect(mockPush).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});

// ─── Search / filter ───────────────────────────────────────────────────────

describe("RulesPage — search filter", () => {
  async function setup() {
    const client = freshClient();
    await seedRules(client, [
      { companyId: "acme-corp", name: "Salary Calc" },
      { companyId: "beta-inc", name: "Bonus Rule" },
      { companyId: "acme-corp", name: "Vacation Policy" },
    ]);
    render(<RulesPage client={client} />);
    await waitFor(() => expect(screen.getByTestId("rules-table")).toBeInTheDocument());
    return userEvent.setup();
  }

  it("filters rules by companyId substring (case-insensitive)", async () => {
    const user = await setup();
    await user.type(screen.getByTestId("rules-search"), "beta");
    await waitFor(() => {
      const rows = screen.getAllByRole("row").slice(1); // strip header
      expect(rows).toHaveLength(1);
      expect(rows[0]).toHaveTextContent("beta-inc");
    });
  });

  it("filters rules by name substring (case-insensitive)", async () => {
    const user = await setup();
    await user.type(screen.getByTestId("rules-search"), "bonus");
    await waitFor(() => {
      const rows = screen.getAllByRole("row").slice(1);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toHaveTextContent("Bonus Rule");
    });
  });

  it("a query matching both companyId and name returns both rows", async () => {
    const user = await setup();
    // "acme" matches companyId of 2 rules.
    await user.type(screen.getByTestId("rules-search"), "acme");
    await waitFor(() => {
      const rows = screen.getAllByRole("row").slice(1);
      expect(rows).toHaveLength(2);
    });
  });

  it("shows rules-no-match block when search matches nothing", async () => {
    const user = await setup();
    await user.type(screen.getByTestId("rules-search"), "xyzzy-no-match");
    await waitFor(() =>
      expect(screen.getByTestId("rules-no-match")).toBeInTheDocument(),
    );
    expect(screen.queryByTestId("rules-table")).toBeNull();
  });

  it("restores all rows when search is cleared", async () => {
    const user = await setup();
    const searchInput = screen.getByTestId("rules-search");
    await user.type(searchInput, "acme");
    await waitFor(() => expect(screen.getAllByRole("row").slice(1)).toHaveLength(2));
    await user.clear(searchInput);
    await waitFor(() => expect(screen.getAllByRole("row").slice(1)).toHaveLength(3));
  });
});

// ─── Sort ──────────────────────────────────────────────────────────────────

describe("RulesPage — sort", () => {
  async function setup() {
    const client = freshClient();
    // Seed in a specific order to verify sorting changes the visual order.
    await seedRules(client, [
      { companyId: "beta", name: "Zebra" },
      { companyId: "alpha", name: "Mango" },
      { companyId: "gamma", name: "Apple" },
    ]);
    render(<RulesPage client={client} />);
    await waitFor(() => expect(screen.getByTestId("rules-table")).toBeInTheDocument());
    return userEvent.setup();
  }

  it("sorts by companyId asc — the initial default order", async () => {
    // Page initializes with sortField=companyId, sortDir=asc, so no click needed.
    await setup();
    const rows = screen.getAllByRole("row").slice(1);
    const firstCompany = within(rows[0]).getAllByRole("cell")[0].textContent;
    expect(firstCompany).toBe("alpha");
  });

  it("sorts by companyId desc after clicking Company ID header once (toggles from asc)", async () => {
    const user = await setup();
    // First click on the already-active companyId column toggles asc→desc.
    await user.click(screen.getByTestId("sort-companyId"));
    const rows = screen.getAllByRole("row").slice(1);
    const firstCompany = within(rows[0]).getAllByRole("cell")[0].textContent;
    expect(firstCompany).toBe("gamma");
  });

  it("sorts by name asc after clicking Rule Name header", async () => {
    const user = await setup();
    await user.click(screen.getByTestId("sort-name"));
    const rows = screen.getAllByRole("row").slice(1);
    const firstName = within(rows[0]).getAllByRole("cell")[1].textContent;
    expect(firstName).toBe("Apple");
  });

  it("sorts by name desc after clicking Rule Name header twice", async () => {
    const user = await setup();
    await user.click(screen.getByTestId("sort-name"));
    await user.click(screen.getByTestId("sort-name"));
    const rows = screen.getAllByRole("row").slice(1);
    const firstName = within(rows[0]).getAllByRole("cell")[1].textContent;
    expect(firstName).toBe("Zebra");
  });
});

// ─── Edit navigation ───────────────────────────────────────────────────────

describe("RulesPage — edit navigation", () => {
  it("calls router.push with /rules/<id> when Edit is clicked", async () => {
    const user = userEvent.setup();
    const client = freshClient();
    const created = await client.create({ companyId: "acme", name: "Test Rule" });
    const ruleId = (created as { data: Rule }).data.id;
    mockPush.mockClear();
    render(<RulesPage client={client} />);
    await waitFor(() => expect(screen.getByTestId("rules-table")).toBeInTheDocument());
    await user.click(screen.getByTestId(`rule-edit-${ruleId}`));
    expect(mockPush).toHaveBeenCalledWith(`/rules/${ruleId}`);
  });
});
