// CreateRuleModal unit tests — Vitest + React Testing Library.
//
// The DS bundle is mocked (same pattern as RulesTable.test.tsx).
// api.definitions.create is mocked so the test never hits the network.

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import type { APIError } from "@/lib/api";

// ─── Mocks ────────────────────────────────────────────────────────────────────

vi.mock("@/ds", () => ({
  Button: ({
    children,
    onClick,
    disabled,
    "data-testid": dtid,
  }: {
    children: React.ReactNode;
    onClick?: () => void;
    disabled?: boolean;
    "data-testid"?: string;
  }) => (
    <button data-testid={dtid} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  ),
  Input: ({
    label,
    placeholder,
    value,
    onChange,
    "data-testid": dtid,
  }: {
    label?: string;
    placeholder?: string;
    value?: string;
    onChange?: React.ChangeEventHandler<HTMLInputElement>;
    "data-testid"?: string;
  }) => (
    <div>
      {label && <label>{label}</label>}
      <input
        data-testid={dtid}
        placeholder={placeholder}
        value={value}
        onChange={onChange}
      />
    </div>
  ),
  Banner: ({
    title,
    "data-testid": dtid,
  }: {
    title?: string;
    "data-testid"?: string;
  }) => <div data-testid={dtid ?? "banner"}>{title}</div>,
  IconButton: ({
    children,
    onClick,
    ariaLabel,
  }: {
    children: React.ReactNode;
    onClick?: () => void;
    ariaLabel?: string;
  }) => (
    <button aria-label={ariaLabel} onClick={onClick}>
      {children}
    </button>
  ),
  Icon: ({ name }: { name: string }) => <span data-testid={`icon-${name}`} />,
}));

vi.mock("@/lib/api", () => ({
  api: {
    definitions: {
      create: vi.fn(),
    },
  },
}));

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function getModal() {
  const mod = await import("./CreateRuleModal");
  return mod.CreateRuleModal;
}

// Fill required fields in the modal.
function fillForm({
  companyId = "CMP-TEST",
  key = "test_rule",
  name = "Test Rule",
} = {}) {
  fireEvent.change(screen.getByTestId("input-company-id"), {
    target: { value: companyId },
  });
  fireEvent.change(screen.getByTestId("input-key"), {
    target: { value: key },
  });
  fireEvent.change(screen.getByTestId("input-name"), {
    target: { value: name },
  });
}

// ─── Positive ─────────────────────────────────────────────────────────────────

