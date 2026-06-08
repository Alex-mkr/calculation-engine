// Variables UI smoke flow. Exercises the full happy path against a live stack
// started via `./run.sh dev` (or any externally-orchestrated dev stack).
//
// Each spec uses a unique-per-run key suffix so reruns can't collide on the
// (company_id, key) uniqueness constraint. The suffix is the spec start
// timestamp + a random nonce — readable in logs, unique enough for parallel
// CI lanes.

import { expect, test } from "@playwright/test";

const STORAGE_KEY = "calc-engine.company_id";

function uniqueSuffix(): string {
  const now = Date.now().toString(36);
  const nonce = Math.random().toString(36).slice(2, 8);
  return `${now}_${nonce}`;
}

test.describe("variables UI", () => {
  // Each test gets a fresh, deterministic company id so they don't share state.
  // Using a context-fresh page also means localStorage starts empty.
  test.beforeEach(async ({ page }) => {
    // Seed localStorage *before* the first page load so the banner doesn't
    // render the no-company prompt during the happy-path scenarios.
    await page.addInitScript(
      ({ key, value }) => {
        window.localStorage.setItem(key, value);
      },
      { key: STORAGE_KEY, value: "e2e-co" },
    );
  });

  test("create → list → edit → delete a string variable", async ({ page }) => {
    const keyName = `e2e_string_${uniqueSuffix()}`;
    await page.goto("/variables");
    await expect(page.getByTestId("company-banner-id")).toHaveText("e2e-co");

    // Empty or populated list — either way the New button is present.
    await page.getByTestId("variables-new-link").click();
    await expect(page).toHaveURL(/\/variables\/new$/);

    // Fill in the form.
    await page.getByTestId("variable-key-input").fill(keyName);
    await page.getByTestId("variable-name-input").fill("E2E string");
    await page.getByTestId("variable-type-select").selectOption("string");
    await page.getByTestId("variable-submit").click();

    // Back on the list with our row visible.
    await expect(page).toHaveURL(/\/variables$/);
    const row = page.getByTestId(`variable-row-${keyName}`);
    await expect(row).toBeVisible();
    await expect(row).toContainText("E2E string");
    await expect(row.getByTestId("type-badge")).toHaveAttribute("data-type", "string");

    // Edit the name.
    await row.getByTestId(`variable-edit-${keyName}`).click();
    await expect(page).toHaveURL(/\/variables\/[0-9a-fA-F-]{36}$/);
    const nameInput = page.getByTestId("variable-name-input");
    await nameInput.fill("E2E string (edited)");
    await page.getByTestId("variable-submit").click();
    // Stay on the detail page; the local state reflects the new name.
    await expect(nameInput).toHaveValue("E2E string (edited)");

    // Delete via the detail-page button. The browser confirm() dialog is
    // auto-accepted via Playwright's dialog handler.
    page.once("dialog", (d) => d.accept());
    await page.getByTestId("variable-detail-delete").click();
    await expect(page).toHaveURL(/\/variables$/);
    await expect(page.getByTestId(`variable-row-${keyName}`)).toHaveCount(0);
  });

  test("create an enum string variable with three options", async ({ page }) => {
    const keyName = `e2e_enum_${uniqueSuffix()}`;
    await page.goto("/variables/new");
    await page.getByTestId("variable-key-input").fill(keyName);
    await page.getByTestId("variable-name-input").fill("E2E enum");
    await page.getByTestId("variable-type-select").selectOption("string");
    await page.getByTestId("variable-isenum-checkbox").check();
    await page.getByTestId("options-add").click();
    await page.getByTestId("option-key-0").fill("Premium");
    await page.getByTestId("option-value-0").fill("premium");
    await page.getByTestId("options-add").click();
    await page.getByTestId("option-key-1").fill("Standard");
    await page.getByTestId("option-value-1").fill("standard");
    await page.getByTestId("options-add").click();
    await page.getByTestId("option-key-2").fill("Free");
    await page.getByTestId("option-value-2").fill("free");
    await page.getByTestId("variable-submit").click();

    await expect(page).toHaveURL(/\/variables$/);
    const row = page.getByTestId(`variable-row-${keyName}`);
    await expect(row).toContainText("3 options");

    // Detail view shows the options in order.
    await row.getByTestId(`variable-edit-${keyName}`).click();
    await expect(page.getByTestId("option-key-0")).toHaveValue("Premium");
    await expect(page.getByTestId("option-key-1")).toHaveValue("Standard");
    await expect(page.getByTestId("option-key-2")).toHaveValue("Free");

    // Cleanup: delete so reruns aren't littered.
    page.once("dialog", (d) => d.accept());
    await page.getByTestId("variable-detail-delete").click();
    await expect(page).toHaveURL(/\/variables$/);
  });

  test("INVALID_KEY surfaces inline against the key input", async ({ page }) => {
    await page.goto("/variables/new");
    // Starts-with-digit is rejected by the server (^[a-z][a-z0-9_]{0,62}$).
    await page.getByTestId("variable-key-input").fill("1abc");
    await page.getByTestId("variable-name-input").fill("bad key test");
    await page.getByTestId("variable-submit").click();

    // The form stays on /variables/new and surfaces the error inline.
    await expect(page).toHaveURL(/\/variables\/new$/);
    const err = page.locator('[data-testid="field-error"][data-error-path="key"]');
    await expect(err).toBeVisible();
    await expect(err).toHaveAttribute("data-error-code", "INVALID_KEY");
  });

  test("no-company state when localStorage is cleared", async ({ page, context }) => {
    // Override the init script: do NOT set the company id.
    await context.clearCookies();
    await context.addInitScript(({ key }) => {
      window.localStorage.removeItem(key);
    }, { key: STORAGE_KEY });
    await page.goto("/variables");
    await expect(page.getByTestId("company-banner-empty")).toBeVisible();
    await expect(page.getByTestId("variables-need-company")).toBeVisible();
  });
});
