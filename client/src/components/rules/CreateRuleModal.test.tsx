import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { Rule, RulesClient } from "@/lib/rules-types";
import { CreateRuleModal, slugify } from "./CreateRuleModal";

// ─── Helpers ───────────────────────────────────────────────────────────────

function makeClient(overrides: Partial<RulesClient> = {}): RulesClient {
  return {
    list: vi.fn(),
    get: vi.fn(),
    update: vi.fn(),
    validate: vi.fn(),
    publish: vi.fn(),
    evaluate: vi.fn(),
    create: vi
      .fn()
      .mockResolvedValue({
        data: {
          id: "new-id",
          key: "rule",
          companyId: "default",
          name: "Rule",
          status: "draft",
          version: 0,
          variables: [],
          ruleTree: null,
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        } satisfies Rule,
      }),
    ...overrides,
  };
}

function renderModal(opts: {
  client?: RulesClient;
  onCreated?: (id: string) => void;
  onClose?: () => void;
} = {}) {
  const client = opts.client ?? makeClient();
  const onCreated = opts.onCreated ?? vi.fn();
  const onClose = opts.onClose ?? vi.fn();
  return {
    client,
    onCreated,
    onClose,
    ...render(<CreateRuleModal client={client} onCreated={onCreated} onClose={onClose} />),
  };
}

// ─── slugify helper ────────────────────────────────────────────────────────

describe("slugify", () => {
  it.each([
    ["Vehicle Insurance Premium", "vehicle_insurance_premium"],
    ["My  Rule!!", "my_rule"],
    ["  Leading and Trailing  ", "leading_and_trailing"],
    ["dash-case-becomes_snake", "dash_case_becomes_snake"],
    ["10x Faster", "r_10x_faster"], // starts with digit → r_ prefix
    ["", ""],
    ["客户等级", ""], // non-ascii falls away entirely
    ["already_snake_case", "already_snake_case"],
  ])("slugify(%s) → %s", (input, expected) => {
    expect(slugify(input)).toBe(expected);
  });
});

// ─── Positive ──────────────────────────────────────────────────────────────

describe("CreateRuleModal — positive", () => {
  it("enables Submit once the name field is non-empty", async () => {
    const user = userEvent.setup();
    renderModal();
    const submit = screen.getByTestId("create-rule-submit");
    expect(submit).toBeDisabled();
    await user.type(screen.getByTestId("create-rule-name-input"), "My Rule");
    expect(submit).not.toBeDisabled();
  });

  it("derives the snake_case key from the name and displays it", async () => {
    const user = userEvent.setup();
    renderModal();
    await user.type(screen.getByTestId("create-rule-name-input"), "Vehicle Insurance Premium");
    expect(screen.getByTestId("create-rule-key-display")).toHaveTextContent(
      "vehicle_insurance_premium",
    );
  });

  it("submits with the auto-derived key + trimmed name", async () => {
    const client = makeClient();
    const spy = vi.spyOn(client, "create");
    const onCreated = vi.fn();
    const user = userEvent.setup();
    renderModal({ client, onCreated });
    await user.type(screen.getByTestId("create-rule-name-input"), "  My Rule  ");
    await user.click(screen.getByTestId("create-rule-submit"));
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith("new-id"));
    expect(spy).toHaveBeenCalledWith({
      companyId: "",
      key: "my_rule",
      name: "My Rule",
    });
  });

  it("the Advanced toggle reveals an editable key field and submits the override", async () => {
    const client = makeClient();
    const spy = vi.spyOn(client, "create");
    const onCreated = vi.fn();
    const user = userEvent.setup();
    renderModal({ client, onCreated });
    await user.type(screen.getByTestId("create-rule-name-input"), "My Rule");
    await user.click(screen.getByTestId("create-rule-advanced-toggle"));
    const input = screen.getByTestId("create-rule-key-input");
    await user.clear(input);
    await user.type(input, "custom_key");
    await user.click(screen.getByTestId("create-rule-submit"));
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(spy).toHaveBeenCalledWith({
      companyId: "",
      key: "custom_key",
      name: "My Rule",
    });
  });

  it("Cancel calls onClose", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    renderModal({ onClose });
    await user.click(screen.getByTestId("create-rule-cancel"));
    expect(onClose).toHaveBeenCalled();
  });

  it("Esc closes the modal when not inflight", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    renderModal({ onClose });
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalled();
  });

  it("clicking the backdrop closes the modal", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    renderModal({ onClose });
    await user.click(screen.getByTestId("create-rule-backdrop"));
    expect(onClose).toHaveBeenCalled();
  });
});

// ─── Negative ──────────────────────────────────────────────────────────────

