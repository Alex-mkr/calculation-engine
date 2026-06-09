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

    // All three endpoint paths render somewhere in the modal.
    const body = await page.textContent("body");
    expect(body).toContain("/v1/integration/rules");
    expect(body).toContain("/v1/integration/rules/{key}");
    expect(body).toContain("/v1/integration/rules/{key}/evaluate");

    // Every snippet has a Copy button.
    const copyButtons = page.getByTestId("copy-snippet");
    expect(await copyButtons.count()).toBeGreaterThanOrEqual(7);

    await page.screenshot({
      path: path.join("src/tests/e2e/screenshots", "integration-api-modal.png"),
      fullPage: true,
    });

    await page.getByTestId("api-modal-close").click();
    await expect(page.locator(".pxl-h2", { hasText: "Integration API" })).toBeHidden();
  });
});
