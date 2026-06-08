// Rules IA — E2E coverage for the full rules surface.
//
// Surface:   / (root rules table)  +  /rules/[id] (2-tab detail page)
// Persistence: localStorage via rulesStub — no backend required.
// Conventions:
//   - Each test starts with a clean localStorage via goToClean("/").
//   - Semantic locators (getByRole / getByLabel / getByText) are preferred;
//     data-testid is used where accessible names collide (recursive tree editors).
//   - Tests are independent — no cross-test state.
//   - Dialogs (confirm/alert) are always handled via page.on("dialog").

import { expect, test, type Page } from "@playwright/test";
import * as path from "path";

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Accept any browser dialog (confirm/alert). */
function acceptDialogs(page: Page) {
  page.on("dialog", (d) => void d.accept());
}

/** Dismiss any browser dialog (confirm/alert). */
function dismissDialogs(page: Page) {
  page.on("dialog", (d) => void d.dismiss());
}

/**
 * Navigate to a URL and wipe the rules store so the test starts clean.
 * We must do a goto first because localStorage requires a JS context (origin).
 * After clearing we reload so React re-reads the now-empty store.
 */
async function goToClean(page: Page, url = "/") {
  await page.goto(url);
  await page.evaluate(() => {
    window.localStorage.removeItem("calc-engine.rules.v1");
  });
  await page.reload();
  // Wait for the page to settle after reload.
  await page.waitForLoadState("networkidle");
}

/** Create a rule through the modal. Assumes page is already at "/". Returns the rule UUID. */
async function createRule(page: Page, companyId: string, name: string): Promise<string> {
  await page.getByTestId("create-rule-btn").click();
  await page.getByTestId("create-rule-company-input").fill(companyId);
  await page.getByTestId("create-rule-name-input").fill(name);
  await page.getByTestId("create-rule-submit").click();
  // Wait for navigation to the detail page.
  await page.waitForURL(/\/rules\/[0-9a-f-]{36}/);
  const match = /\/rules\/([0-9a-f-]{36})/.exec(page.url());
  return match![1];
}

/** Fill and save a variable in the open form panel. Waits for the form to close. */
async function fillAndSaveVariable(
  page: Page,
  opts: {
    key: string;
    name: string;
    type?: string;
    isEnum?: boolean;
    options?: Array<{ key: string; value: string }>;
  },
) {
  await page.getByTestId("rule-variable-key-input").fill(opts.key);
  await page.getByTestId("rule-variable-name-input").fill(opts.name);
  if (opts.type) {
    await page.getByTestId("rule-variable-type-select").selectOption(opts.type);
  }
  if (opts.isEnum) {
    await page.getByTestId("rule-variable-isenum-checkbox").check();
  }
  if (opts.options) {
    for (let i = 0; i < opts.options.length; i++) {
      await page.getByTestId("options-add").click();
      await page.getByTestId(`option-key-${i}`).fill(opts.options[i].key);
      await page.getByTestId(`option-value-${i}`).fill(opts.options[i].value);
    }
  }
  await page.getByTestId("rule-variable-submit").click();
  // Form closes on success — wait for the add-button to reappear.
  await expect(page.getByTestId("rule-variable-add-btn")).toBeVisible();
}

// ─── Screenshots (documentation aids) ────────────────────────────────────────

test("screenshots — document major surfaces", async ({ page }) => {
  await goToClean(page);

  // 1. Root table — empty state.
  await expect(page.getByTestId("rules-empty")).toBeVisible();
  await page.screenshot({ path: path.join("src/tests/e2e/screenshots", "01-root-empty.png") });

  // Create a rule so we have a non-empty table.
  const ruleId = await createRule(page, "acme-corp", "Bonus 2026");

  // Navigate back to root.
  await page.goto("/");
  await expect(page.getByTestId("rules-table")).toBeVisible();
  await page.screenshot({ path: path.join("src/tests/e2e/screenshots", "02-root-table.png") });

  // 2. Create modal open.
  await page.getByTestId("create-rule-btn").click();
  await expect(page.getByTestId("create-rule-backdrop")).toBeVisible();
  await page.screenshot({ path: path.join("src/tests/e2e/screenshots", "03-create-modal.png") });
  await page.keyboard.press("Escape");

  // 3. Detail page — Variables tab.
  await page.goto(`/rules/${ruleId}`);
  await expect(page.getByTestId("rule-variables-tab")).toBeVisible();
  await page.getByTestId("rule-variable-add-btn").click();
  await fillAndSaveVariable(page, { key: "base_salary", name: "Base Salary", type: "float" });
  await page.screenshot({ path: path.join("src/tests/e2e/screenshots", "04-detail-variables.png") });

  // 4. Detail page — Rule Config tab with a conditional tree.
  await page.getByTestId("tab-config").click();
  await expect(page.getByTestId("rule-config-tab")).toBeVisible();
  await page.getByTestId("rule-node-start-conditional").click();
  await expect(page.getByTestId("conditional-editor")).toBeVisible();
  await page.screenshot({ path: path.join("src/tests/e2e/screenshots", "05-detail-config.png") });
});

// ─── Golden path — full rule lifecycle ───────────────────────────────────────

