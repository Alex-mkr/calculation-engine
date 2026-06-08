import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

// Vitest config for unit/component tests. We deliberately don't share
// next.config.ts here — the unit tests run in jsdom against plain React
// components and never go through Next's bundler.

const here = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      // Mirror tsconfig.json paths so imports written `@/lib/foo` resolve in tests too.
      "@": resolve(here, "src"),
    },
  },
  test: {
    globals: true,
    environment: "jsdom",
    css: false,
    setupFiles: ["./src/tests/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
    // Playwright specs live alongside but use a different runner.
    exclude: ["src/tests/e2e/**", "node_modules/**", ".next/**"],
    clearMocks: true,
    restoreMocks: true,
  },
});
