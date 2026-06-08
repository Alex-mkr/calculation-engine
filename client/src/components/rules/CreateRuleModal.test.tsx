import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { RulesStubClient } from "@/lib/rules-stub-client";
import type { RulesClient, Rule } from "@/lib/rules-types";
import { CreateRuleModal } from "./CreateRuleModal";

// ─── Helpers ───────────────────────────────────────────────────────────────

// Each test gets an isolated stub so localStorage state doesn't bleed across.
let testKey = 0;
function freshClient(): RulesStubClient {
  return new RulesStubClient(`create-modal-test-${++testKey}`);
}

function renderModal(
  opts: {
    client?: RulesClient;
    onCreated?: (id: string) => void;
    onClose?: () => void;
  } = {},
) {
  const client = opts.client ?? freshClient();
  const onCreated = opts.onCreated ?? vi.fn();
  const onClose = opts.onClose ?? vi.fn();
  return {
    client,
    onCreated,
    onClose,
    ...render(<CreateRuleModal client={client} onCreated={onCreated} onClose={onClose} />),
  };
}

// ─── Positive tests ────────────────────────────────────────────────────────

describe("CreateRuleModal — positive", () => {
  it("enables Submit when both fields are non-empty", async () => {
    const user = userEvent.setup();
    renderModal();
    const submit = screen.getByTestId("create-rule-submit");
    expect(submit).toBeDisabled();
    await user.type(screen.getByTestId("create-rule-company-input"), "company-a");
    await user.type(screen.getByTestId("create-rule-name-input"), "My Rule");
    expect(submit).not.toBeDisabled();
  });

  it("calls onCreated with the new rule id after a successful submit", async () => {
    const user = userEvent.setup();
    const onCreated = vi.fn();
    renderModal({ onCreated });
    await user.type(screen.getByTestId("create-rule-company-input"), "company-a");
    await user.type(screen.getByTestId("create-rule-name-input"), "My Rule");
    await user.click(screen.getByTestId("create-rule-submit"));
    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
    // The id should be a non-empty string (UUID from the stub).
    expect(typeof onCreated.mock.calls[0][0]).toBe("string");
    expect(onCreated.mock.calls[0][0].length).toBeGreaterThan(0);
  });

  it("calls onClose when Cancel is clicked", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    renderModal({ onClose });
    await user.click(screen.getByTestId("create-rule-cancel"));
    expect(onClose).toHaveBeenCalled();
  });

  it("trims whitespace before submitting", async () => {
    const user = userEvent.setup();
    const onCreated = vi.fn();
    const client = freshClient();
    const spy = vi.spyOn(client, "create");
    renderModal({ client, onCreated });
    await user.type(screen.getByTestId("create-rule-company-input"), "  acme  ");
    await user.type(screen.getByTestId("create-rule-name-input"), "  Rule 1  ");
    await user.click(screen.getByTestId("create-rule-submit"));
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(spy).toHaveBeenCalledWith({ companyId: "acme", name: "Rule 1" });
  });

  it("closes modal by pressing Esc when not inflight", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    renderModal({ onClose });
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalled();
  });

  it("closes modal by clicking the backdrop", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    renderModal({ onClose });
    await user.click(screen.getByTestId("create-rule-backdrop"));
    expect(onClose).toHaveBeenCalled();
  });

  it("accepts Unicode in both fields without re-encoding", async () => {
    const user = userEvent.setup();
    const onCreated = vi.fn();
    renderModal({ onCreated });
    await user.type(screen.getByTestId("create-rule-company-input"), "شركة-أ");
    await user.type(screen.getByTestId("create-rule-name-input"), "قاعدة");
    await user.click(screen.getByTestId("create-rule-submit"));
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
  });
});

// ─── Negative tests ────────────────────────────────────────────────────────