test.describe("golden path — full rule lifecycle", () => {
  test("create rule, define variables, build conditional tree, save, reload — tree persists", async ({
    page,
  }) => {
    await goToClean(page);

    // --- 1. Empty state.
    await expect(page.getByTestId("rules-empty")).toBeVisible();
    await expect(page.getByTestId("create-rule-btn")).toBeVisible();

    // --- 2. Open modal, fill, submit.
    await page.getByTestId("create-rule-btn").click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByTestId("create-rule-company-input").fill("acme-corp");
    await page.getByTestId("create-rule-name-input").fill("Bonus 2026");
    await page.getByTestId("create-rule-submit").click();

    // Navigated to detail page.
    await page.waitForURL(/\/rules\/[0-9a-f-]{36}/);
    await expect(page.getByTestId("rule-detail-page")).toBeVisible();

    // --- 3. Variables tab shown by default.
    await expect(page.getByTestId("rule-variables-tab")).toBeVisible();
    await expect(page.getByTestId("rule-company-badge")).toHaveText("acme-corp");
    await expect(page.getByTestId("rule-status-badge")).toHaveText("draft");

    // --- 4. Add integer variable.
    await page.getByTestId("rule-variable-add-btn").click();
    await expect(page.getByTestId("rule-variable-form-panel")).toBeVisible();
    await page.getByTestId("rule-variable-key-input").fill("base_salary");
    await page.getByTestId("rule-variable-name-input").fill("Base salary");
    await page.getByTestId("rule-variable-type-select").selectOption("float");
    await page.getByTestId("rule-variable-submit").click();
    await expect(page.getByTestId("rule-variable-row-base_salary")).toBeVisible();

    // --- 5. Add enum string variable.
    await page.getByTestId("rule-variable-add-btn").click();
    await page.getByTestId("rule-variable-key-input").fill("tier");
    await page.getByTestId("rule-variable-name-input").fill("Customer tier");
    await page.getByTestId("rule-variable-type-select").selectOption("string");
    await page.getByTestId("rule-variable-isenum-checkbox").check();
    await page.getByTestId("options-add").click();
    await page.getByTestId("option-key-0").fill("Bronze");
    await page.getByTestId("option-value-0").fill("bronze");
    await page.getByTestId("options-add").click();
    await page.getByTestId("option-key-1").fill("Gold");
    await page.getByTestId("option-value-1").fill("gold");
    await page.getByTestId("rule-variable-submit").click();
    await expect(page.getByTestId("rule-variable-row-tier")).toBeVisible();
    await expect(page.getByTestId("rule-variable-row-tier")).toContainText("2 options");

    // --- 6. Switch to Rule Config tab.
    await page.getByTestId("tab-config").click();
    await expect(page.getByTestId("rule-config-tab")).toBeVisible();

    // --- 7. Empty tree: start with conditional.
    await expect(page.getByTestId("rule-node-empty")).toBeVisible();
    await page.getByTestId("rule-node-start-conditional").click();
    await expect(page.getByTestId("conditional-editor")).toBeVisible();
    await expect(page.getByTestId("branch-editor-0")).toBeVisible();

    // --- 8. Condition: left = tier (var), op == (auto-filtered for string), right = bronze (enum lit).
    await page.getByTestId("branch-editor-0").getByTestId("left-operand-kind-var").click();
    await page.getByTestId("branch-editor-0").getByTestId("left-operand-var-select").selectOption("tier");

    await page.getByTestId("branch-editor-0").getByTestId("right-operand-kind-lit").click();
    const enumSelect = page.getByTestId("branch-editor-0").getByTestId("right-operand-lit-enum-select");
    await expect(enumSelect).toBeVisible();
    await enumSelect.selectOption("bronze");

    // --- 9. Branch body: formula {base_salary} * 0.05.
    const branchBody = page.getByTestId("branch-editor-0").locator("[data-testid='rule-node-editor-1']");
    await branchBody.getByTestId("rule-node-kind-formula").click();
    await page.getByTestId("formula-expr-input").first().fill("{base_salary} * 0.05");

    // --- 10. Else body: formula {base_salary} * 0.1.
    const elseBody = page.getByTestId("conditional-else");
    await elseBody.getByTestId("rule-node-kind-formula").click();
    await page.getByTestId("formula-expr-input").last().fill("{base_salary} * 0.1");

    // --- 11. Save.
    const saveBtn = page.getByTestId("rule-config-save");
    await expect(saveBtn).toBeEnabled();
    await saveBtn.click();
    await expect(page.getByTestId("rule-config-saved-flash")).toBeVisible();
    await expect(saveBtn).toBeDisabled();

    // --- 12. Reload — tree must survive. The page is on ?tab=config when we saved,
    //         so after reload it opens directly on the config tab.
    await page.reload();
    await page.waitForLoadState("networkidle");
    await expect(page.getByTestId("rule-detail-page")).toBeVisible();
    // Config tab is active after reload (URL preserved the ?tab=config query param).
    await expect(page.getByTestId("rule-config-tab")).toBeVisible();
    await expect(page.getByTestId("conditional-editor")).toBeVisible();
    await expect(page.getByTestId("branch-editor-0")).toBeVisible();

    await expect(page.getByTestId("left-operand-var-select")).toHaveValue("tier");
    await expect(page.getByTestId("right-operand-lit-enum-select")).toHaveValue("bronze");
    await expect(page.getByTestId("formula-expr-input").first()).toHaveValue("{base_salary} * 0.05");
    await expect(page.getByTestId("formula-expr-input").last()).toHaveValue("{base_salary} * 0.1");

    // Switch to variables tab and verify both variables are still there.
    await page.getByTestId("tab-variables").click();
    await expect(page.getByTestId("rule-variable-row-base_salary")).toBeVisible();
    await expect(page.getByTestId("rule-variable-row-tier")).toBeVisible();

    // --- 13. Navigate back to root — row appears.
    await page.goto("/");
    await expect(page.getByTestId("rules-table")).toBeVisible();
    await expect(page.locator("[data-testid^='rule-row-']")).toHaveCount(1);
    const row = page.locator("[data-testid^='rule-row-']").first();
    await expect(row).toContainText("acme-corp");
    await expect(row).toContainText("Bonus 2026");
  });
});

// ─── Root table behavior ──────────────────────────────────────────────────────

