// api-docs.spec.ts — smoke + screenshot for the Integration API docs modal.

import * as path from "path";
import { expect, test } from "@playwright/test";

const API = process.env.PLAYWRIGHT_API_URL ?? "http://localhost:8080";

test.beforeAll(async ({ request }) => {
  const resp = await request.get(`${API}/healthz`).catch(() => null);
  if (!resp?.ok()) {
    throw new Error(
      `Backend at ${API}/healthz is not responding. Start the dev stack first.`,
    );
  }
});

test.describe("Integration API docs", () => {
  test("01 — opens from the top navbar and shows the three endpoints", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByTestId("open-api-docs-btn")).toBeVisible({
      timeout: 15_000,
    });
    await page.getByTestId("open-api-docs-btn").click();

    // The modal title is unique to the H2 (the button's text overlaps with the
    // modal title, so target the H2 class to disambiguate).
    await expect(
      page.locator(".pxl-h2", { hasText: "Integration API" }),
    ).toBeVisible();

    // All three endpoint paths render somewhere in the modal — the second and
    // third interpolate the selected/placeholder rule key, so we match a base
    // path plus an evaluate suffix.
    const body = await page.textContent("body");
    expect(body).toContain("/v1/integration/rules");
    expect(body).toMatch(/\/v1\/integration\/rules\/[A-Za-z0-9_]+/);
    expect(body).toMatch(/\/v1\/integration\/rules\/[A-Za-z0-9_]+\/evaluate/);

    // Every snippet has a Copy button (7+ across all three endpoints).
    const copyButtons = page.getByTestId("copy-snippet");
    expect(await copyButtons.count()).toBeGreaterThanOrEqual(7);

    // Monaco editor instances render (the wrapper applies our testId).
    const monacoBlocks = page.getByTestId("monaco-snippet");
    const monacoCount = await monacoBlocks.count();
    expect(monacoCount).toBeGreaterThanOrEqual(7);

    // Give Monaco's CDN bundle a beat to paint before screenshotting so the
    // syntax-highlighted text shows up in the captured image.
    await page.waitForTimeout(1500);

    await page.screenshot({
      path: path.join("src/tests/e2e/screenshots", "integration-api-modal.png"),
      fullPage: true,
    });

    await page.getByTestId("api-modal-close").click();
    await expect(page.locator(".pxl-h2", { hasText: "Integration API" })).toBeHidden();
  });
});