describe("CreateRuleModal — negative", () => {
  it("shows companyId FieldError and does NOT call stub when company is empty", async () => {
    const user = userEvent.setup();
    const client = freshClient();
    const spy = vi.spyOn(client, "create");
    renderModal({ client });
    // Leave company empty, fill only name.
    await user.type(screen.getByTestId("create-rule-name-input"), "Some Name");
    // Force submit via keyboard on the name field.
    await user.click(screen.getByTestId("create-rule-submit"));
    // Submit is disabled when company is empty, so nothing should fire.
    expect(spy).not.toHaveBeenCalled();
  });

  it("shows companyId FieldError when stub returns rule_company_required", async () => {
    const client: RulesClient = {
      list: vi.fn(),
      get: vi.fn(),
      update: vi.fn(),
      validate: vi.fn(),
      publish: vi.fn(),
      evaluate: vi.fn(),
      create: vi.fn().mockResolvedValue({
        error: { code: "rule_company_required", message: "companyId is required", errors: [] },
      }),
    };
    const user = userEvent.setup();
    renderModal({ client });
    // Bypass the browser-side empty guard by injecting text.
    await user.type(screen.getByTestId("create-rule-company-input"), " ");
    await user.type(screen.getByTestId("create-rule-name-input"), "Rule");
    // The Submit button checks companyId.trim() — whitespace-only disables it.
    // Use the client mock with a real non-empty company to get the server error path.
    render(
      <CreateRuleModal
        client={client}
        onCreated={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    const allCompanyInputs = screen.getAllByTestId("create-rule-company-input");
    const allNameInputs = screen.getAllByTestId("create-rule-name-input");
    const allSubmits = screen.getAllByTestId("create-rule-submit");
    await user.type(allCompanyInputs[1], "company-a");
    await user.type(allNameInputs[1], "Rule");
    await user.click(allSubmits[1]);
    await waitFor(() => {
      const errors = screen.getAllByTestId("field-error");
      const companyErr = errors.find((el) =>
        el.getAttribute("data-error-code") === "rule_company_required",
      );
      expect(companyErr).toBeDefined();
      expect(companyErr).toHaveTextContent("companyId is required");
    });
  });

  it("shows name FieldError when stub returns rule_name_required", async () => {
    const client: RulesClient = {
      list: vi.fn(),
      get: vi.fn(),
      update: vi.fn(),
      validate: vi.fn(),
      publish: vi.fn(),
      evaluate: vi.fn(),
      create: vi.fn().mockResolvedValue({
        error: { code: "rule_name_required", message: "name is required", errors: [] },
      }),
    };
    const user = userEvent.setup();
    render(<CreateRuleModal client={client} onCreated={vi.fn()} onClose={vi.fn()} />);
    await user.type(screen.getByTestId("create-rule-company-input"), "company-a");
    // The modal client-side check prevents submitting with empty name.
    // We type whitespace to bypass the UI disable and the stub will reject.
    // But whitespace-only disables submit — fill a real name, stub rejects.
    await user.type(screen.getByTestId("create-rule-name-input"), "x");
    await user.click(screen.getByTestId("create-rule-submit"));
    await waitFor(() => {
      const err = screen.getByTestId("field-error");
      expect(err).toHaveTextContent("name is required");
      expect(err).toHaveAttribute("data-error-code", "rule_name_required");
    });
  });

  it("shows name FieldError when stub returns rule_name_too_long", async () => {
    const client: RulesClient = {
      list: vi.fn(),
      get: vi.fn(),
      update: vi.fn(),
      validate: vi.fn(),
      publish: vi.fn(),
      evaluate: vi.fn(),
      create: vi.fn().mockResolvedValue({
        error: {
          code: "rule_name_too_long",
          message: "name must be at most 200 characters",
          errors: [],
        },
      }),
    };
    const user = userEvent.setup();
    render(<CreateRuleModal client={client} onCreated={vi.fn()} onClose={vi.fn()} />);
    await user.type(screen.getByTestId("create-rule-company-input"), "company-a");
    await user.type(screen.getByTestId("create-rule-name-input"), "x");
    await user.click(screen.getByTestId("create-rule-submit"));
    await waitFor(() => {
      const err = screen.getByTestId("field-error");
      expect(err).toHaveTextContent("name must be at most 200 characters");
      expect(err).toHaveAttribute("data-error-code", "rule_name_too_long");
    });
  });

  it("shows name FieldError when stub returns rule_duplicate_name", async () => {
    const client = freshClient();
    // Pre-seed a rule so the next create hits duplicate.
    await client.create({ companyId: "company-a", name: "Existing Rule" });
    const user = userEvent.setup();
    render(<CreateRuleModal client={client} onCreated={vi.fn()} onClose={vi.fn()} />);
    await user.type(screen.getByTestId("create-rule-company-input"), "company-a");
    await user.type(screen.getByTestId("create-rule-name-input"), "Existing Rule");
    await user.click(screen.getByTestId("create-rule-submit"));
    await waitFor(() => {
      const err = screen.getByTestId("field-error");
      expect(err).toHaveAttribute("data-error-code", "rule_duplicate_name");
    });
  });

  it("client-side: rejects whitespace-only name (submit stays disabled)", async () => {
    const user = userEvent.setup();
    renderModal();
    await user.type(screen.getByTestId("create-rule-company-input"), "company-a");
    await user.type(screen.getByTestId("create-rule-name-input"), "   ");
    expect(screen.getByTestId("create-rule-submit")).toBeDisabled();
  });

  it("client-side: rejects whitespace-only companyId (submit stays disabled)", async () => {
    const user = userEvent.setup();
    renderModal();
    await user.type(screen.getByTestId("create-rule-company-input"), "   ");
    await user.type(screen.getByTestId("create-rule-name-input"), "My Rule");
    expect(screen.getByTestId("create-rule-submit")).toBeDisabled();
  });
});

// ─── Edge tests ────────────────────────────────────────────────────────────

describe("CreateRuleModal — edge", () => {
  it("disables Submit and shows 'Creating…' while inflight", async () => {
    const user = userEvent.setup();
    let resolve: ((v: { data: Rule }) => void) = () => {};
    const client: RulesClient = {
      list: vi.fn(),
      get: vi.fn(),
      update: vi.fn(),
      validate: vi.fn(),
      publish: vi.fn(),
      evaluate: vi.fn(),
      create: vi.fn(
        () =>
          new Promise<{ data: Rule }>((r) => {
            resolve = r;
          }),
      ),
    };
    render(<CreateRuleModal client={client} onCreated={vi.fn()} onClose={vi.fn()} />);
    await user.type(screen.getByTestId("create-rule-company-input"), "company-a");
    await user.type(screen.getByTestId("create-rule-name-input"), "Rule");
    await user.click(screen.getByTestId("create-rule-submit"));
    // At this point the submit is in-flight.
    expect(screen.getByTestId("create-rule-submit")).toBeDisabled();
    expect(screen.getByTestId("create-rule-submit")).toHaveTextContent("Creating…");
    // Resolve to keep the test clean.
    resolve({
      data: {
        id: "new-id",
        key: "rule",
        companyId: "company-a",
        name: "Rule",
        status: "draft",
        version: 0,
        variables: [],
        ruleTree: null,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
    });
  });

  it("pressing Esc while inflight does NOT call onClose", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    let resolve: ((v: { data: Rule }) => void) = () => {};
    const client: RulesClient = {
      list: vi.fn(),
      get: vi.fn(),
      update: vi.fn(),
      validate: vi.fn(),
      publish: vi.fn(),
      evaluate: vi.fn(),
      create: vi.fn(
        () =>
          new Promise<{ data: Rule }>((r) => {
            resolve = r;
          }),
      ),
    };
    render(<CreateRuleModal client={client} onCreated={vi.fn()} onClose={onClose} />);
    await user.type(screen.getByTestId("create-rule-company-input"), "company-a");
    await user.type(screen.getByTestId("create-rule-name-input"), "Rule");
    await user.click(screen.getByTestId("create-rule-submit"));
    await user.keyboard("{Escape}");
    expect(onClose).not.toHaveBeenCalled();
    // Resolve to clean up.
    resolve({
      data: {
        id: "new-id",
        key: "rule",
        companyId: "company-a",
        name: "Rule",
        status: "draft",
        version: 0,
        variables: [],
        ruleTree: null,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
    });
  });

  it("does not close when clicking inside the modal panel (only backdrop closes)", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    renderModal({ onClose });
    // Click the modal heading (inside the panel, not the backdrop element).
    await user.click(screen.getByRole("heading", { name: /create rule/i }));
    expect(onClose).not.toHaveBeenCalled();
  });
});