test.describe("root table — sorting and search", () => {
  test("three rules across two companies: default order, sort by company, sort by name, search, edit nav", async ({
    page,
  }) => {
    await goToClean(page);

    // Create rules. Between each we go back to "/" to keep the modal available.
    await createRule(page, "acme-corp", "Bonus");
    await page.goto("/");
    await createRule(page, "acme-corp", "Tax");
    await page.goto("/");
    await createRule(page, "globex", "Bonus");
    await page.goto("/");

    // The page initialises with sortField="companyId", sortDir="asc", so the initial
    // render is already sorted by companyId ascending — acme-corp rows come before globex.
    await expect(page.getByTestId("rules-table")).toBeVisible();
    await expect(page.locator("[data-testid^='rule-row-']")).toHaveCount(3);

    const companyData = page.locator("[data-testid^='rule-company-']");
    await expect(companyData.nth(0)).toHaveText("acme-corp");
    await expect(companyData.nth(2)).toHaveText("globex");

    // Click companyId header — already active on asc, first click toggles to desc.
    await page.getByTestId("sort-companyId").click();
    await expect(page.locator("[data-testid^='rule-company-']").nth(0)).toHaveText("globex");

    // Click again → back to asc.
    await page.getByTestId("sort-companyId").click();
    const companyCells = page.locator("[data-testid^='rule-company-']");
    await expect(companyCells.nth(0)).toHaveText("acme-corp");
    await expect(companyCells.nth(1)).toHaveText("acme-corp");
    await expect(companyCells.nth(2)).toHaveText("globex");

    // Sort by name asc.
    await page.getByTestId("sort-name").click();
    const nameCells = page.locator("[data-testid^='rule-name-']");
    await expect(nameCells.nth(0)).toHaveText("Bonus");
    await expect(nameCells.nth(1)).toHaveText("Bonus");
    await expect(nameCells.nth(2)).toHaveText("Tax");

    // Search "acme" → 2 rows.
    await page.getByTestId("rules-search").fill("acme");
    await expect(page.locator("[data-testid^='rule-row-']")).toHaveCount(2);

    // Narrow to "tax" → 1 row.
    await page.getByTestId("rules-search").fill("tax");
    await expect(page.locator("[data-testid^='rule-row-']")).toHaveCount(1);
    await expect(page.locator("[data-testid^='rule-name-']").first()).toHaveText("Tax");

    // Clear → 3 rows.
    await page.getByTestId("rules-search").fill("");
    await expect(page.locator("[data-testid^='rule-row-']")).toHaveCount(3);

    // Click Edit on the Tax row → navigate to detail page.
    await page.getByTestId("rules-search").fill("tax");
    await expect(page.locator("[data-testid^='rule-row-']")).toHaveCount(1);
    await page.locator("[data-testid^='rule-edit-']").first().click();
    await page.waitForURL(/\/rules\/[0-9a-f-]{36}/);
    await expect(page.getByTestId("rule-name-display")).toHaveText("Tax");
  });

  test("search no-match state shown when query has no results", async ({ page }) => {
    await goToClean(page);
    await createRule(page, "acme-corp", "Bonus");
    await page.goto("/");

    await page.getByTestId("rules-search").fill("zzz-no-such-rule");
    await expect(page.getByTestId("rules-no-match")).toBeVisible();
    await expect(page.getByTestId("rules-table")).not.toBeVisible();
  });
});

// ─── Create modal validation ──────────────────────────────────────────────────

test.describe("create modal validation", () => {
  test.beforeEach(async ({ page }) => {
    await goToClean(page);
  });

  test("submit empty form — submit button disabled, modal stays open, no navigation", async ({
    page,
  }) => {
    await page.getByTestId("create-rule-btn").click();
    // Submit button is disabled when both fields are empty.
    await expect(page.getByTestId("create-rule-submit")).toBeDisabled();
    await expect(page).toHaveURL("/");
  });

  test("whitespace-only companyId — submit stays disabled", async ({ page }) => {
    await page.getByTestId("create-rule-btn").click();
    await page.getByTestId("create-rule-company-input").fill("   ");
    await page.getByTestId("create-rule-name-input").fill("Some Rule");
    await expect(page.getByTestId("create-rule-submit")).toBeDisabled();
  });

  test("whitespace-only name — submit stays disabled", async ({ page }) => {
    await page.getByTestId("create-rule-btn").click();
    await page.getByTestId("create-rule-company-input").fill("acme-corp");
    await page.getByTestId("create-rule-name-input").fill("   ");
    await expect(page.getByTestId("create-rule-submit")).toBeDisabled();
  });

  test("duplicate name within same company — name field error, modal stays open", async ({
    page,
  }) => {
    await createRule(page, "acme-corp", "Bonus");
    await page.goto("/");

    await page.getByTestId("create-rule-btn").click();
    await page.getByTestId("create-rule-company-input").fill("acme-corp");
    await page.getByTestId("create-rule-name-input").fill("Bonus");
    await page.getByTestId("create-rule-submit").click();

    // Error under name field; modal still visible; URL unchanged.
    await expect(page.locator('[id="create-rule-name-error"]')).toBeVisible();
    await expect(page.getByTestId("create-rule-backdrop")).toBeVisible();
    await expect(page).toHaveURL("/");
  });

  test("same name different company — succeeds", async ({ page }) => {
    await createRule(page, "acme-corp", "Bonus");
    await page.goto("/");
    await createRule(page, "globex", "Bonus");
    await page.goto("/");
    await expect(page.locator("[data-testid^='rule-row-']")).toHaveCount(2);
  });

  test("different name same company — succeeds", async ({ page }) => {
    await createRule(page, "acme-corp", "Bonus");
    await page.goto("/");
    await createRule(page, "acme-corp", "Bonus 2");
    await page.goto("/");
    await expect(page.locator("[data-testid^='rule-row-']")).toHaveCount(2);
  });

  test("name longer than 200 chars — rule_name_too_long error under name field", async ({
    page,
  }) => {
    await page.getByTestId("create-rule-btn").click();
    await page.getByTestId("create-rule-company-input").fill("acme-corp");
    await page.getByTestId("create-rule-name-input").fill("A".repeat(201));
    await page.getByTestId("create-rule-submit").click();
    await expect(page.locator('[id="create-rule-name-error"]')).toBeVisible();
    await expect(page).toHaveURL("/");
  });

  test("Esc closes modal", async ({ page }) => {
    await page.getByTestId("create-rule-btn").click();
    await expect(page.getByTestId("create-rule-backdrop")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("create-rule-backdrop")).not.toBeVisible();
  });

  test("backdrop click closes modal", async ({ page }) => {
    await page.getByTestId("create-rule-btn").click();
    await expect(page.getByTestId("create-rule-backdrop")).toBeVisible();
    // Click in the backdrop (not the modal panel itself).
    await page.getByTestId("create-rule-backdrop").click({ position: { x: 5, y: 5 } });
    await expect(page.getByTestId("create-rule-backdrop")).not.toBeVisible();
  });

  test("Cancel button closes modal", async ({ page }) => {
    await page.getByTestId("create-rule-btn").click();
    await page.getByTestId("create-rule-cancel").click();
    await expect(page.getByTestId("create-rule-backdrop")).not.toBeVisible();
  });
});

