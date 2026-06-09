"use client";

// useLogic — manages the logic tree state, auto-save (600ms debounce), and
// path-keyed error state for the TabLogic components.

import { useState, useCallback, useRef, useEffect } from "react";
import { api } from "@/lib/api";
import { uiToBackend, backendToUI, newLeaf, buildPathMap } from "./transform";
import type { UINode } from "./uiTypes";
import type { RuleNode } from "@/lib/api/types";
import type { DefinitionVariable } from "@/lib/api/definitions";

export type LogicStatus = "idle" | "saving" | "saved" | "error";

export interface UseLogicReturn {
  tree: UINode;
  status: LogicStatus;
  /** Errors keyed by UI node id, populated from backend path-keyed errors. */
  errorByNodeId: Map<string, string[]>;
  /** Errors keyed by backend path string, for the fallback banner display. */
  rawErrors: Array<{ path: string; message: string }>;
  setTree: (next: UINode) => void;
  validate: () => Promise<void>;
  publish: () => Promise<void>;
}

interface UseLogicOptions {
  definitionId: string;
  initialRuleTree: RuleNode | null | undefined;
  variables: DefinitionVariable[];
}

export function useLogic({
  definitionId,
  initialRuleTree,
  variables,
}: UseLogicOptions): UseLogicReturn {
  const [tree, setTreeState] = useState<UINode>(() =>
    initialRuleTree ? backendToUI(initialRuleTree) : newLeaf(""),
  );
  const [status, setStatus] = useState<LogicStatus>("idle");
  const [errorByNodeId, setErrorByNodeId] = useState<Map<string, string[]>>(
    new Map(),
  );
  const [rawErrors, setRawErrors] = useState<Array<{ path: string; message: string }>>([]);

  // Debounce timer ref — 600 ms after the last setTree call
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Track whether the component is still mounted
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // When initialRuleTree changes (e.g. after page load), re-sync the tree
  // only if there are no unsaved local edits (status === "idle").
  const initialTreeRef = useRef(initialRuleTree);
  useEffect(() => {
    if (initialRuleTree !== initialTreeRef.current) {
      initialTreeRef.current = initialRuleTree;
      setTreeState(initialRuleTree ? backendToUI(initialRuleTree) : newLeaf(""));
      setStatus("idle");
      setErrorByNodeId(new Map());
      setRawErrors([]);
    }
  }, [initialRuleTree]);

  const doSave = useCallback(
    async (currentTree: UINode) => {
      if (!mountedRef.current) return;
      setStatus("saving");
      setErrorByNodeId(new Map());
      setRawErrors([]);

      const backendNode = uiToBackend(currentTree);
      const result = await api.definitions.saveDraft(definitionId, {
        ruleTree: backendNode,
        variables,
      });

      if (!mountedRef.current) return;

      if (result.error) {
        setStatus("error");
        const errs = result.error.errors ?? [];
        if (errs.length > 0) {
          // Build path map from the current tree so we can paint errors
          const pathMap = buildPathMap(currentTree);
          const byNodeId = new Map<string, string[]>();
          const raw: Array<{ path: string; message: string }> = [];
          for (const e of errs) {
            raw.push({ path: e.path, message: e.message });
            const nodeId = pathMap.get(e.path);
            if (nodeId) {
              const existing = byNodeId.get(nodeId) ?? [];
              byNodeId.set(nodeId, [...existing, e.message]);
            }
          }
          setErrorByNodeId(byNodeId);
          setRawErrors(raw);
        }
      } else {
        setStatus("saved");
      }
    },
    [definitionId, variables],
  );

  const setTree = useCallback(
    (next: UINode) => {
      setTreeState(next);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        void doSave(next);
      }, 600);
    },
    [doSave],
  );

  const validate = useCallback(async () => {
    if (!mountedRef.current) return;
    setStatus("saving");
    const backendNode = uiToBackend(tree);
    const result = await api.definitions.validate(definitionId, {
      ruleTree: backendNode,
      variables,
    });
    if (!mountedRef.current) return;

    if (result.error) {
      setStatus("error");
      const errs = result.error.errors ?? [];
      const pathMap = buildPathMap(tree);
      const byNodeId = new Map<string, string[]>();
      const raw: Array<{ path: string; message: string }> = [];
      for (const e of errs) {
        raw.push({ path: e.path, message: e.message });
        const nodeId = pathMap.get(e.path);
        if (nodeId) {
          const existing = byNodeId.get(nodeId) ?? [];
          byNodeId.set(nodeId, [...existing, e.message]);
        }
      }
      setErrorByNodeId(byNodeId);
      setRawErrors(raw);
    } else if (result.data) {
      const d = result.data as { valid?: boolean; errors?: Array<{ path: string; message: string }> };
      if (d.valid === false || (d.errors && d.errors.length > 0)) {
        setStatus("error");
        const pathMap = buildPathMap(tree);
        const byNodeId = new Map<string, string[]>();
        const raw: Array<{ path: string; message: string }> = [];
        for (const e of (d.errors ?? [])) {
          raw.push({ path: e.path, message: e.message });
          const nodeId = pathMap.get(e.path);
          if (nodeId) {
            const existing = byNodeId.get(nodeId) ?? [];
            byNodeId.set(nodeId, [...existing, e.message]);
          }
        }
        setErrorByNodeId(byNodeId);
        setRawErrors(raw);
      } else {
        setStatus("saved");
      }
    }
  }, [definitionId, tree, variables]);

  const publish = useCallback(async () => {
    if (!mountedRef.current) return;
    setStatus("saving");
    const result = await api.definitions.publish(definitionId);
    if (!mountedRef.current) return;
    if (result.error) {
      setStatus("error");
    } else {
      setStatus("saved");
    }
  }, [definitionId]);

  return { tree, status, errorByNodeId, rawErrors, setTree, validate, publish };
}