describe("CreateRuleModal — happy submit", () => {
  let apiCreate: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    // Get the mock after all vi.mock() calls have run.
    const apiModule = await import("@/lib/api");
    apiCreate = vi.mocked(apiModule.api.definitions.create);
    apiCreate.mockResolvedValue({
      data: {
        id: "new-id",
        key: "test_rule",
        name: "Test Rule",
        description: "",
        companyId: "CMP-TEST",
        createdAt: "2026-01-01T00:00:00Z",
      },
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("calls api.definitions.create with the correct payload", async () => {
    const CreateRuleModal = await getModal();
    const onCreate = vi.fn();
    render(<CreateRuleModal onClose={vi.fn()} onCreate={onCreate} />);

    fillForm();
    fireEvent.click(screen.getByTestId("modal-submit-btn"));

    await waitFor(() => expect(apiCreate).toHaveBeenCalledOnce());
    expect(apiCreate).toHaveBeenCalledWith({
      key: "test_rule",
      name: "Test Rule",
      description: "",
      companyId: "CMP-TEST",
    });
  });

  it("calls onCreate with the new definition id on success", async () => {
    const CreateRuleModal = await getModal();
    const onCreate = vi.fn();
    render(<CreateRuleModal onClose={vi.fn()} onCreate={onCreate} />);

    fillForm();
    fireEvent.click(screen.getByTestId("modal-submit-btn"));

    await waitFor(() => expect(onCreate).toHaveBeenCalledWith("new-id"));
  });

  it("trims whitespace from companyId and name before submitting", async () => {
    const CreateRuleModal = await getModal();
    const onCreate = vi.fn();
    render(<CreateRuleModal onClose={vi.fn()} onCreate={onCreate} />);

    fillForm({ companyId: "  CMP-TEST  ", name: "  My Rule  " });
    fireEvent.click(screen.getByTestId("modal-submit-btn"));

    await waitFor(() => expect(apiCreate).toHaveBeenCalledOnce());
    const args = apiCreate.mock.calls[0][0];
    expect(args.companyId).toBe("CMP-TEST");
    expect(args.name).toBe("My Rule");
  });
});

// ─── Client-side validation ───────────────────────────────────────────────────

describe("CreateRuleModal — blank-field validation", () => {
  afterEach(() => vi.clearAllMocks());

  it("shows error and does NOT submit when companyId is blank", async () => {
    const CreateRuleModal = await getModal();
    const apiModule = await import("@/lib/api");
    const apiCreate = vi.mocked(apiModule.api.definitions.create);

    render(<CreateRuleModal onClose={vi.fn()} onCreate={vi.fn()} />);
    // Leave companyId blank, fill the rest.
    fillForm({ companyId: "" });
    fireEvent.click(screen.getByTestId("modal-submit-btn"));

    expect(screen.getByTestId("error-company-id")).toBeInTheDocument();
    expect(apiCreate).not.toHaveBeenCalled();
  });

  it("shows error and does NOT submit when name is blank", async () => {
    const CreateRuleModal = await getModal();
    const apiModule = await import("@/lib/api");
    const apiCreate = vi.mocked(apiModule.api.definitions.create);

    render(<CreateRuleModal onClose={vi.fn()} onCreate={vi.fn()} />);
    fillForm({ name: "" });
    fireEvent.click(screen.getByTestId("modal-submit-btn"));

    expect(screen.getByTestId("error-name")).toBeInTheDocument();
    expect(apiCreate).not.toHaveBeenCalled();
  });

  it("shows error and does NOT submit when key is blank", async () => {
    const CreateRuleModal = await getModal();
    const apiModule = await import("@/lib/api");
    const apiCreate = vi.mocked(apiModule.api.definitions.create);

    render(<CreateRuleModal onClose={vi.fn()} onCreate={vi.fn()} />);
    fillForm({ key: "" });
    fireEvent.click(screen.getByTestId("modal-submit-btn"));

    expect(screen.getByTestId("error-key")).toBeInTheDocument();
    expect(apiCreate).not.toHaveBeenCalled();
  });

  it("shows error when key fails the regex (uppercase)", async () => {
    const CreateRuleModal = await getModal();
    const apiModule = await import("@/lib/api");
    const apiCreate = vi.mocked(apiModule.api.definitions.create);

    render(<CreateRuleModal onClose={vi.fn()} onCreate={vi.fn()} />);
    fillForm({ key: "InvalidKey" });
    fireEvent.click(screen.getByTestId("modal-submit-btn"));

    expect(screen.getByTestId("error-key")).toBeInTheDocument();
    expect(apiCreate).not.toHaveBeenCalled();
  });

  it("shows error when key starts with a digit", async () => {
    const CreateRuleModal = await getModal();
    const apiModule = await import("@/lib/api");
    const apiCreate = vi.mocked(apiModule.api.definitions.create);

    render(<CreateRuleModal onClose={vi.fn()} onCreate={vi.fn()} />);
    fillForm({ key: "1bad_key" });
    fireEvent.click(screen.getByTestId("modal-submit-btn"));

    expect(screen.getByTestId("error-key")).toBeInTheDocument();
    expect(apiCreate).not.toHaveBeenCalled();
  });

  it("accepts a valid snake_case key", async () => {
    const CreateRuleModal = await getModal();
    const apiModule = await import("@/lib/api");
    const apiCreate = vi.mocked(apiModule.api.definitions.create);
    apiCreate.mockResolvedValue({
      data: {
        id: "x",
        key: "valid_key",
        name: "Rule",
        description: "",
        companyId: "C",
        createdAt: "",
      },
    });

    render(<CreateRuleModal onClose={vi.fn()} onCreate={vi.fn()} />);
    fillForm({ key: "valid_key_123" });
    fireEvent.click(screen.getByTestId("modal-submit-btn"));

    await waitFor(() => expect(apiCreate).toHaveBeenCalledOnce());
    expect(screen.queryByTestId("error-key")).toBeNull();
  });
});

// ─── Server 422 envelope ──────────────────────────────────────────────────────

describe("CreateRuleModal — backend 422 envelope", () => {
  afterEach(() => vi.clearAllMocks());

  it("renders the Banner with the top-level error message", async () => {
    const CreateRuleModal = await getModal();
    const apiModule = await import("@/lib/api");
    const apiCreate = vi.mocked(apiModule.api.definitions.create);

    const serverError: APIError = {
      code: "VALIDATION_FAILED",
      message: "Validation failed",
      errors: [{ path: "key", code: "DUPLICATE_KEY", message: "Key already exists." }],
    };
    apiCreate.mockResolvedValue({ error: serverError });

    render(<CreateRuleModal onClose={vi.fn()} onCreate={vi.fn()} />);
    fillForm();
    fireEvent.click(screen.getByTestId("modal-submit-btn"));

    await waitFor(() =>
      expect(screen.getByTestId("modal-error-banner")).toBeInTheDocument(),
    );
    expect(screen.getByTestId("modal-error-banner")).toHaveTextContent(
      "Validation failed",
    );
  });

  it("maps the key field error to the per-field error span", async () => {
    const CreateRuleModal = await getModal();
    const apiModule = await import("@/lib/api");
    const apiCreate = vi.mocked(apiModule.api.definitions.create);

    const serverError: APIError = {
      code: "VALIDATION_FAILED",
      message: "Validation failed",
      errors: [{ path: "key", code: "DUPLICATE_KEY", message: "Key already exists." }],
    };
    apiCreate.mockResolvedValue({ error: serverError });

    render(<CreateRuleModal onClose={vi.fn()} onCreate={vi.fn()} />);
    fillForm();
    fireEvent.click(screen.getByTestId("modal-submit-btn"));

    await waitFor(() =>
      expect(screen.getByTestId("error-key")).toBeInTheDocument(),
    );
    expect(screen.getByTestId("error-key")).toHaveTextContent(
      "Key already exists.",
    );
  });

  it("maps a companyId field error to its per-field span", async () => {
    const CreateRuleModal = await getModal();
    const apiModule = await import("@/lib/api");
    const apiCreate = vi.mocked(apiModule.api.definitions.create);

    const serverError: APIError = {
      code: "VALIDATION_FAILED",
      message: "Validation failed",
      errors: [
        { path: "companyId", code: "INVALID_VALUE", message: "Too long." },
      ],
    };
    apiCreate.mockResolvedValue({ error: serverError });

    render(<CreateRuleModal onClose={vi.fn()} onCreate={vi.fn()} />);
    fillForm();
    fireEvent.click(screen.getByTestId("modal-submit-btn"));

    await waitFor(() =>
      expect(screen.getByTestId("error-company-id")).toBeInTheDocument(),
    );
    expect(screen.getByTestId("error-company-id")).toHaveTextContent(
      "Too long.",
    );
  });

  it("surfaces a generic banner when the server returns no field errors", async () => {
    const CreateRuleModal = await getModal();
    const apiModule = await import("@/lib/api");
    const apiCreate = vi.mocked(apiModule.api.definitions.create);

    const serverError: APIError = {
      code: "INTERNAL_ERROR",
      message: "Internal server error",
      errors: [],
    };
    apiCreate.mockResolvedValue({ error: serverError });

    render(<CreateRuleModal onClose={vi.fn()} onCreate={vi.fn()} />);
    fillForm();
    fireEvent.click(screen.getByTestId("modal-submit-btn"));

    await waitFor(() =>
      expect(screen.getByTestId("modal-error-banner")).toBeInTheDocument(),
    );
  });
});

// ─── Edge cases ───────────────────────────────────────────────────────────────

describe("CreateRuleModal — edge cases", () => {
  afterEach(() => vi.clearAllMocks());

  it("renders without crashing when opened fresh", async () => {
    const CreateRuleModal = await getModal();
    render(<CreateRuleModal onClose={vi.fn()} onCreate={vi.fn()} />);
    expect(screen.getByTestId("modal-submit-btn")).toBeInTheDocument();
  });

  it("calls onClose when Cancel is clicked", async () => {
    const CreateRuleModal = await getModal();
    const onClose = vi.fn();
    render(<CreateRuleModal onClose={onClose} onCreate={vi.fn()} />);
    fireEvent.click(screen.getByText("Cancel"));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("clears field errors when a field is changed after submit failure", async () => {
    const CreateRuleModal = await getModal();
    const apiModule = await import("@/lib/api");
    const apiCreate = vi.mocked(apiModule.api.definitions.create);

    const serverError: APIError = {
      code: "VALIDATION_FAILED",
      message: "Validation failed",
      errors: [{ path: "key", code: "DUPLICATE_KEY", message: "Duplicate." }],
    };
    apiCreate.mockResolvedValue({ error: serverError });

    render(<CreateRuleModal onClose={vi.fn()} onCreate={vi.fn()} />);
    fillForm();
    fireEvent.click(screen.getByTestId("modal-submit-btn"));

    await waitFor(() =>
      expect(screen.getByTestId("error-key")).toBeInTheDocument(),
    );

    // Now change the key field — errors should clear.
    fireEvent.change(screen.getByTestId("input-key"), {
      target: { value: "new_key" },
    });
    expect(screen.queryByTestId("error-key")).toBeNull();
  });

  it("does not call onCreate when all fields are blank", async () => {
    const CreateRuleModal = await getModal();
    const apiModule = await import("@/lib/api");
    const apiCreate = vi.mocked(apiModule.api.definitions.create);
    const onCreate = vi.fn();

    render(<CreateRuleModal onClose={vi.fn()} onCreate={onCreate} />);
    fireEvent.click(screen.getByTestId("modal-submit-btn"));

    expect(onCreate).not.toHaveBeenCalled();
    expect(apiCreate).not.toHaveBeenCalled();
  });
});
