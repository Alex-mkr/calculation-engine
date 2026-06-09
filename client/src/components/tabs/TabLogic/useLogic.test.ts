// useLogic.test.ts — Vitest unit tests for the auto-save and validation logic.
// Uses real timers so waitFor works without deadlock.

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { useLogic } from "./useLogic";
import { newLeaf, newBranch, newGroup } from "./uiTypes";

// ─── Mock the API client ──────────────────────────────────────────────────────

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

// ─── Initial state tests (synchronous, no debounce needed) ───────────────────

describe("useLogic — initial state", () => {
  it("starts with idle status", () => {
    const { result } = renderHook(() =>
      useLogic({ definitionId: "def-1", initialRuleTree: null, variables: [] }),
    );
    expect(result.current.status).toBe("idle");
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

  it("starts with empty errorByNodeId", () => {
    const { result } = renderHook(() =>
      useLogic({ definitionId: "def-1", initialRuleTree: null, variables: [] }),
    );
    expect(result.current.errorByNodeId.size).toBe(0);
  });

  it("starts with empty rawErrors", () => {
    const { result } = renderHook(() =>
      useLogic({ definitionId: "def-1", initialRuleTree: null, variables: [] }),
    );
    expect(result.current.rawErrors).toHaveLength(0);
  });
});

// ─── Debounce tests (use real timers, just wait 700ms) ───────────────────────

describe("useLogic — auto-save debounce", () => {
  it(
    "calls saveDraft after 600ms debounce",
    async () => {
      const { result } = renderHook(() =>
        useLogic({ definitionId: "def-1", initialRuleTree: null, variables: [] }),
      );

      act(() => {
        result.current.setTree(newLeaf("42"));
      });

      // Not called yet
      expect(mockSaveDraft).not.toHaveBeenCalled();

      // Wait for debounce + async resolution (600ms + slack)
      await new Promise((r) => setTimeout(r, 700));

      await waitFor(() => expect(mockSaveDraft).toHaveBeenCalledOnce(), { timeout: 2000 });
      expect(mockSaveDraft).toHaveBeenCalledWith(
        "def-1",
        expect.objectContaining({
          ruleTree: expect.objectContaining({ kind: "formula" }),
        }),
      );
    },
    3000,
  );

  it(
    "collapses rapid calls into one save",
    async () => {
      const { result } = renderHook(() =>
        useLogic({ definitionId: "def-1", initialRuleTree: null, variables: [] }),
      );

      act(() => {
        result.current.setTree(newLeaf("1"));
      });
      act(() => {
        result.current.setTree(newLeaf("12"));
      });
      act(() => {
        result.current.setTree(newLeaf("123"));
      });

      await new Promise((r) => setTimeout(r, 700));
      await waitFor(() => expect(mockSaveDraft).toHaveBeenCalledOnce(), { timeout: 2000 });
    },
    3000,
  );

  it(
    "transitions status to saving then saved on success",
    async () => {
      mockSaveDraft.mockResolvedValue({ data: {} });
      const { result } = renderHook(() =>
        useLogic({ definitionId: "def-1", initialRuleTree: null, variables: [] }),
      );

      act(() => {
        result.current.setTree(newLeaf("42"));
      });

      await new Promise((r) => setTimeout(r, 700));
      await waitFor(() => expect(result.current.status).toBe("saved"), { timeout: 3000 });
    },
    5000,
  );

  it(
    "transitions status to error on save failure",
    async () => {
      mockSaveDraft.mockResolvedValue({
        error: { code: "VALIDATION_FAILED", message: "bad", errors: [] },
      });
      const { result } = renderHook(() =>
        useLogic({ definitionId: "def-1", initialRuleTree: null, variables: [] }),
      );

      act(() => {
        result.current.setTree(newLeaf("bad expr"));
      });

      await new Promise((r) => setTimeout(r, 700));
      await waitFor(() => expect(result.current.status).toBe("error"), { timeout: 3000 });
    },
    5000,
  );
});

// ─── Error path mapping ───────────────────────────────────────────────────────

describe("useLogic — error path mapping", () => {
  it(
    "populates rawErrors when backend returns validation errors",
    async () => {
      mockSaveDraft.mockResolvedValue({
        error: {
          code: "VALIDATION_FAILED",
          message: "validation failed",
          errors: [
            {
              path: "some.unknown.path",
              code: "ERR",
              message: "Something went wrong",
            },
          ],
        },
      });

      const { result } = renderHook(() =>
        useLogic({ definitionId: "def-1", initialRuleTree: null, variables: [] }),
      );

      act(() => {
        result.current.setTree(newLeaf("x"));
      });

      await new Promise((r) => setTimeout(r, 700));
      await waitFor(
        () => expect(result.current.rawErrors.length).toBeGreaterThan(0),
        { timeout: 3000 },
      );
      expect(result.current.rawErrors[0].path).toBe("some.unknown.path");
      expect(result.current.rawErrors[0].message).toBe("Something went wrong");
    },
    5000,
  );

  it(
    "clears errors on successful subsequent save",
    async () => {
      // First save fails
      mockSaveDraft.mockResolvedValueOnce({
        error: {
          code: "VALIDATION_FAILED",
          message: "validation failed",
          errors: [{ path: "x", code: "E", message: "bad" }],
        },
      });
      // Second save succeeds
      mockSaveDraft.mockResolvedValue({ data: {} });

      const { result } = renderHook(() =>
        useLogic({ definitionId: "def-1", initialRuleTree: null, variables: [] }),
      );

      act(() => {
        result.current.setTree(newLeaf("x"));
      });
      await new Promise((r) => setTimeout(r, 700));
      await waitFor(() => expect(result.current.status).toBe("error"), { timeout: 3000 });

      act(() => {
        result.current.setTree(newLeaf("42"));
      });
      await new Promise((r) => setTimeout(r, 700));
      await waitFor(() => expect(result.current.status).toBe("saved"), { timeout: 3000 });
      expect(result.current.rawErrors).toHaveLength(0);
    },
    10000,
  );
});

// ─── validate() ──────────────────────────────────────────────────────────────

describe("useLogic — validate()", () => {
  it(
    "calls POST validate and sets saved on success",
    async () => {
      mockValidate.mockResolvedValue({
        data: { valid: true, errors: [] },
      });

      const { result } = renderHook(() =>
        useLogic({ definitionId: "def-1", initialRuleTree: null, variables: [] }),
      );

      await act(async () => {
        await result.current.validate();
      });

      expect(mockValidate).toHaveBeenCalledOnce();
      await waitFor(() => expect(result.current.status).toBe("saved"), { timeout: 3000 });
    },
    5000,
  );

  it(
    "sets error status when validate returns errors",
    async () => {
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

      await waitFor(() => expect(result.current.status).toBe("error"), { timeout: 3000 });
      expect(result.current.rawErrors.length).toBeGreaterThan(0);
    },
    5000,
  );
});

// ─── Branch tree conversion ───────────────────────────────────────────────────

describe("useLogic — branch tree", () => {
  it(
    "converts a branch tree to a conditional when saving",
    async () => {
      const branch = newBranch();
      branch.condition = { ...newGroup("AND"), children: [] };
      branch.then = newLeaf("100");
      branch.otherwise = newLeaf("0");

      const { result } = renderHook(() =>
        useLogic({ definitionId: "def-1", initialRuleTree: null, variables: [] }),
      );

      act(() => {
        result.current.setTree(branch);
      });

      await new Promise((r) => setTimeout(r, 700));
      await waitFor(() => expect(mockSaveDraft).toHaveBeenCalledOnce(), { timeout: 2000 });

      expect(mockSaveDraft).toHaveBeenCalledWith(
        "def-1",
        expect.objectContaining({
          ruleTree: expect.objectContaining({ kind: "conditional" }),
        }),
      );
    },
    5000,
  );
});