// ─── Detail page — Variables tab edge cases ───────────────────────────────────

test.describe("detail page — variables tab", () => {
  test.beforeEach(async ({ page }) => {
    await goToClean(page);
    await createRule(page, "acme-corp", "Bonus 2026");
    // Already on the detail page after createRule.
    await expect(page.getByTestId("rule-variables-tab")).toBeVisible();
  });

  test("invalid key (starts with digit) — INVALID_KEY error, form stays open", async ({
    page,
  }) => {
    await page.getByTestId("rule-variable-add-btn").click();
    await page.getByTestId("rule-variable-key-input").fill("1invalid");
    await page.getByTestId("rule-variable-name-input").fill("Bad Key");
    await page.getByTestId("rule-variable-submit").click();

    await expect(page.getByTestId("rule-variable-form-panel")).toBeVisible();
    await expect(page.locator('[data-testid="field-error"][data-error-path="key"]')).toBeVisible();
    await expect(page.getByTestId("rule-variables-empty")).toBeVisible();
  });

  test("invalid key (contains hyphen) — INVALID_KEY error", async ({ page }) => {
    await page.getByTestId("rule-variable-add-btn").click();
    await page.getByTestId("rule-variable-key-input").fill("my-var");
    await page.getByTestId("rule-variable-name-input").fill("Hyphen");
    await page.getByTestId("rule-variable-submit").click();
    await expect(page.locator('[data-testid="field-error"][data-error-path="key"]')).toBeVisible();
  });

  test("duplicate key — DUPLICATE_KEY error", async ({ page }) => {
    await page.getByTestId("rule-variable-add-btn").click();
    await fillAndSaveVariable(page, { key: "salary", name: "Salary" });
    await expect(page.getByTestId("rule-variable-row-salary")).toBeVisible();

    await page.getByTestId("rule-variable-add-btn").click();
    await page.getByTestId("rule-variable-key-input").fill("salary");
    await page.getByTestId("rule-variable-name-input").fill("Salary Again");
    await page.getByTestId("rule-variable-submit").click();
    await expect(page.locator('[data-testid="field-error"][data-error-path="key"]')).toBeVisible();
  });

  test("enum variable with zero options — EMPTY_ENUM hint visible, submit disabled", async ({
    page,
  }) => {
    await page.getByTestId("rule-variable-add-btn").click();
    await page.getByTestId("rule-variable-key-input").fill("status");
    await page.getByTestId("rule-variable-name-input").fill("Status");
    await page.getByTestId("rule-variable-isenum-checkbox").check();
    await expect(page.getByTestId("rule-enum-empty-hint")).toBeVisible();
    await expect(page.getByTestId("rule-variable-submit")).toBeDisabled();
  });

  test("enum variable with duplicate option values — DUPLICATE_OPTION_VALUE error", async ({
    page,
  }) => {
    await page.getByTestId("rule-variable-add-btn").click();
    await page.getByTestId("rule-variable-key-input").fill("tier");
    await page.getByTestId("rule-variable-name-input").fill("Tier");
    await page.getByTestId("rule-variable-isenum-checkbox").check();
    await page.getByTestId("options-add").click();
    await page.getByTestId("option-key-0").fill("A");
    await page.getByTestId("option-value-0").fill("same");
    await page.getByTestId("options-add").click();
    await page.getByTestId("option-key-1").fill("B");
    await page.getByTestId("option-value-1").fill("same");
    await page.getByTestId("rule-variable-submit").click();

    await expect(page.locator('[data-error-code="DUPLICATE_OPTION_VALUE"]').first()).toBeVisible();
    await expect(page.getByTestId("rule-variable-form-panel")).toBeVisible();
  });

  test("float enum — decimal option value is accepted", async ({ page }) => {
    // Since the type is now float (not integer), decimal values are valid enum option values.
    await page.getByTestId("rule-variable-add-btn").click();
    await page.getByTestId("rule-variable-key-input").fill("level");
    await page.getByTestId("rule-variable-name-input").fill("Level");
    await page.getByTestId("rule-variable-type-select").selectOption("float");
    await page.getByTestId("rule-variable-isenum-checkbox").check();
    await page.getByTestId("options-add").click();
    await page.getByTestId("option-key-0").fill("Low");
    // Decimal value — valid for float type.
    await page.getByTestId("option-value-0").fill("1.5");
    await page.getByTestId("rule-variable-submit").click();

    // The row should appear — decimal value was accepted by the validator.
    await expect(page.getByTestId("rule-variable-row-level")).toBeVisible();
  });

  test("array_string type — isEnum checkbox is disabled", async ({ page }) => {
    await page.getByTestId("rule-variable-add-btn").click();
    await page.getByTestId("rule-variable-type-select").selectOption("array_string");
    await expect(page.getByTestId("rule-variable-isenum-checkbox")).toBeDisabled();
  });

  test("edit existing variable — name change persists", async ({ page }) => {
    await page.getByTestId("rule-variable-add-btn").click();
    await fillAndSaveVariable(page, { key: "bonus_pct", name: "Bonus Percent" });

    await page.getByTestId("rule-variable-edit-bonus_pct").click();
    await expect(page.getByTestId("rule-variable-form-panel")).toBeVisible();
    await expect(page.getByTestId("rule-variable-key-input")).toBeDisabled();
    await page.getByTestId("rule-variable-name-input").fill("Bonus Percentage");
    await page.getByTestId("rule-variable-submit").click();

    await expect(page.getByTestId("rule-variable-row-bonus_pct")).toContainText("Bonus Percentage");
  });

  test("delete variable — confirmation required, removed from list", async ({ page }) => {
    await page.getByTestId("rule-variable-add-btn").click();
    await fillAndSaveVariable(page, { key: "to_delete", name: "To Delete" });
    await expect(page.getByTestId("rule-variable-row-to_delete")).toBeVisible();

    acceptDialogs(page);
    await page.getByTestId("rule-variable-delete-to_delete").click();
    await expect(page.getByTestId("rule-variable-row-to_delete")).not.toBeVisible();
    await expect(page.getByTestId("rule-variables-empty")).toBeVisible();
  });

  test("delete variable — dismiss confirmation, variable remains", async ({ page }) => {
    await page.getByTestId("rule-variable-add-btn").click();
    await fillAndSaveVariable(page, { key: "stays", name: "Stays" });

    dismissDialogs(page);
    await page.getByTestId("rule-variable-delete-stays").click();
    await expect(page.getByTestId("rule-variable-row-stays")).toBeVisible();
  });

  test("variables survive reload", async ({ page }) => {
    await page.getByTestId("rule-variable-add-btn").click();
    await fillAndSaveVariable(page, { key: "persisted", name: "Persisted" });
    await expect(page.getByTestId("rule-variable-row-persisted")).toBeVisible();

    await page.reload();
    await page.waitForLoadState("networkidle");
    await expect(page.getByTestId("rule-variables-tab")).toBeVisible();
    await expect(page.getByTestId("rule-variable-row-persisted")).toBeVisible();
  });

  test("Cancel button on variable form closes without saving", async ({ page }) => {
    await page.getByTestId("rule-variable-add-btn").click();
    await page.getByTestId("rule-variable-key-input").fill("nope");
    await page.getByTestId("rule-variable-name-input").fill("Nope");
    await page.getByTestId("rule-variable-cancel").click();

    await expect(page.getByTestId("rule-variable-form-panel")).not.toBeVisible();
    await expect(page.getByTestId("rule-variables-empty")).toBeVisible();
  });

});

