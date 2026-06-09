// Tests for useRuleDetail hook.
// Covers: debounce coalesce, saving→saved→idle transitions, error branch with
// field-keyed errors, retry.

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useRuleDetail } from "./useRuleDetail";
import { api } from "@/lib/api";
import type { RuleDetailData } from "./types";

// ─── Seed data ────────────────────────────────────────────────────────────────

const seed: RuleDetailData = {
  id: "rule-001",
  key: "test_rule",
  name: "Test Rule",
  description: "A test rule",
  companyId: "CMP-1",
  createdAt: "2024-01-01T00:00:00Z",
  variables: [],
  status: "draft",
};

// ─── Setup ────────────────────────────────────────────────────────────────────

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

// ─── Happy path ───────────────────────────────────────────────────────────────

describe("useRuleDetail — happy path", () => {
  it("starts in idle status with the initial rule", () => {
    const { result } = renderHook(() => useRuleDetail(seed));
    expect(result.current.rule).toEqual(seed);
    expect(result.current.status).toBe("idle");
    expect(result.current.fieldErrors).toEqual({});
  });

  it("transitions idle → saving → saved → idle", async () => {
    const updated = { ...seed, name: "Updated Name" };
    vi.spyOn(api.definitions, "update").mockResolvedValueOnce({
      data: updated,
    });

    const { result } = renderHook(() => useRuleDetail(seed));

    act(() => {
      result.current.save({ name: "Updated Name" });
    });

    // While debounce timer is pending, status is still idle (optimistic UI
    // applied, but API not called yet).
    expect(result.current.rule.name).toBe("Updated Name");
    expect(result.current.status).toBe("idle");

    // Flush the debounce timer.
    await act(async () => {
      vi.advanceTimersByTime(400);
      // Let the microtasks from the async flush complete.
      await Promise.resolve();
    });

    expect(result.current.status).toBe("saved");

    // Flash timer: after 1500ms status goes back to idle.
    await act(async () => {
      vi.advanceTimersByTime(1500);
    });

    expect(result.current.status).toBe("idle");
  });

  it("replaces rule state with server response on success", async () => {
    const serverRule = { ...seed, name: "Server Name", description: "from server" };
    vi.spyOn(api.definitions, "update").mockResolvedValueOnce({
      data: serverRule,
    });

    const { result } = renderHook(() => useRuleDetail(seed));

    act(() => {
      result.current.save({ name: "Client Name" });
    });

    await act(async () => {
      vi.advanceTimersByTime(400);
      await Promise.resolve();
    });

    // The server response wins over the optimistic update.
    expect(result.current.rule.name).toBe("Server Name");
    expect(result.current.rule.description).toBe("from server");
  });
});

// ─── Debounce coalesce ────────────────────────────────────────────────────────

describe("useRuleDetail — debounce coalesce", () => {
  it("collapses multiple rapid saves into one PUT call", async () => {
    const spy = vi.spyOn(api.definitions, "update").mockResolvedValue({
      data: seed,
    });

    const { result } = renderHook(() => useRuleDetail(seed));

    act(() => {
      result.current.save({ name: "A" });
      result.current.save({ name: "B" });
      result.current.save({ name: "C" });
    });

    await act(async () => {
      vi.advanceTimersByTime(400);
      await Promise.resolve();
    });

    // Only one PUT despite three saves.
    expect(spy).toHaveBeenCalledTimes(1);
    // The last name wins.
    const [, patch] = spy.mock.calls[0];
    expect(patch.name).toBe("C");
  });

  it("merges patches from different fields into a single PUT", async () => {
    const spy = vi.spyOn(api.definitions, "update").mockResolvedValue({
      data: seed,
    });

    const { result } = renderHook(() => useRuleDetail(seed));

    act(() => {
      result.current.save({ name: "New name" });
      result.current.save({ description: "New desc" });
    });

    await act(async () => {
      vi.advanceTimersByTime(400);
      await Promise.resolve();
    });

    expect(spy).toHaveBeenCalledTimes(1);
    const [, patch] = spy.mock.calls[0];
    expect(patch.name).toBe("New name");
    expect(patch.description).toBe("New desc");
  });
});

