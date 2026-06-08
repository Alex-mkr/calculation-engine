// Tests for the company-id store. jsdom gives us localStorage + a real
// EventTarget so we can exercise the cross-instance change broadcast.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  COMPANY_EVENT_NAME,
  COMPANY_STORAGE_KEY,
  getCompanyId,
  onCompanyChange,
  setCompanyId,
} from "./company";

describe("company.ts", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });
  afterEach(() => {
    window.localStorage.clear();
  });

  describe("getCompanyId", () => {
    it("returns null when no value is set", () => {
      expect(getCompanyId()).toBeNull();
    });

    it("returns the stored value", () => {
      window.localStorage.setItem(COMPANY_STORAGE_KEY, "acme");
      expect(getCompanyId()).toBe("acme");
    });

    it("trims whitespace", () => {
      window.localStorage.setItem(COMPANY_STORAGE_KEY, "  acme  ");
      expect(getCompanyId()).toBe("acme");
    });

    it("treats whitespace-only as unset", () => {
      window.localStorage.setItem(COMPANY_STORAGE_KEY, "   ");
      expect(getCompanyId()).toBeNull();
    });
  });

  describe("setCompanyId", () => {
    it("persists and is readable round-trip", () => {
      setCompanyId("acme-co");
      expect(getCompanyId()).toBe("acme-co");
    });

    it("trims before persisting", () => {
      setCompanyId("  acme  ");
      expect(window.localStorage.getItem(COMPANY_STORAGE_KEY)).toBe("acme");
    });

    it("clears on null", () => {
      setCompanyId("acme");
      setCompanyId(null);
      expect(getCompanyId()).toBeNull();
      expect(window.localStorage.getItem(COMPANY_STORAGE_KEY)).toBeNull();
    });

    it("rejects whitespace-only as a clear (not a 'set whitespace')", () => {
      setCompanyId("acme");
      setCompanyId("   ");
      // The API-client refuses to send a request without a company; storing
      // whitespace would slip past that guard. Verify the store really cleared.
      expect(getCompanyId()).toBeNull();
    });

    it("fires the change event on set", () => {
      const listener = vi.fn();
      window.addEventListener(COMPANY_EVENT_NAME, listener);
      setCompanyId("acme");
      expect(listener).toHaveBeenCalledTimes(1);
      window.removeEventListener(COMPANY_EVENT_NAME, listener);
    });

    it("fires the change event on clear", () => {
      const listener = vi.fn();
      window.addEventListener(COMPANY_EVENT_NAME, listener);
      setCompanyId(null);
      expect(listener).toHaveBeenCalledTimes(1);
      window.removeEventListener(COMPANY_EVENT_NAME, listener);
    });
  });

  describe("onCompanyChange", () => {
    it("invokes the handler with the new value on set", () => {
      const handler = vi.fn();
      const unsub = onCompanyChange(handler);
      setCompanyId("acme");
      expect(handler).toHaveBeenCalledWith("acme");
      unsub();
    });

    it("invokes the handler with null on clear", () => {
      const handler = vi.fn();
      const unsub = onCompanyChange(handler);
      setCompanyId(null);
      expect(handler).toHaveBeenCalledWith(null);
      unsub();
    });

    it("stops listening after the teardown function is called", () => {
      const handler = vi.fn();
      const unsub = onCompanyChange(handler);
      unsub();
      setCompanyId("acme");
      expect(handler).not.toHaveBeenCalled();
    });

    it("survives multiple subscribers — each gets the event", () => {
      // Edge case: multiple useEffect mounts should all see the change.
      const a = vi.fn();
      const b = vi.fn();
      const ua = onCompanyChange(a);
      const ub = onCompanyChange(b);
      setCompanyId("acme");
      expect(a).toHaveBeenCalledTimes(1);
      expect(b).toHaveBeenCalledTimes(1);
      ua();
      ub();
    });
  });
});
