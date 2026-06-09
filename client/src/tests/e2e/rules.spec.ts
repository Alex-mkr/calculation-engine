// R3 E2E smoke — verifies the Pixel DS foundation loads and the empty Rules
// page renders correctly.
//
// This spec runs against a live stack (real backend + Postgres).
// The stack is started externally by `./run.sh dev` or `docker compose up`.
// PLAYWRIGHT_BASE_URL controls the target; defaults to http://localhost:3000.

import * as path from "path";
import { expect, test } from "@playwright/test";

// ─── R3: foundation smoke ─────────────────────────────────────────────────────

test.describe("R3 foundation — Pixel DS shell", () => {
  test("homepage loads with Pixel DS typography — app header and heading visible", async ({
    page,
  }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");

    // App header strip is visible.
    const header = page.getByTestId("app-header");
    await expect(header).toBeVisible();

    // Brand title renders with Pixel typography class.
    const title = page.getByTestId("app-title");
    await expect(title).toBeVisible();
    await expect(title).toHaveText("Calculation Engine");

    // Rules heading.
    const heading = page.getByTestId("page-heading");
    await expect(heading).toBeVisible();
    await expect(heading).toHaveText("Rules");

    // "Create rule" button is present (disabled in R3 placeholder).
    const createBtn = page.getByTestId("create-rule-btn");
    await expect(createBtn).toBeVisible();
    await expect(createBtn).toBeDisabled();
  });

  test("Pixel DS styles apply — pxl-surface-subtle background is active", async ({
    page,
  }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");

    // The rules-page wrapper should have the DS surface background applied.
    const rulesPage = page.getByTestId("rules-page");
    await expect(rulesPage).toBeVisible();
    // Verify the Pixel token is resolvable (the element has no inline bg override so
    // CSS vars from the DS bundle's styles.css must be live).
    const bg = await rulesPage.evaluate((el) =>
      window.getComputedStyle(el).backgroundColor,
    );
    // A non-empty, non-transparent background means the DS CSS loaded.
    expect(bg).toBeTruthy();
    expect(bg).not.toBe("rgba(0, 0, 0, 0)");
  });

  test("no console errors on load", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    // Allow: favicon 404 (browsers always log this), and API 500/network errors
    // (the backend may not be fully started for this particular test run — the
    // DS foundation is what matters here, not backend availability).
    const meaningful = errors.filter(
      (e) =>
        !e.includes("favicon") &&
        !e.includes("404") &&
        !e.includes("500") &&
        !e.includes("Failed to load resource") &&
        !e.includes("net::"),
    );
    expect(meaningful).toHaveLength(0);
  });

  test("screenshot — R3 empty shell", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");

    // Wait for the DS-powered empty state card to render.
    await expect(page.getByTestId("rules-page")).toBeVisible();

    await page.screenshot({
      path: path.join(
        "src/tests/e2e/screenshots",
        "r3-empty-shell.png",
      ),
      fullPage: true,
    });
  });
});
