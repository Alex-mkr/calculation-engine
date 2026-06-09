// useLogic.test.ts — Vitest unit tests for the explicit Save / Validate hook.
// The hook no longer auto-saves; setTree only marks `dirty=true`.

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { useLogic } from "./useLogic";
import { newLeaf, newBranch, newGroup } from "./uiTypes";

const mockSaveDraft = vi.fn();
const mockValidate = vi.fn();
const mockPublish = vi.fn();

vi.mock("@/lib/api", () => ({
  api: {
    definitions: {
      saveDraft: (...args: unknown[]) => mockSaveDraft(...args),
      validate: (...args: unknown[]) => mockValidate(...args),
      publish: (...args: unknown[]) => mockPublish(...args),
    },
  },
}));

beforeEach(() => {
  mockSaveDraft.mockResolvedValue({ data: {} });
  mockValidate.mockResolvedValue({ data: { valid: true, errors: [] } });
  mockPublish.mockResolvedValue({ data: {} });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("useLogic — initial state", () => {
  it("starts with idle status and dirty=false", () => {
    const { result } = renderHook(() =>
      useLogic({ definitionId: "def-1", initialRuleTree: null, variables: [] }),
    );
    expect(result.current.status).toBe("idle");
    expect(result.current.dirty).toBe(false);
  });

  it("initialises tree from a null ruleTree as a leaf", () => {
    const { result } = renderHook(() =>
      useLogic({ definitionId: "def-1", initialRuleTree: null, variables: [] }),
    );
    expect(result.current.tree.kind).toBe("leaf");
  });

  it("initialises tree from a backend formula node", () => {
    const { result } = renderHook(() =>
      useLogic({
        definitionId: "def-1",
        initialRuleTree: { kind: "formula", formula: { expr: "{x} + 1" } },
        variables: [],
      }),
    );
    const tree = result.current.tree;
    expect(tree.kind).toBe("leaf");
    if (tree.kind === "leaf") expect(tree.formula).toBe("{x} + 1");
  });

  it("starts with empty errorByNodeId and rawErrors", () => {
    const { result } = renderHook(() =>
      useLogic({ definitionId: "def-1", initialRuleTree: null, variables: [] }),
    );
    expect(result.current.errorByNodeId.size).toBe(0);
    expect(result.current.rawErrors).toHaveLength(0);
  });
});

describe("useLogic — setTree marks dirty without saving", () => {
  it("does NOT call saveDraft when setTree fires", async () => {
    const { result } = renderHook(() =>
      useLogic({ definitionId: "def-1", initialRuleTree: null, variables: [] }),
    );

    act(() => {
      result.current.setTree(newLeaf("42"));
    });
    // Give any stray timers a chance to fire — there should be none.
    await new Promise((r) => setTimeout(r, 100));

    expect(mockSaveDraft).not.toHaveBeenCalled();
    expect(result.current.dirty).toBe(true);
  });

  it("rapid setTree calls leave dirty true and no save fired", async () => {
    const { result } = renderHook(() =>
      useLogic({ definitionId: "def-1", initialRuleTree: null, variables: [] }),
    );
    act(() => result.current.setTree(newLeaf("1")));
    act(() => result.current.setTree(newLeaf("12")));
    act(() => result.current.setTree(newLeaf("123")));
    await new Promise((r) => setTimeout(r, 100));
    expect(mockSaveDraft).not.toHaveBeenCalled();
    expect(result.current.dirty).toBe(true);
  });
});

describe("useLogic — explicit save()", () => {
  it("posts the current tree and resets dirty on success", async () => {
    const { result } = renderHook(() =>
      useLogic({ definitionId: "def-1", initialRuleTree: null, variables: [] }),
    );

    act(() => result.current.setTree(newLeaf("42")));
    await act(async () => {
      await result.current.save();
    });

    expect(mockSaveDraft).toHaveBeenCalledOnce();
    expect(mockSaveDraft).toHaveBeenCalledWith(
      "def-1",
      expect.objectContaining({
        ruleTree: expect.objectContaining({ kind: "formula" }),
      }),
    );
    await waitFor(() => expect(result.current.status).toBe("saved"));
    expect(result.current.dirty).toBe(false);
  });

  it("sets status=error and preserves dirty on save failure", async () => {
    mockSaveDraft.mockResolvedValue({
      error: {
        code: "VALIDATION_FAILED",
        message: "bad",
        errors: [{ path: "root.formula", code: "E", message: "broken" }],
      },
    });
    const { result } = renderHook(() =>
      useLogic({ definitionId: "def-1", initialRuleTree: null, variables: [] }),
    );

    act(() => result.current.setTree(newLeaf("bad expr")));
    await act(async () => {
      await result.current.save();
    });

    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current.dirty).toBe(true);
    expect(result.current.rawErrors.length).toBeGreaterThan(0);
    expect(result.current.rawErrors[0].path).toBe("root.formula");
  });

  it("a second successful save clears prior errors", async () => {
    mockSaveDraft.mockResolvedValueOnce({
      error: {
        code: "VALIDATION_FAILED",
        message: "bad",
        errors: [{ path: "x", code: "E", message: "bad" }],
      },
    });
    mockSaveDraft.mockResolvedValueOnce({ data: {} });

    const { result } = renderHook(() =>
      useLogic({ definitionId: "def-1", initialRuleTree: null, variables: [] }),
    );

    act(() => result.current.setTree(newLeaf("x")));
    await act(async () => {
      await result.current.save();
    });
    await waitFor(() => expect(result.current.status).toBe("error"));

    act(() => result.current.setTree(newLeaf("42")));
    await act(async () => {
      await result.current.save();
    });
    await waitFor(() => expect(result.current.status).toBe("saved"));
    expect(result.current.rawErrors).toHaveLength(0);
    expect(result.current.dirty).toBe(false);
  });
});

describe("useLogic — validate()", () => {
  it("sets saved on a clean validation pass", async () => {
    const { result } = renderHook(() =>
      useLogic({ definitionId: "def-1", initialRuleTree: null, variables: [] }),
    );
    await act(async () => {
      await result.current.validate();
    });
    expect(mockValidate).toHaveBeenCalledOnce();
    await waitFor(() => expect(result.current.status).toBe("saved"));
  });

  it("sets error status when validate returns errors", async () => {
    mockValidate.mockResolvedValue({
      data: {
        valid: false,
        errors: [{ path: "x", code: "E", message: "bad" }],
      },
    });
    const { result } = renderHook(() =>
      useLogic({ definitionId: "def-1", initialRuleTree: null, variables: [] }),
    );
    await act(async () => {
      await result.current.validate();
    });
    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current.rawErrors.length).toBeGreaterThan(0);
  });
});

describe("useLogic — branch tree", () => {
  it("converts a branch tree to a conditional when saving", async () => {
    const branch = newBranch();
    branch.condition = { ...newGroup("AND"), children: [] };
    branch.then = newLeaf("100");
    branch.otherwise = newLeaf("0");

    const { result } = renderHook(() =>
      useLogic({ definitionId: "def-1", initialRuleTree: null, variables: [] }),
    );

    act(() => result.current.setTree(branch));
    await act(async () => {
      await result.current.save();
    });

    expect(mockSaveDraft).toHaveBeenCalledOnce();
    expect(mockSaveDraft).toHaveBeenCalledWith(
      "def-1",
      expect.objectContaining({
        ruleTree: expect.objectContaining({ kind: "conditional" }),
      }),
    );
  });
});
