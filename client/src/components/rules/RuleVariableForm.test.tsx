// Tests for RuleVariableForm — the per-rule variable create/edit form.

import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { RuleVariable } from "@/lib/rules-types";
import { RuleVariableForm, KEY_RE } from "./RuleVariableForm";

const BASE_VAR: RuleVariable = {
  key: "tier",
  name: "Tier",
  type: "string",
  required: true,
  isEnum: false,
  options: [],
};

const ENUM_VAR: RuleVariable = {
  ...BASE_VAR,
  isEnum: true,
  options: [
    { key: "Premium", value: "premium" },
    { key: "Standard", value: "standard" },
  ],
};

function renderForm(
  initial?: RuleVariable,
  existingKeys: string[] = [],
  onSubmit = vi.fn().mockResolvedValue(null),
  onCancel = vi.fn(),
) {
  return render(
    <RuleVariableForm
      initial={initial}
      existingKeys={existingKeys}
      onSubmit={onSubmit}
      onCancel={onCancel}
    />,
  );
}

// ── KEY_RE unit tests ─────────────────────────────────────────────────────────

describe("KEY_RE", () => {
  it.each(["abc", "ABC", "_private", "a1", "a_b_c", "A0_z"])(
    "accepts %s",
    (key) => expect(KEY_RE.test(key)).toBe(true),
  );
  it.each(["1abc", "0a", "-abc", "a-b", "a.b", " a", "a b", ""])(
    "rejects %s",
    (key) => expect(KEY_RE.test(key)).toBe(false),
  );
});

// ── Create mode ───────────────────────────────────────────────────────────────