// ─── Detail page — Rule Config tab edge cases ─────────────────────────────────

test.describe("detail page — rule config tab", () => {
  test.beforeEach(async ({ page }) => {
    await goToClean(page);
    await createRule(page, "acme-corp", "Bonus 2026");
    await page.getByTestId("tab-config").click();
    await expect(page.getByTestId("rule-config-tab")).toBeVisible();
  });

  test("no variables — var picker shows 'define variables first' hint", async ({ page }) => {
    await page.getByTestId("rule-node-start-conditional").click();
    await page.getByTestId("branch-editor-0").getByTestId("left-operand-kind-var").click();
    await expect(
      page.getByTestId("branch-editor-0").getByTestId("left-operand-no-vars-hint"),
    ).toBeVisible();
  });

  test("kind switch with non-trivial state — confirm dialog; reject preserves tree", async ({
    page,
  }) => {
    await page.getByTestId("rule-node-start-formula").click();
    await page.getByTestId("formula-expr-input").fill("42");

    dismissDialogs(page);
    await page.getByTestId("rule-node-kind-conditional").click();
    // Rejected — still formula with expr "42".
    await expect(page.getByTestId("formula-editor")).toBeVisible();
    await expect(page.getByTestId("formula-expr-input")).toHaveValue("42");
  });

  test("kind switch with non-trivial state — confirm dialog; accept clears to new kind", async ({
    page,
  }) => {
    await page.getByTestId("rule-node-start-formula").click();
    await page.getByTestId("formula-expr-input").fill("99");

    acceptDialogs(page);
    // There is only one rule-node-kind-conditional button visible at the root level
    // BEFORE the switch (the current node is formula, no branches yet).
    await page.getByTestId("rule-node-kind-conditional").click();
    // Root is now conditional — the ConditionalEditor is rendered.
    await expect(page.getByTestId("conditional-editor")).toBeVisible();
    // The formula expression "99" has been wiped — none of the formula inputs carry that value.
    // (Default branch/else formula bodies start with empty expressions.)
    const formulaInputs = page.getByTestId("formula-expr-input");
    const count = await formulaInputs.count();
    for (let i = 0; i < count; i++) {
      await expect(formulaInputs.nth(i)).not.toHaveValue("99");
    }
  });

  test("kind switch on empty formula — no confirm dialog needed", async ({ page }) => {
    await page.getByTestId("rule-node-start-formula").click();
    // Empty formula is not non-trivial — switch should fire no dialog.
    // If a dialog fires the test will fail (no handler).
    await page.getByTestId("rule-node-kind-formula_ref").click();
    await expect(page.getByTestId("formula-ref-editor")).toBeVisible();
  });

  test("add 3 branches, move up / move down", async ({ page }) => {
    await page.getByTestId("rule-node-start-conditional").click();
    await page.getByTestId("conditional-add-branch").click();
    await page.getByTestId("conditional-add-branch").click();
    await expect(page.getByTestId("branch-editor-0")).toBeVisible();
    await expect(page.getByTestId("branch-editor-1")).toBeVisible();
    await expect(page.getByTestId("branch-editor-2")).toBeVisible();

    // Move branch 0 down.
    await page.getByTestId("branch-move-down-0").click();
    await expect(page.getByTestId("branch-move-up-0")).toBeDisabled();
    await expect(page.getByTestId("branch-move-down-2")).toBeDisabled();

    // Move branch 1 up.
    await page.getByTestId("branch-move-up-1").click();
    await expect(page.getByTestId("branch-move-up-0")).toBeDisabled();
  });

  test("remove a branch — remaining branches intact", async ({ page }) => {
    await page.getByTestId("rule-node-start-conditional").click();
    await page.getByTestId("conditional-add-branch").click();
    await expect(page.locator("[data-testid^='branch-editor-']")).toHaveCount(2);

    await page.getByTestId("branch-remove-0").click();
    await expect(page.locator("[data-testid^='branch-editor-']")).toHaveCount(1);
  });

  test("nested conditional inside branch body — border-l indent visible, two conditional-editors", async ({
    page,
  }) => {
    await page.getByTestId("rule-node-start-conditional").click();

    // Switch the branch body (depth=1) to conditional.
    const branchBody = page.getByTestId("branch-editor-0").locator("[data-testid='rule-node-editor-1']");
    await branchBody.getByTestId("rule-node-kind-conditional").click();

    // Two conditional-editor elements: outer + inner.
    await expect(page.locator("[data-testid='conditional-editor']")).toHaveCount(2);
    // The branch body wrapper carries a border-l-blue-200 indent — there may be multiple
    // such divs so we use .first() to avoid strict-mode violation.
    await expect(
      page.getByTestId("branch-editor-0").locator(".border-l.border-blue-200").first(),
    ).toBeVisible();
  });

  test("formula with undeclared variable — warning shown; defining the variable clears it", async ({
    page,
  }) => {
    await page.getByTestId("rule-node-start-formula").click();
    await page.getByTestId("formula-expr-input").fill("{ghost_var}");
    await expect(page.getByTestId("formula-undeclared-vars")).toBeVisible();
    await expect(page.getByTestId("formula-undeclared-vars")).toContainText("{ghost_var}");

    // Define the variable in the Variables tab.
    await page.getByTestId("tab-variables").click();
    await page.getByTestId("rule-variable-add-btn").click();
    await fillAndSaveVariable(page, { key: "ghost_var", name: "Ghost Var" });
    await page.getByTestId("tab-config").click();

    // Warning gone.
    await expect(page.getByTestId("formula-undeclared-vars")).not.toBeVisible();
  });

  test("group condition: AND/OR toggle, add 2 children, remove 1", async ({ page }) => {
    await page.getByTestId("rule-node-start-conditional").click();

    await page.getByTestId("branch-editor-0").getByTestId("condition-kind-group").click();
    await expect(page.getByTestId("group-editor")).toBeVisible();

    // Toggle AND → OR.
    await expect(page.getByTestId("group-op-toggle")).toHaveText("AND");
    await page.getByTestId("group-op-toggle").click();
    await expect(page.getByTestId("group-op-toggle")).toHaveText("OR");

    // Add 2 children.
    await page.getByTestId("group-add-child").click();
    await page.getByTestId("group-add-child").click();
    await expect(page.locator("[data-testid^='group-remove-child-']")).toHaveCount(2);

    // Remove first.
    await page.getByTestId("group-remove-child-0").click();
    await expect(page.locator("[data-testid^='group-remove-child-']")).toHaveCount(1);
  });

  test("operator filtering: float var → 6 ops (no IN/IS)", async ({ page }) => {
    // Add float variable.
    await page.getByTestId("tab-variables").click();
    await page.getByTestId("rule-variable-add-btn").click();
    await fillAndSaveVariable(page, { key: "amount", name: "Amount", type: "float" });
    await page.getByTestId("tab-config").click();

    await page.getByTestId("rule-node-start-conditional").click();
    await page.getByTestId("branch-editor-0").getByTestId("left-operand-kind-var").click();
    await page.getByTestId("branch-editor-0").getByTestId("left-operand-var-select").selectOption("amount");

    const opSelect = page.getByTestId("branch-editor-0").getByTestId("comparison-op-select");
    await expect(opSelect.locator("option")).toHaveCount(6);
    await expect(opSelect.locator("option[value='IN']")).toHaveCount(0);
    await expect(opSelect.locator("option[value='IS']")).toHaveCount(0);
  });

  test("operator filtering: string var → 2 ops (== and !=)", async ({ page }) => {
    await page.getByTestId("tab-variables").click();
    await page.getByTestId("rule-variable-add-btn").click();
    await fillAndSaveVariable(page, { key: "label", name: "Label", type: "string" });
    await page.getByTestId("tab-config").click();

    await page.getByTestId("rule-node-start-conditional").click();
    await page.getByTestId("branch-editor-0").getByTestId("left-operand-kind-var").click();
    await page.getByTestId("branch-editor-0").getByTestId("left-operand-var-select").selectOption("label");

    const opSelect = page.getByTestId("branch-editor-0").getByTestId("comparison-op-select");
    await expect(opSelect.locator("option")).toHaveCount(2);
    await expect(opSelect.locator("option[value='==']")).toHaveCount(1);
    await expect(opSelect.locator("option[value='!=']")).toHaveCount(1);
  });

  test("operator filtering: array_string var → IN and IS only (plus disallowed-op warning)", async ({
    page,
  }) => {
    await page.getByTestId("tab-variables").click();
    await page.getByTestId("rule-variable-add-btn").click();
    await fillAndSaveVariable(page, { key: "tags", name: "Tags", type: "array_string" });
    await page.getByTestId("tab-config").click();

    await page.getByTestId("rule-node-start-conditional").click();
    await page.getByTestId("branch-editor-0").getByTestId("left-operand-kind-var").click();
    await page.getByTestId("branch-editor-0").getByTestId("left-operand-var-select").selectOption("tags");

    const opSelect = page.getByTestId("branch-editor-0").getByTestId("comparison-op-select");

    // The default op is "==" which is not in OPS_ARRAY_STRING. ComparisonEditor renders
    // the 2 valid ops (IN, IS) + 1 extra "== (invalid for type)" option, and shows a warning.
    await expect(opSelect.locator("option[value='IN']")).toHaveCount(1);
    await expect(opSelect.locator("option[value='IS']")).toHaveCount(1);
    // Disallowed-op warning is shown because current op ("==") is invalid for array_string.
    await expect(page.getByTestId("comparison-op-type-warning")).toBeVisible();

    // Select a valid op — warning disappears and only 2 options remain.
    await opSelect.selectOption("IN");
    await expect(page.getByTestId("comparison-op-type-warning")).not.toBeVisible();
    await expect(opSelect.locator("option")).toHaveCount(2);
  });

  test("save with no changes: Save button disabled; change → enables; save → disables; reload → tree intact", async ({
    page,
  }) => {
    const saveBtn = page.getByTestId("rule-config-save");
    const discardBtn = page.getByTestId("rule-config-discard");

    await expect(saveBtn).toBeDisabled();
    await expect(discardBtn).toBeDisabled();

    await page.getByTestId("rule-node-start-formula").click();
    await page.getByTestId("formula-expr-input").fill("100");
    await expect(saveBtn).toBeEnabled();
    await expect(discardBtn).toBeEnabled();

    await saveBtn.click();
    await expect(page.getByTestId("rule-config-saved-flash")).toBeVisible();
    await expect(saveBtn).toBeDisabled();

    // Reload.
    await page.reload();
    await page.waitForLoadState("networkidle");
    await page.getByTestId("tab-config").click();
    await expect(page.getByTestId("formula-expr-input")).toHaveValue("100");
    await expect(saveBtn).toBeDisabled();
  });

  test("discard reverts to last-saved state", async ({ page }) => {
    await page.getByTestId("rule-node-start-formula").click();
    await page.getByTestId("formula-expr-input").fill("initial");
    await page.getByTestId("rule-config-save").click();
    await expect(page.getByTestId("rule-config-saved-flash")).toBeVisible();

    await page.getByTestId("formula-expr-input").fill("changed");
    await expect(page.getByTestId("rule-config-save")).toBeEnabled();

    await page.getByTestId("rule-config-discard").click();
    await expect(page.getByTestId("formula-expr-input")).toHaveValue("initial");
    await expect(page.getByTestId("rule-config-save")).toBeDisabled();
  });

  test("formula_ref editor renders and accepts input", async ({ page }) => {
    await page.getByTestId("rule-node-start-formula_ref").click();
    await expect(page.getByTestId("formula-ref-editor")).toBeVisible();
    const input = page.getByTestId("formula-ref-input");
    await input.fill("some-rule-uuid");
    await expect(input).toHaveValue("some-rule-uuid");
  });

  test("enum right operand shows only enum values from companion var", async ({ page }) => {
    await page.getByTestId("tab-variables").click();
    await page.getByTestId("rule-variable-add-btn").click();
    await page.getByTestId("rule-variable-key-input").fill("status");
    await page.getByTestId("rule-variable-name-input").fill("Status");
    await page.getByTestId("rule-variable-type-select").selectOption("string");
    await page.getByTestId("rule-variable-isenum-checkbox").check();
    await page.getByTestId("options-add").click();
    await page.getByTestId("option-key-0").fill("Active");
    await page.getByTestId("option-value-0").fill("active");
    await page.getByTestId("options-add").click();
    await page.getByTestId("option-key-1").fill("Inactive");
    await page.getByTestId("option-value-1").fill("inactive");
    await page.getByTestId("rule-variable-submit").click();

    await page.getByTestId("tab-config").click();
    await page.getByTestId("rule-node-start-conditional").click();

    await page.getByTestId("branch-editor-0").getByTestId("left-operand-kind-var").click();
    await page.getByTestId("branch-editor-0").getByTestId("left-operand-var-select").selectOption("status");
    await page.getByTestId("branch-editor-0").getByTestId("right-operand-kind-lit").click();

    const enumSelect = page.getByTestId("right-operand-lit-enum-select");
    await expect(enumSelect).toBeVisible();
    await expect(enumSelect.locator("option[value='active']")).toHaveText("Active");
    await expect(enumSelect.locator("option[value='inactive']")).toHaveText("Inactive");
  });
});

