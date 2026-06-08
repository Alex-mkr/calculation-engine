// Tests for the Case Type detail/edit page.
// The caseTypesClient module is mocked so tests run without a backend.

import { describe, expect, it, vi, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { CaseType, CaseTypesClient } from "@/lib/case-types-client";
import { CaseTypeDetailInner } from "./page";

// ── Mock caseTypesClient ──────────────────────────────────────────────────────
// vi.hoisted runs before vi.mock so we can reference the mock fns in the factory.

const { mockGet, mockUpdate } = vi.hoisted(() => ({
  mockGet: vi.fn(),
  mockUpdate: vi.fn(),
}));

vi.mock("@/lib/case-types-client", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/case-types-client")>();
  return {
    ...original,
    caseTypesClient: {
      list: vi.fn(),
      get: mockGet,
      create: vi.fn(),
      update: mockUpdate,
      delete: vi.fn(),
    } satisfies CaseTypesClient,
  };
});

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeCaseType(overrides: Partial<CaseType> = {}): CaseType {
  return {
    id: "ct-1",
    key: "standard_policy",
    name: "Standard Policy",
    values: [],
    createdAt: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

afterEach(() => {
  vi.clearAllMocks();
});

// ── Loading ───────────────────────────────────────────────────────────────────

describe("CaseTypeDetailInner — loading", () => {
  it("shows loading indicator while fetching", () => {
    mockGet.mockReturnValue(new Promise(() => {}));
    render(<CaseTypeDetailInner id="ct-1" />);
    expect(screen.getByTestId("case-type-loading")).toBeInTheDocument();
  });
});

// ── Not found ─────────────────────────────────────────────────────────────────

describe("CaseTypeDetailInner — not found", () => {
  it("shows not-found message when the API returns NOT_FOUND", async () => {
    mockGet.mockResolvedValue({
      error: { code: "NOT_FOUND", message: "not found", errors: [] },
    });
    render(<CaseTypeDetailInner id="does-not-exist" />);
    await waitFor(() => expect(screen.getByTestId("case-type-not-found")).toBeInTheDocument());
    expect(screen.getByRole("link", { name: /back to case types/i })).toHaveAttribute("href", "/case-types");
  });
});

// ── Positive render ───────────────────────────────────────────────────────────

describe("CaseTypeDetailInner — positive render", () => {
  it("renders the detail page with name and key", async () => {
    const ct = makeCaseType({ name: "Standard Policy", key: "standard_policy" });
    mockGet.mockResolvedValue({ data: ct });
    render(<CaseTypeDetailInner id="ct-1" />);

    await waitFor(() => expect(screen.getByTestId("case-type-detail-page")).toBeInTheDocument());
    expect(screen.getByTestId("case-type-edit-name")).toHaveValue("Standard Policy");
  });

  it("renders existing values", async () => {
    const ct = makeCaseType({
      values: [
        { varKey: "discount", valueType: "float", value: 0.1 },
        { varKey: "label", valueType: "string", value: "std" },
      ],
    });
    mockGet.mockResolvedValue({ data: ct });
    render(<CaseTypeDetailInner id="ct-1" />);

    await waitFor(() => expect(screen.getByTestId("ct-value-row-0")).toBeInTheDocument());
    expect(screen.getByTestId("ct-value-row-1")).toBeInTheDocument();
    expect(screen.getByTestId("ct-value-key-0")).toHaveValue("discount");
    expect(screen.getByTestId("ct-value-type-0")).toHaveValue("float");
    expect(screen.getByTestId("ct-value-key-1")).toHaveValue("label");
    expect(screen.getByTestId("ct-value-type-1")).toHaveValue("string");
  });

  it("shows empty values message when no values", async () => {
    mockGet.mockResolvedValue({ data: makeCaseType({ values: [] }) });
    render(<CaseTypeDetailInner id="ct-1" />);

    await waitFor(() => expect(screen.getByTestId("ct-values-empty")).toBeInTheDocument());
  });

  it("Save and Discard buttons are disabled initially (not dirty)", async () => {
    mockGet.mockResolvedValue({ data: makeCaseType() });
    render(<CaseTypeDetailInner id="ct-1" />);

    await waitFor(() => expect(screen.getByTestId("case-type-save")).toBeInTheDocument());
    expect(screen.getByTestId("case-type-save")).toBeDisabled();
    expect(screen.getByTestId("case-type-discard")).toBeDisabled();
  });
});

// ── Dirty tracking ────────────────────────────────────────────────────────────

describe("CaseTypeDetailInner — dirty tracking", () => {
  it("enables Save after editing the name", async () => {
    const user = userEvent.setup();
    mockGet.mockResolvedValue({ data: makeCaseType() });
    render(<CaseTypeDetailInner id="ct-1" />);

    await waitFor(() => expect(screen.getByTestId("case-type-edit-name")).toBeInTheDocument());
    await user.type(screen.getByTestId("case-type-edit-name"), "X");
    expect(screen.getByTestId("case-type-save")).not.toBeDisabled();
  });

  it("enables Save after adding a value row", async () => {
    const user = userEvent.setup();
    mockGet.mockResolvedValue({ data: makeCaseType() });
    render(<CaseTypeDetailInner id="ct-1" />);

    await waitFor(() => expect(screen.getByTestId("ct-value-add")).toBeInTheDocument());
    await user.click(screen.getByTestId("ct-value-add"));
    expect(screen.getByTestId("case-type-save")).not.toBeDisabled();
  });

  it("Discard reverts changes and disables Save", async () => {
    const user = userEvent.setup();
    mockGet.mockResolvedValue({ data: makeCaseType({ name: "Original" }) });
    render(<CaseTypeDetailInner id="ct-1" />);

    await waitFor(() => expect(screen.getByTestId("case-type-edit-name")).toBeInTheDocument());
    await user.clear(screen.getByTestId("case-type-edit-name"));
    await user.type(screen.getByTestId("case-type-edit-name"), "Changed");
    expect(screen.getByTestId("case-type-save")).not.toBeDisabled();

    await user.click(screen.getByTestId("case-type-discard"));
    expect(screen.getByTestId("case-type-edit-name")).toHaveValue("Original");
    expect(screen.getByTestId("case-type-save")).toBeDisabled();
  });
});

// ── Save flow ─────────────────────────────────────────────────────────────────

describe("CaseTypeDetailInner — save", () => {
  it("calls caseTypesClient.update with id, name, and values", async () => {
    const user = userEvent.setup();
    const ct = makeCaseType({ name: "Old Name" });
    mockGet.mockResolvedValue({ data: ct });
    mockUpdate.mockResolvedValue({ data: { ...ct, name: "New Name" } });

    render(<CaseTypeDetailInner id="ct-1" />);
    await waitFor(() => expect(screen.getByTestId("case-type-edit-name")).toBeInTheDocument());

    await user.clear(screen.getByTestId("case-type-edit-name"));
    await user.type(screen.getByTestId("case-type-edit-name"), "New Name");
    await user.click(screen.getByTestId("case-type-save"));

    await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith(
      "ct-1",
      expect.objectContaining({ name: "New Name" }),
    ));
  });

  it("shows Saved flash after successful save", async () => {
    const user = userEvent.setup();
    const ct = makeCaseType();
    mockGet.mockResolvedValue({ data: ct });
    mockUpdate.mockResolvedValue({ data: ct });

    render(<CaseTypeDetailInner id="ct-1" />);
    await waitFor(() => expect(screen.getByTestId("case-type-edit-name")).toBeInTheDocument());
    await user.type(screen.getByTestId("case-type-edit-name"), "X");
    await user.click(screen.getByTestId("case-type-save"));

    await waitFor(() => expect(screen.getByTestId("case-type-saved-flash")).toBeInTheDocument());
  });

  it("disables Save after successful save (not dirty)", async () => {
    const user = userEvent.setup();
    const ct = makeCaseType();
    mockGet.mockResolvedValue({ data: ct });
    mockUpdate.mockResolvedValue({ data: ct });

    render(<CaseTypeDetailInner id="ct-1" />);
    await waitFor(() => expect(screen.getByTestId("case-type-edit-name")).toBeInTheDocument());
    await user.type(screen.getByTestId("case-type-edit-name"), "X");
    await user.click(screen.getByTestId("case-type-save"));

    await waitFor(() => expect(screen.getByTestId("case-type-save")).toBeDisabled());
  });

  it("shows error alert on save failure", async () => {
    const user = userEvent.setup();
    const ct = makeCaseType();
    mockGet.mockResolvedValue({ data: ct });
    mockUpdate.mockResolvedValue({
      error: { code: "INTERNAL_ERROR", message: "db exploded", errors: [] },
    });

    render(<CaseTypeDetailInner id="ct-1" />);
    await waitFor(() => expect(screen.getByTestId("case-type-edit-name")).toBeInTheDocument());
    await user.type(screen.getByTestId("case-type-edit-name"), "X");
    await user.click(screen.getByTestId("case-type-save"));

    await waitFor(() => expect(screen.getByTestId("error-alert")).toBeInTheDocument());
  });
});

// ── Value management ──────────────────────────────────────────────────────────

describe("CaseTypeDetailInner — value rows", () => {
  it("adds a value row when 'Add value' is clicked", async () => {
    const user = userEvent.setup();
    mockGet.mockResolvedValue({ data: makeCaseType() });
    render(<CaseTypeDetailInner id="ct-1" />);

    await waitFor(() => expect(screen.getByTestId("ct-value-add")).toBeInTheDocument());
    await user.click(screen.getByTestId("ct-value-add"));
    expect(screen.getByTestId("ct-value-row-0")).toBeInTheDocument();
  });

  it("removes a value row when Remove is clicked", async () => {
    const user = userEvent.setup();
    const ct = makeCaseType({
      values: [{ varKey: "x", valueType: "string", value: "v" }],
    });
    mockGet.mockResolvedValue({ data: ct });
    render(<CaseTypeDetailInner id="ct-1" />);

    await waitFor(() => expect(screen.getByTestId("ct-value-row-0")).toBeInTheDocument());
    await user.click(screen.getByTestId("ct-value-remove-0"));
    await waitFor(() => expect(screen.queryByTestId("ct-value-row-0")).toBeNull());
    expect(screen.getByTestId("ct-values-empty")).toBeInTheDocument();
  });

  it("float type row shows a number input", async () => {
    const ct = makeCaseType({
      values: [{ varKey: "rate", valueType: "float", value: 1.5 }],
    });
    mockGet.mockResolvedValue({ data: ct });
    render(<CaseTypeDetailInner id="ct-1" />);

    await waitFor(() => expect(screen.getByTestId("ct-value-value-0")).toBeInTheDocument());
    expect(screen.getByTestId("ct-value-value-0")).toHaveAttribute("type", "number");
  });

  it("string type row shows a text input", async () => {
    const ct = makeCaseType({
      values: [{ varKey: "label", valueType: "string", value: "foo" }],
    });
    mockGet.mockResolvedValue({ data: ct });
    render(<CaseTypeDetailInner id="ct-1" />);

    await waitFor(() => expect(screen.getByTestId("ct-value-value-0")).toBeInTheDocument());
    expect(screen.getByTestId("ct-value-value-0")).toHaveAttribute("type", "text");
  });
});

// ── Error state ───────────────────────────────────────────────────────────────

describe("CaseTypeDetailInner — error state", () => {
  it("shows error alert when get returns a server error", async () => {
    mockGet.mockResolvedValue({
      error: { code: "INTERNAL_ERROR", message: "server exploded", errors: [] },
    });
    render(<CaseTypeDetailInner id="ct-1" />);

    await waitFor(() => expect(screen.getByTestId("error-alert")).toBeInTheDocument());
  });
});
