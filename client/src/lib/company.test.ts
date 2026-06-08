// Tests for the company-id source. The SPA is single-tenant — getCompanyId
// reads from NEXT_PUBLIC_COMPANY_ID (or defaults to "default"). The old
// localStorage-backed switching mechanism is gone; setCompanyId and
// onCompanyChange are no-op shims kept for source compatibility.

import { afterEach, describe, expect, it, vi } from "vitest";

import { getCompanyId, onCompanyChange, setCompanyId } from "./company";

describe("company.ts (single-tenant SPA)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("getCompanyId returns the default sentinel when no env override is set", () => {
    vi.stubEnv("NEXT_PUBLIC_COMPANY_ID", "");
    expect(getCompanyId()).toBe("default");
  });

  it("getCompanyId reads NEXT_PUBLIC_COMPANY_ID when present", () => {
    vi.stubEnv("NEXT_PUBLIC_COMPANY_ID", "acme");
    expect(getCompanyId()).toBe("acme");
  });

  it("getCompanyId trims whitespace from the env value", () => {
    vi.stubEnv("NEXT_PUBLIC_COMPANY_ID", "  acme  ");
    expect(getCompanyId()).toBe("acme");
  });

  it("getCompanyId never returns null — the SPA always has a tenant", () => {
    vi.stubEnv("NEXT_PUBLIC_COMPANY_ID", "  ");
    expect(getCompanyId()).toBe("default");
  });

  it("getCompanyId is SSR-safe — no window access", () => {
    // Stub away `window` to simulate the server environment. The function must
    // still return a usable value, ruling out the SSR/CSR mismatch the previous
    // localStorage-backed implementation suffered from.
    const realWindow = global.window;
    // @ts-expect-error — intentional simulation of an SSR environment.
    delete global.window;
    try {
      expect(getCompanyId()).toBe("default");
    } finally {
      global.window = realWindow;
    }
  });

  it("setCompanyId is a no-op (legacy shim)", () => {
    expect(() => setCompanyId("anything")).not.toThrow();
    // The fixed default still wins on the next read.
    expect(getCompanyId()).toBe("default");
  });

  it("onCompanyChange returns a teardown that does nothing", () => {
    const handler = vi.fn();
    const teardown = onCompanyChange(handler);
    expect(typeof teardown).toBe("function");
    expect(() => teardown()).not.toThrow();
    // Handler is never invoked — there are no events to receive.
    expect(handler).not.toHaveBeenCalled();
  });
});