// ─── Routing edge cases ───────────────────────────────────────────────────────

test.describe("routing edge cases", () => {
  test("visiting non-existent rule ID → not-found state with back link", async ({ page }) => {
    await page.goto("/rules/00000000-0000-0000-0000-000000000000");
    await expect(page.getByTestId("rule-detail-not-found")).toBeVisible();
    await page.getByRole("link", { name: /back to rules/i }).click();
    await expect(page).toHaveURL("/");
  });

  test("visiting /rules/<id>?tab=config → opens directly on Rule Config tab", async ({
    page,
  }) => {
    await goToClean(page);
    const ruleId = await createRule(page, "acme-corp", "Test Rule");
    await page.goto(`/rules/${ruleId}?tab=config`);
    await expect(page.getByTestId("rule-config-tab")).toBeVisible();
    await expect(page.getByTestId("rule-variables-tab")).not.toBeVisible();
  });

  test("tab switch updates URL query param", async ({ page }) => {
    await goToClean(page);
    const ruleId = await createRule(page, "acme-corp", "URL Test");
    // Starts on variables tab.
    await expect(page.getByTestId("rule-variables-tab")).toBeVisible();

    await page.getByTestId("tab-config").click();
    await expect(page).toHaveURL(new RegExp(`/rules/${ruleId}\\?tab=config`));

    await page.getByTestId("tab-variables").click();
    await expect(page).toHaveURL(new RegExp(`/rules/${ruleId}\\?tab=variables`));
  });

  test("breadcrumb 'Rules' link navigates back to root", async ({ page }) => {
    await goToClean(page);
    await createRule(page, "acme-corp", "Nav Test");
    await page.getByRole("link", { name: "Rules" }).click();
    await expect(page).toHaveURL("/");
  });
});

