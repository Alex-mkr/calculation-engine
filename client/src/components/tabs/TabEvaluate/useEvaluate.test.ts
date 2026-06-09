// useEvaluate.test.ts — unit tests for the evaluate hook.
//
// Mocks the api layer so no network is needed.

import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";

import type { UIVariable } from "@/components/tabs/TabVariables/varTypeBridge";

// ─── API mock ────────────────────────────────────────────────────────────────

const mockEvaluatePreview = vi.fn();

vi.mock("@/lib/api", () => ({
  api: {
    definitions: {
      evaluatePreview: (...args: unknown[]) => mockEvaluatePreview(...args),
    },
    variables: {
      list: vi.fn(),
    },
  },
}));

// Import after mock
import { useEvaluate } from "./useEvaluate";

// ─── Helpers ─────────────────────────────────────────────────────────────────

function makeVars(overrides: Partial<UIVariable>[] = []): UIVariable[] {
  const defaults: UIVariable = {
    key: "sum_insured",
    type: "float",
    description: "",
    required: true,
    options: [],
    elements: [],
    fields: [],
  };
  return overrides.map((o) => ({ ...defaults, ...o }));
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("useEvaluate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("initialises with empty inputs and null result", () => {
    const vars = makeVars([{ key: "price", type: "float" }]);
    const { result } = renderHook(() => useEvaluate("def-1", vars));
    expect(result.current.result).toBeNull();
    expect(result.current.inputs["price"]).toBe("");
    expect(result.current.running).toBe(false);
  });

  it("initialises array_string inputs as []", () => {
    const vars = makeVars([{ key: "addons", type: "array_string" }]);
    const { result } = renderHook(() => useEvaluate("def-1", vars));
    expect(result.current.inputs["addons"]).toEqual([]);
  });

  it("initialises record_list inputs as []", () => {
    const vars = makeVars([{ key: "vehicles", type: "record_list" }]);
    const { result } = renderHook(() => useEvaluate("def-1", vars));
    expect(result.current.inputs["vehicles"]).toEqual([]);
  });

  it("setInput updates the input value", () => {
    const vars = makeVars([{ key: "price", type: "float" }]);
    const { result } = renderHook(() => useEvaluate("def-1", vars));
    act(() => {
      result.current.setInput("price", "500");
    });
    expect(result.current.inputs["price"]).toBe("500");
  });

  it("clear resets inputs and result", async () => {
    const vars = makeVars([{ key: "price", type: "float" }]);
    mockEvaluatePreview.mockResolvedValueOnce({ data: { value: "100.00" } });
    const { result } = renderHook(() => useEvaluate("def-1", vars));

    act(() => {
      result.current.setInput("price", "500");
    });
    await act(async () => {
      await result.current.run();
    });
    expect(result.current.result).not.toBeNull();

    act(() => {
      result.current.clear();
    });
    expect(result.current.inputs["price"]).toBe("");
    expect(result.current.result).toBeNull();
  });

  it("fillSample fills heuristic values", () => {
    const vars = makeVars([
      { key: "sum_insured", type: "float" },
      { key: "age", type: "float" },
      { key: "claims_count", type: "float" },
      { key: "other_rate", type: "float" },
    ]);
    const { result } = renderHook(() => useEvaluate("def-1", vars));
    act(() => {
      result.current.fillSample();
    });
    expect(result.current.inputs["sum_insured"]).toBe("200000");
    expect(result.current.inputs["age"]).toBe("3");
    expect(result.current.inputs["claims_count"]).toBe("0");
    expect(result.current.inputs["other_rate"]).toBe("100");
    expect(result.current.result).toBeNull();
  });

  it("run on success sets result.ok=true with value", async () => {
    const vars = makeVars([{ key: "price", type: "float" }]);
    mockEvaluatePreview.mockResolvedValueOnce({
      data: {
        value: "8125.00",
        trace: { branches: [], formula: "{sum_insured} * 0.025", value: "8125.00" },
      },
    });
    const { result } = renderHook(() => useEvaluate("def-1", vars));
    act(() => {
      result.current.setInput("price", "200000");
    });
    await act(async () => {
      await result.current.run();
    });

    expect(result.current.result?.ok).toBe(true);
    const res = result.current.result;
    if (res !== null && res.ok) {
      expect(res.value).toBe("8125.00");
      expect(res.trace?.formula).toBe("{sum_insured} * 0.025");
    }
  });

  it("run on 422 sets result.ok=false with error message", async () => {
    const vars = makeVars([{ key: "price", type: "float" }]);
    mockEvaluatePreview.mockResolvedValueOnce({
      error: {
        code: "MISSING_REQUIRED_VAR",
        message: "missing required variables: price",
        errors: [],
      },
    });
    const { result } = renderHook(() => useEvaluate("def-1", vars));
    await act(async () => {
      await result.current.run();
    });

    expect(result.current.result?.ok).toBe(false);
    const failRes = result.current.result;
    if (failRes !== null && !failRes.ok) {
      expect(failRes.error).toContain("MISSING_REQUIRED_VAR");
      expect(failRes.error).toContain("missing required variables: price");
    }
  });

  it("run passes float variables as numbers", async () => {
    const vars = makeVars([{ key: "price", type: "float" }]);
    mockEvaluatePreview.mockResolvedValueOnce({ data: { value: "1.00" } });
    const { result } = renderHook(() => useEvaluate("def-1", vars));
    act(() => {
      result.current.setInput("price", "42.5");
    });
    await act(async () => {
      await result.current.run();
    });

    const callArgs = mockEvaluatePreview.mock.calls[0] as [string, { variables: Record<string, unknown> }];
    expect(callArgs[1].variables["price"]).toBe(42.5);
  });

  it("run omits empty float inputs (does not send NaN)", async () => {
    const vars = makeVars([{ key: "price", type: "float" }]);
    mockEvaluatePreview.mockResolvedValueOnce({ data: { value: "0.00" } });
    const { result } = renderHook(() => useEvaluate("def-1", vars));
    // Leave price as "" (empty)
    await act(async () => {
      await result.current.run();
    });

    const callArgs = mockEvaluatePreview.mock.calls[0] as [string, { variables: Record<string, unknown> }];
    expect("price" in callArgs[1].variables).toBe(false);
  });

  it("run passes array_string variables as arrays", async () => {
    const vars = makeVars([{ key: "addons", type: "array_string", required: false }]);
    mockEvaluatePreview.mockResolvedValueOnce({ data: { value: "0.00" } });
    const { result } = renderHook(() => useEvaluate("def-1", vars));
    act(() => {
      result.current.setInput("addons", ["flood", "roadside"]);
    });
    await act(async () => {
      await result.current.run();
    });

    const callArgs = mockEvaluatePreview.mock.calls[0] as [string, { variables: Record<string, unknown> }];
    expect(callArgs[1].variables["addons"]).toEqual(["flood", "roadside"]);
  });

  it("run sends trace=true", async () => {
    const vars = makeVars([{ key: "x", type: "float" }]);
    mockEvaluatePreview.mockResolvedValueOnce({ data: { value: "1.00" } });
    const { result } = renderHook(() => useEvaluate("def-1", vars));
    act(() => {
      result.current.setInput("x", "1");
    });
    await act(async () => {
      await result.current.run();
    });

    const callArgs = mockEvaluatePreview.mock.calls[0] as [string, { trace: boolean }];
    expect(callArgs[1].trace).toBe(true);
  });

  it("fillSample fills enum_float with first option value", () => {
    const vars = makeVars([
      {
        key: "region",
        type: "enum_float",
        options: [
          { id: "o1", label: "Metro", value: "130" },
          { id: "o2", label: "Urban", value: "110" },
        ],
      },
    ]);
    const { result } = renderHook(() => useEvaluate("def-1", vars));
    act(() => {
      result.current.fillSample();
    });
    expect(result.current.inputs["region"]).toBe("130");
  });

  it("fillSample fills enum_string with first option value", () => {
    const vars = makeVars([
      {
        key: "coverage_type",
        type: "enum_string",
        options: [
          { id: "o1", label: "Comprehensive", value: "comprehensive" },
          { id: "o2", label: "Third Party Only", value: "third_party" },
        ],
      },
    ]);
    const { result } = renderHook(() => useEvaluate("def-1", vars));
    act(() => {
      result.current.fillSample();
    });
    expect(result.current.inputs["coverage_type"]).toBe("comprehensive");
  });
});
