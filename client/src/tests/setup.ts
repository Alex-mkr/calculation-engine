// Global Vitest setup. RTL's jest-dom matchers are wired here so individual
// tests don't have to remember to import them.
import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";

// Ensure React Testing Library unmounts components after each test even though
// we set globals=true (vitest doesn't auto-cleanup in jsdom mode in v4).
afterEach(() => {
  cleanup();
});