// ─── Inline rule name editing ─────────────────────────────────────────────────

test.describe("inline rule name editing", () => {
  test("click rule name → enter edit mode, save on Enter", async ({ page }) => {
    await goToClean(page);
    await createRule(page, "acme-corp", "Original Name");

    await page.getByTestId("rule-name-display").click();
    const nameInput = page.getByTestId("rule-name-input");
    await expect(nameInput).toBeVisible();
    await nameInput.fill("Updated Name");
    await nameInput.press("Enter");
    await expect(page.getByTestId("rule-name-display")).toHaveText("Updated Name");
  });

  test("Escape cancels inline name edit", async ({ page }) => {
    await goToClean(page);
    await createRule(page, "acme-corp", "Keep This");

    await page.getByTestId("rule-name-display").click();
    await page.getByTestId("rule-name-input").fill("Throw Away");
    await page.getByTestId("rule-name-input").press("Escape");
    await expect(page.getByTestId("rule-name-display")).toHaveText("Keep This");
  });
});

// ─── Evaluate tab ─────────────────────────────────────────────────────────────

test.describe("evaluate tab", () => {
  test("clicking Evaluate tab renders the evaluate panel", async ({ page }) => {
    await goToClean(page);
    await createRule(page, "acme-corp", "Eval Test");
    await page.getByTestId("tab-evaluate").click();
    await expect(page.getByTestId("evaluate-preview-tab")).toBeVisible();
  });

  test("unpublished rule shows warning in evaluate panel", async ({ page }) => {
    await goToClean(page);
    await createRule(page, "acme-corp", "Draft Rule");
    await page.getByTestId("tab-evaluate").click();
    await expect(page.getByTestId("evaluate-unpublished-warning")).toBeVisible();
  });

  // TODO(qa): Extend this to a full evaluate flow once the backend publish + evaluate
  // endpoints are confirmed stable. The test below requires a real published rule.
  test.fixme(
    "publish rule then evaluate — shows result value and trace",
    async ({ page }) => {
      // Steps:
      // 1. Create rule, add float variable base_salary.
      // 2. Build a simple formula tree: {base_salary} * 0.1
      // 3. Save, then click Validate → confirm valid.
      // 4. Click Publish → status badge becomes "published".
      // 5. Switch to Evaluate tab.
      // 6. Enter {"base_salary": 10000} in the JSON editor.
      // 7. Click Evaluate → result shows "1000.00".
      // 8. Trace section is visible with formula and resolvedVars.
    },
  );
});