// ─── Error branch ─────────────────────────────────────────────────────────────

describe("useRuleDetail — error branch", () => {
  it("sets status to error on network failure", async () => {
    vi.spyOn(api.definitions, "update").mockResolvedValueOnce({
      error: {
        code: "NETWORK",
        message: "network request failed",
        errors: [],
      },
    });

    const { result } = renderHook(() => useRuleDetail(seed));

    act(() => {
      result.current.save({ name: "Boom" });
    });

    await act(async () => {
      vi.advanceTimersByTime(400);
      await Promise.resolve();
    });

    expect(result.current.status).toBe("error");
    // Status stays error (doesn't auto-reset to idle).
    await act(async () => {
      vi.advanceTimersByTime(2000);
    });
    expect(result.current.status).toBe("error");
  });

  it("populates field-keyed errors from 422 envelope", async () => {
    vi.spyOn(api.definitions, "update").mockResolvedValueOnce({
      error: {
        code: "VALIDATION_FAILED",
        message: "field errors",
        errors: [
          { path: "name", code: "REQUIRED", message: "Name is required." },
          { path: "companyId", code: "REQUIRED", message: "Company ID is required." },
        ],
      },
    });

    const { result } = renderHook(() => useRuleDetail(seed));

    act(() => {
      result.current.save({ name: "" });
    });

    await act(async () => {
      vi.advanceTimersByTime(400);
      await Promise.resolve();
    });

    expect(result.current.status).toBe("error");
    expect(result.current.fieldErrors.name).toBe("Name is required.");
    expect(result.current.fieldErrors.companyId).toBe("Company ID is required.");
  });

  it("retry re-submits the pending patch immediately", async () => {
    // First call fails.
    vi.spyOn(api.definitions, "update")
      .mockResolvedValueOnce({
        error: { code: "NETWORK", message: "fail", errors: [] },
      })
      // Second call (retry) succeeds.
      .mockResolvedValueOnce({ data: { ...seed, name: "Retry name" } });

    const { result } = renderHook(() => useRuleDetail(seed));

    act(() => {
      result.current.save({ name: "Retry name" });
    });

    await act(async () => {
      vi.advanceTimersByTime(400);
      await Promise.resolve();
    });
    expect(result.current.status).toBe("error");

    // Call retry.
    await act(async () => {
      result.current.retry();
      await Promise.resolve();
    });

    expect(result.current.status).toBe("saved");
  });

  it("clears field errors on the next successful save", async () => {
    vi.spyOn(api.definitions, "update")
      .mockResolvedValueOnce({
        error: {
          code: "VALIDATION_FAILED",
          message: "bad",
          errors: [{ path: "name", code: "REQUIRED", message: "Required." }],
        },
      })
      .mockResolvedValueOnce({ data: seed });

    const { result } = renderHook(() => useRuleDetail(seed));

    act(() => {
      result.current.save({ name: "" });
    });
    await act(async () => {
      vi.advanceTimersByTime(400);
      await Promise.resolve();
    });
    expect(result.current.fieldErrors.name).toBeTruthy();

    act(() => {
      result.current.save({ name: "Fixed" });
    });
    await act(async () => {
      vi.advanceTimersByTime(400);
      await Promise.resolve();
    });
    expect(result.current.fieldErrors.name).toBeUndefined();
    expect(result.current.status).toBe("saved");
  });
});

// ─── Edge cases ───────────────────────────────────────────────────────────────

describe("useRuleDetail — edge cases", () => {
  it("saves are correctly separated when debounce expires between calls", async () => {
    const spy = vi.spyOn(api.definitions, "update").mockResolvedValue({
      data: seed,
    });

    const { result } = renderHook(() => useRuleDetail(seed));

    // First save then full debounce.
    act(() => {
      result.current.save({ name: "First" });
    });
    await act(async () => {
      vi.advanceTimersByTime(400);
      await Promise.resolve();
    });

    // Second save after first debounce has fired.
    act(() => {
      result.current.save({ description: "Second" });
    });
    await act(async () => {
      vi.advanceTimersByTime(400);
      await Promise.resolve();
    });

    expect(spy).toHaveBeenCalledTimes(2);
  });
});