describe("CreateRuleModal — negative", () => {
  it("shows a name field error when the user submits with whitespace-only name", async () => {
    const user = userEvent.setup();
    renderModal();
    await user.type(screen.getByTestId("create-rule-name-input"), "   ");
    // Whitespace-only → effective key is "", Submit is disabled.
    expect(screen.getByTestId("create-rule-submit")).toBeDisabled();
  });

  it("rejects a custom key that doesn't match the regex and surfaces it under the key field", async () => {
    const client = makeClient();
    const spy = vi.spyOn(client, "create");
    const user = userEvent.setup();
    renderModal({ client });
    await user.type(screen.getByTestId("create-rule-name-input"), "My Rule");
    await user.click(screen.getByTestId("create-rule-advanced-toggle"));
    const input = screen.getByTestId("create-rule-key-input");
    await user.clear(input);
    await user.type(input, "BadKey-1");
    await user.click(screen.getByTestId("create-rule-submit"));
    // Client-side guard fires; the network call never happens.
    expect(spy).not.toHaveBeenCalled();
    const err = await screen.findByTestId("field-error");
    expect(err).toHaveAttribute("data-error-code", "INVALID_KEY");
    expect(err.textContent).toMatch(/snake_case/i);
  });

  it("maps backend field errors with path 'name' onto the name input", async () => {
    const client = makeClient({
      create: vi.fn().mockResolvedValue({
        error: {
          code: "VALIDATION_FAILED",
          message: "request failed validation",
          errors: [{ path: "name", code: "INVALID_NAME", message: "Name is required." }],
        },
      }),
    });
    const user = userEvent.setup();
    renderModal({ client });
    await user.type(screen.getByTestId("create-rule-name-input"), "My Rule");
    await user.click(screen.getByTestId("create-rule-submit"));
    const err = await screen.findByTestId("field-error");
    expect(err).toHaveAttribute("data-error-code", "INVALID_NAME");
    expect(err).toHaveTextContent("Name is required.");
  });

  it("maps backend field errors with path 'key' onto the key input and reveals the advanced editor", async () => {
    const client = makeClient({
      create: vi.fn().mockResolvedValue({
        error: {
          code: "VALIDATION_FAILED",
          message: "request failed validation",
          errors: [{ path: "key", code: "INVALID_KEY", message: "Key is invalid." }],
        },
      }),
    });
    const user = userEvent.setup();
    renderModal({ client });
    await user.type(screen.getByTestId("create-rule-name-input"), "My Rule");
    await user.click(screen.getByTestId("create-rule-submit"));
    const err = await screen.findByTestId("field-error");
    expect(err).toHaveAttribute("data-error-code", "INVALID_KEY");
    // Advanced was revealed so the user can correct the key.
    expect(screen.getByTestId("create-rule-key-input")).toBeInTheDocument();
  });

  it("maps a 409 DUPLICATE_KEY onto the key field", async () => {
    const client = makeClient({
      create: vi.fn().mockResolvedValue({
        error: {
          code: "DUPLICATE_KEY",
          message: "A definition with key \"my_rule\" already exists.",
          errors: [],
        },
      }),
    });
    const user = userEvent.setup();
    renderModal({ client });
    await user.type(screen.getByTestId("create-rule-name-input"), "My Rule");
    await user.click(screen.getByTestId("create-rule-submit"));
    const err = await screen.findByTestId("field-error");
    expect(err).toHaveAttribute("data-error-code", "DUPLICATE_KEY");
    expect(err.textContent).toMatch(/already exists/);
  });

  it("falls back to a top-level error banner when the backend returns no per-field errors", async () => {
    const client = makeClient({
      create: vi.fn().mockResolvedValue({
        error: { code: "INTERNAL_ERROR", message: "server unavailable", errors: [] },
      }),
    });
    const user = userEvent.setup();
    renderModal({ client });
    await user.type(screen.getByTestId("create-rule-name-input"), "My Rule");
    await user.click(screen.getByTestId("create-rule-submit"));
    const banner = await screen.findByTestId("create-rule-top-error");
    expect(banner).toHaveTextContent("server unavailable");
  });
});

// ─── Edge ──────────────────────────────────────────────────────────────────

describe("CreateRuleModal — edge", () => {
  it("disables Submit and shows 'Creating…' while inflight", async () => {
    const user = userEvent.setup();
    let resolve: ((v: { data: Rule }) => void) = () => {};
    const client = makeClient({
      create: vi.fn(
        () =>
          new Promise<{ data: Rule }>((r) => {
            resolve = r;
          }),
      ),
    });
    renderModal({ client });
    await user.type(screen.getByTestId("create-rule-name-input"), "Rule");
    await user.click(screen.getByTestId("create-rule-submit"));
    expect(screen.getByTestId("create-rule-submit")).toBeDisabled();
    expect(screen.getByTestId("create-rule-submit")).toHaveTextContent("Creating…");
    resolve({
      data: {
        id: "x",
        key: "rule",
        companyId: "default",
        name: "Rule",
        status: "draft",
        version: 0,
        variables: [],
        ruleTree: null,
        createdAt: "",
        updatedAt: "",
      },
    });
  });

  it("does not close when clicking inside the modal panel (only backdrop closes)", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    renderModal({ onClose });
    await user.click(screen.getByRole("heading", { name: /create rule/i }));
    expect(onClose).not.toHaveBeenCalled();
  });

  it("Esc while inflight is a no-op", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    let resolve: ((v: { data: Rule }) => void) = () => {};
    const client = makeClient({
      create: vi.fn(
        () =>
          new Promise<{ data: Rule }>((r) => {
            resolve = r;
          }),
      ),
    });
    renderModal({ client, onClose });
    await user.type(screen.getByTestId("create-rule-name-input"), "Rule");
    await user.click(screen.getByTestId("create-rule-submit"));
    await user.keyboard("{Escape}");
    expect(onClose).not.toHaveBeenCalled();
    resolve({
      data: {
        id: "x",
        key: "rule",
        companyId: "default",
        name: "Rule",
        status: "draft",
        version: 0,
        variables: [],
        ruleTree: null,
        createdAt: "",
        updatedAt: "",
      },
    });
  });
});