// ─── Case Types management ────────────────────────────────────────────────────

// TODO(qa): These flows require the /v1/case-types backend endpoints to be landed.

test.describe("case types management", () => {
  test.fixme("create a case type with float and string values", async ({ page }) => {
    // Steps:
    // 1. Navigate to /case-types.
    // 2. Click "Add case type", fill key="standard_policy", name="Standard Policy".
    // 3. Submit — row appears in the table.
    // 4. Click "Edit" — navigate to detail page.
    // 5. Click "Add value", set varKey="discount", type="float", value=0.2.
    // 6. Click Save → "Saved" flash shown.
    // 7. Reload page → value persists.
  });

  test.fixme("delete a case type removes it from the list", async ({ page }) => {
    // Steps:
    // 1. Navigate to /case-types.
    // 2. Create a case type.
    // 3. Click Delete → row disappears.
  });
});

// ─── BUSINESS_CASE Case 3: Discount & Quotation ──────────────────────────────

// This full flow covers the Discount & Quotation use case from BUSINESS_CASE.md.
// It requires the real backend (publish + evaluate) to be working end-to-end.

test.fixme(
  "Case 3 — Discount & Quotation: create rule, define variables, build conditional tree, publish, evaluate",
  async ({ page }) => {
    // Steps (per BUSINESS_CASE.md §3):
    // 1. Create company "acme-insurance" and rule "Discount Calc".
    // 2. Define variables: tier (string enum: gold/silver/bronze), base_price (float),
    //    years_member (float).
    // 3. Build conditional tree:
    //    - IF tier == "gold" THEN {base_price} * 0.7
    //    - ELSE IF tier == "silver" THEN {base_price} * 0.85
    //    - ELSE {base_price}
    // 4. Save draft → assert saved flash.
    // 5. Validate → assert "Valid".
    // 6. Publish → status badge becomes "published".
    // 7. Switch to Evaluate tab, enter {"tier": "gold", "base_price": 1000}.
    // 8. Evaluate → result is "700.00".
    // 9. Switch tier to "silver" → result is "850.00".
    // 10. Switch tier to "bronze" → result is "1000.00".
    // 11. Confirm trace shows correct matchedBranch for each case.
  },
);