describe("RuleVariableForm — create mode", () => {
  it("submit button is disabled until key + name are non-empty", () => {
    renderForm();
    expect(screen.getByTestId("rule-variable-submit")).toBeDisabled();
  });

  it("submits valid payload to onSubmit", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(null);
    renderForm(undefined, [], onSubmit);

    await user.type(screen.getByTestId("rule-variable-key-input"), "income");
    await user.type(screen.getByTestId("rule-variable-name-input"), "Income");
    await user.click(screen.getByTestId("rule-variable-submit"));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      key: "income",
      name: "Income",
      type: "string",
      required: true,
      isEnum: false,
      options: [],
    });
  });

  it("trims whitespace from key and name on submit", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(null);
    renderForm(undefined, [], onSubmit);

    await user.type(screen.getByTestId("rule-variable-key-input"), "  income  ");
    await user.type(screen.getByTestId("rule-variable-name-input"), "  My Income  ");
    await user.click(screen.getByTestId("rule-variable-submit"));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ key: "income", name: "My Income" });
  });

  it("shows inline error for an invalid key", async () => {
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByTestId("rule-variable-key-input"), "1bad");
    await user.type(screen.getByTestId("rule-variable-name-input"), "Name");
    await user.click(screen.getByTestId("rule-variable-submit"));

    await waitFor(() => {
      const errs = screen.getAllByTestId("field-error");
      const keyErr = errs.find((e) => e.getAttribute("data-error-path") === "key");
      expect(keyErr).toBeDefined();
      expect(keyErr).toHaveTextContent(/must match/i);
    });
  });

  it("shows inline error for a duplicate key", async () => {
    const user = userEvent.setup();
    renderForm(undefined, ["existing_key"]);

    await user.type(screen.getByTestId("rule-variable-key-input"), "existing_key");
    await user.type(screen.getByTestId("rule-variable-name-input"), "Name");
    await user.click(screen.getByTestId("rule-variable-submit"));

    await waitFor(() => {
      const errs = screen.getAllByTestId("field-error");
      const keyErr = errs.find((e) => e.getAttribute("data-error-path") === "key");
      expect(keyErr).toBeDefined();
      expect(keyErr).toHaveTextContent(/already exists/i);
    });
  });

  it("disables submit when isEnum is on but no options exist", async () => {
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByTestId("rule-variable-key-input"), "choice");
    await user.type(screen.getByTestId("rule-variable-name-input"), "Choice");
    await user.click(screen.getByTestId("rule-variable-isenum-checkbox"));

    expect(screen.getByTestId("rule-variable-submit")).toBeDisabled();
    expect(screen.getByTestId("rule-enum-empty-hint")).toBeInTheDocument();
  });

  it("disables isEnum toggle when type is array_string", async () => {
    const user = userEvent.setup();
    renderForm();
    await user.selectOptions(screen.getByTestId("rule-variable-type-select"), "array_string");
    expect(screen.getByTestId("rule-variable-isenum-checkbox")).toBeDisabled();
  });

  it("switching type to array_string clears isEnum", async () => {
    const user = userEvent.setup();
    renderForm();
    await user.type(screen.getByTestId("rule-variable-key-input"), "tags");
    await user.type(screen.getByTestId("rule-variable-name-input"), "Tags");
    // Enable enum first.
    await user.click(screen.getByTestId("rule-variable-isenum-checkbox"));
    expect(screen.getByTestId("rule-variable-isenum-checkbox")).toBeChecked();
    // Switch to array_string — isEnum must be cleared.
    await user.selectOptions(screen.getByTestId("rule-variable-type-select"), "array_string");
    expect(screen.getByTestId("rule-variable-isenum-checkbox")).not.toBeChecked();
    expect(screen.getByTestId("rule-variable-isenum-checkbox")).toBeDisabled();
  });

  it("fires onCancel when Cancel is clicked", async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    renderForm(undefined, [], vi.fn().mockResolvedValue(null), onCancel);
    await user.click(screen.getByTestId("rule-variable-cancel"));
    expect(onCancel).toHaveBeenCalled();
  });

  it("enum with duplicate option values shows DUPLICATE_OPTION_VALUE error", async () => {
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByTestId("rule-variable-key-input"), "choice");
    await user.type(screen.getByTestId("rule-variable-name-input"), "Choice");
    await user.click(screen.getByTestId("rule-variable-isenum-checkbox"));
    await user.click(screen.getByTestId("options-add"));
    await user.click(screen.getByTestId("options-add"));
    await user.type(screen.getByTestId("option-key-0"), "A");
    await user.type(screen.getByTestId("option-key-1"), "B");
    await user.type(screen.getByTestId("option-value-0"), "same");
    await user.type(screen.getByTestId("option-value-1"), "same");
    await user.click(screen.getByTestId("rule-variable-submit"));

    // OptionsEditor renders per-option errors with data-testid="option-value-error-{i}"
    await waitFor(() => {
      const err0 = screen.queryByTestId("option-value-error-0");
      const err1 = screen.queryByTestId("option-value-error-1");
      // At least one of the two duplicate-value rows must be flagged.
      expect(err0 ?? err1).toBeTruthy();
      const flagged = err0 ?? err1;
      expect(flagged).toHaveAttribute("data-error-code", "DUPLICATE_OPTION_VALUE");
    });
  });

  it("enum with duplicate option keys shows DUPLICATE_OPTION_KEY error", async () => {
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByTestId("rule-variable-key-input"), "choice");
    await user.type(screen.getByTestId("rule-variable-name-input"), "Choice");
    await user.click(screen.getByTestId("rule-variable-isenum-checkbox"));
    await user.click(screen.getByTestId("options-add"));
    await user.click(screen.getByTestId("options-add"));
    await user.type(screen.getByTestId("option-key-0"), "DUP");
    await user.type(screen.getByTestId("option-key-1"), "DUP");
    await user.type(screen.getByTestId("option-value-0"), "x");
    await user.type(screen.getByTestId("option-value-1"), "y");
    await user.click(screen.getByTestId("rule-variable-submit"));

    // OptionsEditor renders per-option key errors with data-testid="option-key-error-{i}"
    await waitFor(() => {
      const err0 = screen.queryByTestId("option-key-error-0");
      const err1 = screen.queryByTestId("option-key-error-1");
      expect(err0 ?? err1).toBeTruthy();
      const flagged = err0 ?? err1;
      expect(flagged).toHaveAttribute("data-error-code", "DUPLICATE_OPTION_KEY");
    });
  });

  it("prevents double-submit while inflight", async () => {
    const user = userEvent.setup();
    let resolve: (v: null) => void = () => {};
    const onSubmit = vi.fn(() => new Promise<null>((r) => { resolve = r; }));
    renderForm(undefined, [], onSubmit);

    await user.type(screen.getByTestId("rule-variable-key-input"), "v");
    await user.type(screen.getByTestId("rule-variable-name-input"), "V");
    await user.click(screen.getByTestId("rule-variable-submit"));

    expect(onSubmit).toHaveBeenCalledOnce();
    expect(screen.getByTestId("rule-variable-submit")).toBeDisabled();
    expect(screen.getByTestId("rule-variable-submit")).toHaveTextContent("Saving…");

    resolve(null);
  });
});

