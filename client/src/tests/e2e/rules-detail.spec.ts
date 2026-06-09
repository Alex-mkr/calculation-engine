// R5 E2E — Rule detail: breadcrumb, tabs, Rule Info edit + persist.
//
// Runs against the live dev stack (real backend + Postgres).
// The spec creates a rule via the backend API directly (no R4 UI dependency)
// and cleans it up at the end.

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
      `Backend at ${API}/healthz is not responding. ` +
        "Start the dev stack before running Playwright.",
    );
  }

  // Create a rule via the API so we own a known rule ID.
  const resp = await request.post(`${API}/v1/definitions`, {
    data: {
      key: `r5_e2e_${RUN_ID}`,
      name: `R5 E2E Rule ${RUN_ID}`,
      description: "Initial description from R5 spec",
      companyId: "CMP-R5",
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

async function waitForDetailPage(page: import("@playwright/test").Page, id: string) {
  await page.goto(`/rules/${id}`);
  // Wait for either the rule title or an error state to appear.
  await expect(page.getByTestId("rule-detail")).toBeVisible({ timeout: 20_000 });
}

// ─── Tests ────────────────────────────────────────────────────────────────────

test.describe("R5 — Rule detail", () => {
  test("01 — breadcrumb and rule name are visible", async ({ page }) => {
    await waitForDetailPage(page, createdRuleId);

    // Breadcrumb.
    await expect(page.getByTestId("breadcrumb-back")).toBeVisible();
    await expect(page.getByTestId("breadcrumb-back")).toContainText("All rules");

    // Rule title.
    await expect(page.getByTestId("rule-title")).toContainText(
      `R5 E2E Rule ${RUN_ID}`,
    );
  });

  test("02 — four tabs are visible", async ({ page }) => {
    await waitForDetailPage(page, createdRuleId);

    // The Tabs component renders items via the DS bundle; look for the labels
    // rendered by the Pixel Tabs component (text-based matching).
    await expect(page.getByText("Rule info")).toBeVisible();
    await expect(page.getByText("Variables")).toBeVisible();
    await expect(page.getByText("Logic setup")).toBeVisible();
    await expect(page.getByText("Evaluate")).toBeVisible();
  });

  test("03 — Rule info tab shows the form with pre-filled values", async ({
    page,
  }) => {
    await waitForDetailPage(page, createdRuleId);

    await expect(page.getByTestId("tab-rule-info")).toBeVisible({ timeout: 10_000 });
    // The description set during creation should appear.
    await expect(page.getByTestId("input-description")).toHaveValue(
      "Initial description from R5 spec",
    );
  });

  test("04 — editing description and blurring persists the value", async ({
    page,
    request,
  }) => {
    await waitForDetailPage(page, createdRuleId);

    await expect(page.getByTestId("tab-rule-info")).toBeVisible({ timeout: 10_000 });

    const newDesc = `Updated at ${RUN_ID}`;

    const ta = page.getByTestId("input-description");
    await ta.fill(newDesc);
    // Press Tab to move focus away — fires React onBlur reliably in Playwright.
    await ta.press("Tab");

    // Wait 1.5 s to cover debounce (400ms) + network round trip.
    // We then verify the change reached the backend directly before reloading.
    await page.waitForTimeout(1500);

    // Confirm via the backend API.
    const apiResp = await request.get(`${API}/v1/definitions/${createdRuleId}`);
    expect(apiResp.ok()).toBe(true);
    const body = (await apiResp.json()) as { description: string };
    expect(body.description).toBe(newDesc);

    // Refresh and confirm the UI re-hydrates from the persisted backend value.
    await page.reload();
    await expect(page.getByTestId("rule-detail")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("input-description")).toHaveValue(newDesc);
  });

  test("05 — clicking Variables tab shows the variables list", async ({ page }) => {
    await waitForDetailPage(page, createdRuleId);

    await page.getByText("Variables").click();
    await expect(page.getByTestId("tab-variables")).toBeVisible();
    // R6: shows the real Variables tab (list + Add variable button)
    await expect(page.getByTestId("add-variable-btn")).toBeVisible({ timeout: 10_000 });
  });

  test("06 — clicking Logic setup tab shows the real logic editor (R7+)", async ({ page }) => {
    await waitForDetailPage(page, createdRuleId);

    await page.getByRole("tab", { name: "Logic setup" }).click();
    await expect(page.getByTestId("tab-logic")).toBeVisible({ timeout: 10_000 });
    // R7 replaced the placeholder — the real Logic tab heading is visible
    await expect(page.getByTestId("tab-logic-heading")).toBeVisible({ timeout: 8_000 });
  });

  test("07 — clicking Evaluate tab shows the real evaluate panel (R8+)", async ({ page }) => {
    await waitForDetailPage(page, createdRuleId);

    await page.getByRole("tab", { name: "Evaluate" }).click();
    await expect(page.getByTestId("tab-evaluate")).toBeVisible({ timeout: 10_000 });
    // R8 replaced the placeholder — the Inputs card and "No result yet" are visible
    await expect(page.getByText("No result yet")).toBeVisible({ timeout: 8_000 });
  });

  test("08 — clicking the breadcrumb navigates back to /", async ({ page }) => {
    await waitForDetailPage(page, createdRuleId);

    await page.getByTestId("breadcrumb-back").click();
    await expect(page).toHaveURL("/", { timeout: 8_000 });
  });

  test("09 — 404 route shows the not-found empty state", async ({ page }) => {
    await page.goto("/rules/00000000-0000-0000-0000-000000000000");
    // Wait for DS + page.
    await expect(
      page.getByText("Rule not found").or(page.getByText("Failed to load rule")),
    ).toBeVisible({ timeout: 20_000 });
    // "Back to all rules" button should be present.
    await expect(page.getByText("Back to all rules")).toBeVisible();
  });

  test("10 — screenshot of rule detail page", async ({ page }) => {
    await waitForDetailPage(page, createdRuleId);

    await page.screenshot({
      path: path.join("src/tests/e2e/screenshots", "r5-rule-detail.png"),
      fullPage: true,
    });
  });
});
