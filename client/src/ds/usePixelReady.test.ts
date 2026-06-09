// Tests for the usePixelReady hook.
// These run in jsdom so window exists but window.MekariPixelDesignSystem_513218
// is not set by default.

import { describe, it, expect, vi, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { usePixelReady } from "./usePixelReady";

// Cleanup the global after each test.
afterEach(() => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  delete (window as any).MekariPixelDesignSystem_513218;
  vi.useRealTimers();
});

describe("usePixelReady — positive", () => {
  it("returns true immediately when the DS is already on window at mount", () => {
    // Simulate bundle loaded before hook initialises.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).MekariPixelDesignSystem_513218 = { Button: () => null };

    const { result } = renderHook(() => usePixelReady());
    expect(result.current).toBe(true);
  });

  it("returns true after the interval detects the DS arriving post-mount", async () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => usePixelReady());

    // Initially false — DS not yet on window.
    expect(result.current).toBe(false);

    // Simulate the DS bundle loading after 100ms.
    act(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (window as any).MekariPixelDesignSystem_513218 = { Button: () => null };
      vi.advanceTimersByTime(100);
    });

    expect(result.current).toBe(true);
  });
});

describe("usePixelReady — negative", () => {
  it("returns false when the DS is not on window", () => {
    const { result } = renderHook(() => usePixelReady());
    expect(result.current).toBe(false);
  });
});

describe("usePixelReady — edge cases", () => {
  it("cleanup clears the interval on unmount", () => {
    vi.useFakeTimers();
    const clearSpy = vi.spyOn(globalThis, "clearInterval");
    const { unmount } = renderHook(() => usePixelReady());
    unmount();
    expect(clearSpy).toHaveBeenCalled();
    clearSpy.mockRestore();
  });
});