// ── Edit mode ─────────────────────────────────────────────────────────────────

describe("RuleVariableForm — edit mode", () => {
  it("key field is disabled (immutable) in edit mode", () => {
    renderForm(BASE_VAR);
    expect(screen.getByTestId("rule-variable-key-input")).toBeDisabled();
  });

  it("type field is disabled (immutable) in edit mode", () => {
    renderForm(BASE_VAR);
    expect(screen.getByTestId("rule-variable-type-select")).toBeDisabled();
  });

  it("prefills all fields from the initial variable", () => {
    renderForm(ENUM_VAR);
    expect((screen.getByTestId("rule-variable-key-input") as HTMLInputElement).value).toBe("tier");
    expect((screen.getByTestId("rule-variable-name-input") as HTMLInputElement).value).toBe("Tier");
    expect(screen.getByTestId("option-row-0")).toBeInTheDocument();
    expect((screen.getByTestId("option-key-0") as HTMLInputElement).value).toBe("Premium");
  });

  it("submits updated name without changing key or type", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(null);
    renderForm(BASE_VAR, [], onSubmit);

    await user.clear(screen.getByTestId("rule-variable-name-input"));
    await user.type(screen.getByTestId("rule-variable-name-input"), "New Tier");
    await user.click(screen.getByTestId("rule-variable-submit"));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ key: "tier", name: "New Tier", type: "string" });
  });
});

// ── Edge cases ────────────────────────────────────────────────────────────────

describe("RuleVariableForm — edge cases", () => {
  it("key of length 200 chars is accepted (boundary)", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(null);
    renderForm(undefined, [], onSubmit);

    // 200 chars, starting with a letter.
    const longKey = "a" + "b".repeat(199);
    await user.type(screen.getByTestId("rule-variable-key-input"), longKey);
    await user.type(screen.getByTestId("rule-variable-name-input"), "Long");
    await user.click(screen.getByTestId("rule-variable-submit"));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    const submitted: RuleVariable = onSubmit.mock.calls[0][0];
    expect(submitted.key.length).toBe(200);
  });

  it("key with leading underscore is accepted", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(null);
    renderForm(undefined, [], onSubmit);

    await user.type(screen.getByTestId("rule-variable-key-input"), "_internal");
    await user.type(screen.getByTestId("rule-variable-name-input"), "Internal");
    await user.click(screen.getByTestId("rule-variable-submit"));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ key: "_internal" });
  });

  it("switching type clears options (avoids type mismatch)", async () => {
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByTestId("rule-variable-key-input"), "v");
    await user.type(screen.getByTestId("rule-variable-name-input"), "V");
    await user.click(screen.getByTestId("rule-variable-isenum-checkbox"));
    await user.click(screen.getByTestId("options-add"));
    expect(screen.getByTestId("option-row-0")).toBeInTheDocument();

    await user.selectOptions(screen.getByTestId("rule-variable-type-select"), "integer");
    expect(screen.queryByTestId("option-row-0")).toBeNull();
  });

  it("toggling isEnum off clears options", async () => {
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByTestId("rule-variable-key-input"), "v");
    await user.type(screen.getByTestId("rule-variable-name-input"), "V");
    await user.click(screen.getByTestId("rule-variable-isenum-checkbox"));
    await user.click(screen.getByTestId("options-add"));
    expect(screen.getByTestId("option-row-0")).toBeInTheDocument();

    await user.click(screen.getByTestId("rule-variable-isenum-checkbox"));
    expect(screen.queryByTestId("option-row-0")).toBeNull();
  });
});
