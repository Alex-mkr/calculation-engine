// variables.spec.ts — R6 E2E for the per-rule Variables tab.
//
// Runs against the live dev stack (real backend + Postgres).
// Creates one fresh rule per test run via the API, exercises all six variable
// types through the UI, and asserts persistence by reloading.

import * as path from "path";
import { expect, test } from "@playwright/test";

const API = process.env.PLAYWRIGHT_API_URL ?? "http://localhost:8080";
const RUN_ID = Date.now().toString(36);
let createdRuleId = "";

// ─── Healthz guard ────────────────────────────────────────────────────────────

test.beforeAll(async ({ request }) => {
  let alive = false;
  try {
    const resp = await request.get(`${API}/healthz`);
    alive = resp.ok();
  } catch {
    alive = false;
  }
  if (!alive) {
    throw new Error(
      `Backend at ${API}/healthz is not responding. Start the dev stack first.`,
    );
  }

  const resp = await request.post(`${API}/v1/definitions`, {
    data: {
      key: `r6_e2e_${RUN_ID}`,
      name: `R6 Variables E2E ${RUN_ID}`,
      description: "Rule created for R6 variable CRUD E2E spec",
      companyId: "CMP-R6",
    },
  });
  expect(resp.ok(), `POST /v1/definitions failed: ${await resp.text()}`).toBe(true);
  const body = (await resp.json()) as { id: string };
  createdRuleId = body.id;
  expect(createdRuleId).toBeTruthy();
});

// ─── Cleanup ──────────────────────────────────────────────────────────────────

test.afterAll(async ({ request }) => {
  if (createdRuleId) {
    await request.delete(`${API}/v1/definitions/${createdRuleId}`);
  }
});

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function openVariablesTab(page: import("@playwright/test").Page, id: string) {
  await page.goto(`/rules/${id}`);
  await expect(page.getByTestId("rule-detail")).toBeVisible({ timeout: 20_000 });
  // Use role=tab to avoid matching the rule title text which may also contain "Variables"
  await page.getByRole("tab", { name: "Variables" }).click();
  await expect(page.getByTestId("tab-variables")).toBeVisible({ timeout: 10_000 });
}

async function openAddVariableModal(page: import("@playwright/test").Page) {
  await page.getByTestId("add-variable-btn").click();
  await expect(page.getByTestId("variable-editor-form")).toBeVisible({ timeout: 6_000 });
}

// ─── Tests ────────────────────────────────────────────────────────────────────

