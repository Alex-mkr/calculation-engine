// Tests for the Case Types list page.
// The caseTypesClient module is mocked so tests run without a backend.

import { describe, expect, it, vi, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { CaseType, CaseTypesClient } from "@/lib/case-types-client";
import CaseTypesPage from "./page";

// ── Mock caseTypesClient ──────────────────────────────────────────────────────
// vi.hoisted runs before vi.mock so we can reference the mock fns in the factory.

const { mockList, mockCreate, mockDelete } = vi.hoisted(() => ({
  mockList: vi.fn(),
  mockCreate: vi.fn(),
  mockDelete: vi.fn(),
}));

vi.mock("@/lib/case-types-client", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/case-types-client")>();
  return {
    ...original,
    caseTypesClient: {
      list: mockList,
      get: vi.fn(),
      create: mockCreate,
      update: vi.fn(),
      delete: mockDelete,
    } satisfies CaseTypesClient,
  };
});

// ── next/link stub ────────────────────────────────────────────────────────────

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));

// ── Sample data ───────────────────────────────────────────────────────────────

const SAMPLE: CaseType[] = [
  { id: "ct-1", key: "standard_policy", name: "Standard Policy", values: [], createdAt: "2026-01-01T00:00:00Z" },
  {
    id: "ct-2", key: "premium_policy", name: "Premium Policy",
    values: [{ varKey: "discount", valueType: "float", value: 0.2 }],
    createdAt: "2026-01-02T00:00:00Z",
  },
];

afterEach(() => {
  vi.clearAllMocks();
});

// ── Loading state ─────────────────────────────────────────────────────────────

describe("CaseTypesPage — loading", () => {
  it("shows loading indicator while fetching", () => {
    // Never resolve
    mockList.mockReturnValue(new Promise(() => {}));
    render(<CaseTypesPage />);
    expect(screen.getByTestId("case-types-loading")).toBeInTheDocument();
  });
});

// ── Empty state ───────────────────────────────────────────────────────────────

describe("CaseTypesPage — empty state", () => {
  it("shows empty state when no case types exist", async () => {
    mockList.mockResolvedValue({ data: { caseTypes: [] } });
    render(<CaseTypesPage />);
    await waitFor(() => expect(screen.getByTestId("case-types-empty")).toBeInTheDocument());
  });
});

// ── List rendering ────────────────────────────────────────────────────────────

describe("CaseTypesPage — list", () => {
  it("renders one row per case type", async () => {
    mockList.mockResolvedValue({ data: { caseTypes: SAMPLE } });
    render(<CaseTypesPage />);

    await waitFor(() => expect(screen.getByTestId("case-type-row-standard_policy")).toBeInTheDocument());
    expect(screen.getByTestId("case-type-row-premium_policy")).toBeInTheDocument();
  });

  it("shows value count for each row", async () => {
    mockList.mockResolvedValue({ data: { caseTypes: SAMPLE } });
    render(<CaseTypesPage />);

    await waitFor(() => expect(screen.getByTestId("case-type-row-standard_policy")).toBeInTheDocument());
    const standardRow = screen.getByTestId("case-type-row-standard_policy");
    const premiumRow = screen.getByTestId("case-type-row-premium_policy");
    expect(standardRow).toHaveTextContent("0");
    expect(premiumRow).toHaveTextContent("1");
  });

  it("wires the edit link to /case-types/[id]", async () => {
    mockList.mockResolvedValue({ data: { caseTypes: SAMPLE } });
    render(<CaseTypesPage />);

    await waitFor(() => expect(screen.getByTestId("case-type-edit-standard_policy")).toBeInTheDocument());
    expect(screen.getByTestId("case-type-edit-standard_policy")).toHaveAttribute("href", "/case-types/ct-1");
  });
});

// ── Error state ───────────────────────────────────────────────────────────────

describe("CaseTypesPage — error", () => {
  it("shows error alert when list fails", async () => {
    mockList.mockResolvedValue({
      error: { code: "INTERNAL_ERROR", message: "backend exploded", errors: [] },
    });
    render(<CaseTypesPage />);

    await waitFor(() => expect(screen.getByTestId("error-alert")).toBeInTheDocument());
    expect(screen.getByTestId("error-alert")).toHaveTextContent("backend exploded");
  });
});

// ── Create flow ───────────────────────────────────────────────────────────────

