import { defineConfig, devices } from "@playwright/test";

// Playwright config for the variables UI smoke flow. We do NOT auto-start a
// webServer — the dev stack is launched externally by `./run.sh dev` (or by
// docker compose) so the same backend is reused for the variables CRUD path.
//
// Override the base URL with PLAYWRIGHT_BASE_URL if the stack runs on a
// non-default host/port.

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "./src/tests/e2e",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL,
    trace: "on-first-retry",
    actionTimeout: 10_000,
    navigationTimeout: 30_000,
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