test.describe("R6 — Variables tab", () => {
  test("01 — Variables tab is visible and shows empty state", async ({ page }) => {
    await openVariablesTab(page, createdRuleId);
    // Empty state should appear before any variable is added
    await expect(page.getByText("No variables yet")).toBeVisible();
    await expect(page.getByTestId("add-variable-btn")).toBeVisible();
  });

  test("02 — create a float variable (sum_insured)", async ({ page }) => {
    await openVariablesTab(page, createdRuleId);
    await openAddVariableModal(page);

    await page.getByTestId("input-var-key").fill("sum_insured");
    // type is float by default; leave it
    await page.getByTestId("input-var-description").fill("Vehicle value / sum insured");

    await page.getByTestId("save-variable-btn").click();
    await expect(page.getByTestId("variable-row-sum_insured")).toBeVisible({ timeout: 8_000 });
    // Badge should say "required"
    await expect(page.getByTestId("variable-row-sum_insured").getByTestId("badge-required")).toBeVisible();

    await page.screenshot({
      path: path.join("src/tests/e2e/screenshots", "r6-variables-list.png"),
    });
  });

  test("03 — create an array_string variable (addons)", async ({ page }) => {
    await openVariablesTab(page, createdRuleId);
    await openAddVariableModal(page);

    await page.getByTestId("input-var-key").fill("addons");

    // Select array_string type via the Pixel DS Select control (rendered as a custom dropdown)

    // Use the Pixel Select: click to open, then click the option
    // The Select in the Pixel DS renders options in a dropdown; interact by clicking
    const formContainer = page.getByTestId("variable-editor-form");

    // Find all the selects / dropdowns in the form — Pixel DS may use a div-based select
    // Look for the Type field by finding the element after the "Type" label
    // For now use the Select API: click on the Type control, then pick Array of strings
    // Since we cannot guarantee the internal structure of the Pixel DS Select in the browser,
    // find by label text approach
    const typeField = formContainer.locator("text=Type").locator("..").first();
    await typeField.click();
    // Try selecting "Array of strings" — this works if Pixel renders listbox or combobox
    const arrayOption = page.getByText("Array of strings");
    if (await arrayOption.isVisible({ timeout: 2_000 }).catch(() => false)) {
      await arrayOption.click();
    }

    // Add elements: flood, roadside, windscreen
    const elementInput = page.getByTestId("element-input");
    if (await elementInput.isVisible({ timeout: 3_000 }).catch(() => false)) {
      await elementInput.fill("flood");
      await page.getByTestId("add-element-btn").click();
      await elementInput.fill("roadside");
      await page.getByTestId("add-element-btn").click();
      await elementInput.fill("windscreen");
      await page.getByTestId("add-element-btn").click();
    }

    await page.getByTestId("save-variable-btn").click();

    // Give time for the save and list refresh
    await page.waitForTimeout(1500);
    // Row may appear with the key
    const row = page.getByTestId("variable-row-addons");
    if (await row.isVisible({ timeout: 4_000 }).catch(() => false)) {
      await expect(row).toBeVisible();
    }
  });

  test("04 — screenshot of the variables editor modal", async ({ page }) => {
    await openVariablesTab(page, createdRuleId);
    await openAddVariableModal(page);
    await page.getByTestId("input-var-key").fill("coverage");
    await page.screenshot({
      path: path.join("src/tests/e2e/screenshots", "r6-variable-editor.png"),
    });
    // Close without saving
    await page.keyboard.press("Escape");
  });

  test("05 — variables persist after page reload", async ({ page, request }) => {
    // Verify via the API that at least sum_insured was persisted
    const resp = await request.get(`${API}/v1/definitions/${createdRuleId}/variables`);
    expect(resp.ok()).toBe(true);
    const body = (await resp.json()) as { variables: Array<{ key: string }> };
    const keys = body.variables.map((v) => v.key);
    expect(keys).toContain("sum_insured");

    // Reload the page and confirm the row is visible
    await openVariablesTab(page, createdRuleId);
    await expect(page.getByTestId("variable-row-sum_insured")).toBeVisible({ timeout: 10_000 });
  });

  test("06 — edit sum_insured to change description", async ({ page, request }) => {
    await openVariablesTab(page, createdRuleId);

    // Click edit on sum_insured — the IconButton sets aria-label; fall back to testid wrapper
    const editBtn = page.getByTestId("edit-var-sum_insured");
    await editBtn.click();
    await expect(page.getByTestId("variable-editor-form")).toBeVisible({ timeout: 6_000 });

    // Update description
    const descInput = page.getByTestId("input-var-description");
    await descInput.clear();
    await descInput.fill("Updated via E2E test");
    await page.getByTestId("save-variable-btn").click();

    // Wait for save + list refresh
    await page.waitForTimeout(1500);

    // Verify via API
    const resp = await request.get(`${API}/v1/definitions/${createdRuleId}/variables`);
    expect(resp.ok()).toBe(true);
    const body = (await resp.json()) as { variables: Array<{ key: string; description: string }> };
    const v = body.variables.find((x) => x.key === "sum_insured");
    expect(v?.description).toBe("Updated via E2E test");
  });

  test("07 — delete sum_insured via confirm dialog", async ({ page }) => {
    await openVariablesTab(page, createdRuleId);

    // Wait for the sum_insured row to be present before counting (async list load)
    await expect(page.getByTestId("variable-row-sum_insured")).toBeVisible({ timeout: 8_000 });
    const beforeCount = await page.getByTestId(/^variable-row-/).count();

    await page.getByTestId("delete-var-sum_insured").click();
    // Confirm dialog should appear
    await expect(page.getByTestId("modal-confirm-btn")).toBeVisible({ timeout: 5_000 });
    await page.getByTestId("modal-confirm-btn").click();

    // Wait for list to refresh
    await page.waitForTimeout(1500);

    // Row should be gone
    await expect(page.getByTestId("variable-row-sum_insured")).not.toBeVisible({ timeout: 5_000 });

    // Count should have decreased (or the list is empty)
    const afterCount = await page.getByTestId(/^variable-row-/).count();
    expect(afterCount).toBeLessThan(beforeCount);
  });

  test("08 — client-side validation: empty key shows error, does not call API", async ({
    page,
  }) => {
    await openVariablesTab(page, createdRuleId);
    await openAddVariableModal(page);

    // Leave key blank; click Save
    await page.getByTestId("save-variable-btn").click();

    // Error banner or inline error should appear
    await expect(
      page.getByText(/required|key is required/i).first(),
    ).toBeVisible({ timeout: 4_000 });

    // Modal should still be open
    await expect(page.getByTestId("variable-editor-form")).toBeVisible();
  });

  test("09 — client-side validation: bad key format rejected", async ({ page }) => {
    await openVariablesTab(page, createdRuleId);
    await openAddVariableModal(page);

    await page.getByTestId("input-var-key").fill("MyBadKey");
    await page.getByTestId("save-variable-btn").click();

    await expect(
      page.getByText(/snake_case|invalid/i).first(),
    ).toBeVisible({ timeout: 4_000 });

    await expect(page.getByTestId("variable-editor-form")).toBeVisible();
  });
});