describe("CaseTypesPage — create", () => {
  it("shows the create form when 'Add case type' is clicked", async () => {
    const user = userEvent.setup();
    mockList.mockResolvedValue({ data: { caseTypes: [] } });
    render(<CaseTypesPage />);

    await waitFor(() => expect(screen.getByTestId("case-type-add-btn")).toBeInTheDocument());
    await user.click(screen.getByTestId("case-type-add-btn"));
    expect(screen.getByTestId("case-type-create-form")).toBeInTheDocument();
  });

  it("Create button is disabled when key or name are empty", async () => {
    const user = userEvent.setup();
    mockList.mockResolvedValue({ data: { caseTypes: [] } });
    render(<CaseTypesPage />);

    await waitFor(() => expect(screen.getByTestId("case-type-add-btn")).toBeInTheDocument());
    await user.click(screen.getByTestId("case-type-add-btn"));
    expect(screen.getByTestId("case-type-create-submit")).toBeDisabled();
  });

  it("creates a case type and appends it to the list", async () => {
    const user = userEvent.setup();
    mockList.mockResolvedValue({ data: { caseTypes: [] } });
    const newCT: CaseType = { id: "ct-new", key: "new_ct", name: "New CT", values: [], createdAt: "2026-01-01T00:00:00Z" };
    mockCreate.mockResolvedValue({ data: newCT });

    render(<CaseTypesPage />);
    await waitFor(() => expect(screen.getByTestId("case-type-add-btn")).toBeInTheDocument());
    await user.click(screen.getByTestId("case-type-add-btn"));
    await user.type(screen.getByTestId("case-type-key-input"), "new_ct");
    await user.type(screen.getByTestId("case-type-name-input"), "New CT");
    await user.click(screen.getByTestId("case-type-create-submit"));

    await waitFor(() => expect(screen.getByTestId("case-type-row-new_ct")).toBeInTheDocument());
    expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ key: "new_ct", name: "New CT" }));
  });

  it("shows create error when the API call fails", async () => {
    const user = userEvent.setup();
    mockList.mockResolvedValue({ data: { caseTypes: [] } });
    mockCreate.mockResolvedValue({
      error: { code: "CONFLICT", message: "key already exists", errors: [] },
    });

    render(<CaseTypesPage />);
    await waitFor(() => expect(screen.getByTestId("case-type-add-btn")).toBeInTheDocument());
    await user.click(screen.getByTestId("case-type-add-btn"));
    await user.type(screen.getByTestId("case-type-key-input"), "dupe");
    await user.type(screen.getByTestId("case-type-name-input"), "Dupe");
    await user.click(screen.getByTestId("case-type-create-submit"));

    await waitFor(() => expect(screen.getByTestId("error-alert")).toBeInTheDocument());
    // Form stays open.
    expect(screen.getByTestId("case-type-create-form")).toBeInTheDocument();
  });
});

// ── Delete flow ───────────────────────────────────────────────────────────────

describe("CaseTypesPage — delete", () => {
  it("removes the row after successful delete", async () => {
    const user = userEvent.setup();
    mockList.mockResolvedValue({ data: { caseTypes: SAMPLE } });
    mockDelete.mockResolvedValue({ data: undefined });

    render(<CaseTypesPage />);
    await waitFor(() => expect(screen.getByTestId("case-type-row-standard_policy")).toBeInTheDocument());
    await user.click(screen.getByTestId("case-type-delete-standard_policy"));

    await waitFor(() =>
      expect(screen.queryByTestId("case-type-row-standard_policy")).toBeNull(),
    );
    expect(mockDelete).toHaveBeenCalledWith("ct-1");
  });

  it("shows 'Deleting…' and disables the button during delete", async () => {
    const user = userEvent.setup();
    mockList.mockResolvedValue({ data: { caseTypes: SAMPLE } });
    let resolve: (v: unknown) => void;
    mockDelete.mockReturnValue(new Promise((r) => { resolve = r; }));

    render(<CaseTypesPage />);
    await waitFor(() => expect(screen.getByTestId("case-type-delete-standard_policy")).toBeInTheDocument());
    const btn = screen.getByTestId("case-type-delete-standard_policy") as HTMLButtonElement;
    await user.click(btn);

    expect(btn).toBeDisabled();
    expect(btn).toHaveTextContent("Deleting…");

    // Resolve and let the row disappear.
    resolve!({ data: undefined });
    await waitFor(() => expect(screen.queryByTestId("case-type-row-standard_policy")).toBeNull());
  });

  it("shows delete error when API call fails", async () => {
    const user = userEvent.setup();
    mockList.mockResolvedValue({ data: { caseTypes: SAMPLE } });
    mockDelete.mockResolvedValue({
      error: { code: "IN_USE", message: "case type is in use", errors: [] },
    });

    render(<CaseTypesPage />);
    await waitFor(() => expect(screen.getByTestId("case-type-delete-standard_policy")).toBeInTheDocument());
    await user.click(screen.getByTestId("case-type-delete-standard_policy"));

    await waitFor(() => expect(screen.getByTestId("error-alert")).toBeInTheDocument());
    // Row should still be present.
    expect(screen.getByTestId("case-type-row-standard_policy")).toBeInTheDocument();
  });
});
