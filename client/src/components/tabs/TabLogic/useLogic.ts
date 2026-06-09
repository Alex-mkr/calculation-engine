"use client";

// useLogic — manages the logic tree state and explicit Save / Validate against
// the backend. The tab no longer auto-saves on change; the user must click
// Save (or Validate to dry-run). `dirty` tracks unsaved edits.

import { useState, useCallback, useRef, useEffect } from "react";
import { api } from "@/lib/api";
import { uiToBackend, backendToUI, newLeaf, buildPathMap } from "./transform";
import type { UINode } from "./uiTypes";
import type { RuleNode } from "@/lib/api/types";
import type { DefinitionVariable } from "@/lib/api/definitions";

export type LogicStatus =
  | "idle"
  | "saving"
  | "saved"
  | "error"
  | "publishing"
  | "published";

export interface PublishedSummary {
  version: number;
  createdAt: string;
}

export interface UseLogicReturn {
  tree: UINode;
  status: LogicStatus;
  /** True when the local tree differs from the last successful save. */
  dirty: boolean;
  /** Errors keyed by UI node id, populated from backend path-keyed errors. */
  errorByNodeId: Map<string, string[]>;
  /** Errors keyed by backend path string, for the fallback banner display. */
  rawErrors: Array<{ path: string; message: string }>;
  /** Most recently published version, if any. */
  published: PublishedSummary | null;
  /** True while a draft exists that hasn't been promoted to a version yet. */
  hasDraft: boolean;
  setTree: (next: UINode) => void;
  save: () => Promise<void>;
  validate: () => Promise<void>;
  publish: () => Promise<void>;
}

interface UseLogicOptions {
  definitionId: string;
  initialRuleTree: RuleNode | null | undefined;
  variables: DefinitionVariable[];
  initialPublished?: PublishedSummary | null;
  initialHasDraft?: boolean;
}

export function useLogic({
  definitionId,
  initialRuleTree,
  variables,
  initialPublished = null,
  initialHasDraft = false,
}: UseLogicOptions): UseLogicReturn {
  const [tree, setTreeState] = useState<UINode>(() =>
    initialRuleTree ? backendToUI(initialRuleTree) : newLeaf(""),
  );
  const [status, setStatus] = useState<LogicStatus>("idle");
  const [dirty, setDirty] = useState(false);
  const [errorByNodeId, setErrorByNodeId] = useState<Map<string, string[]>>(
    new Map(),
  );
  const [rawErrors, setRawErrors] = useState<Array<{ path: string; message: string }>>([]);
  const [published, setPublished] = useState<PublishedSummary | null>(initialPublished);
  const [hasDraft, setHasDraft] = useState<boolean>(initialHasDraft);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Re-sync from server only on a genuinely new initialRuleTree reference
  // *and* only when there are no unsaved local edits. This prevents the
  // parent's re-render (e.g. after a Rule Info save) from clobbering an
  // in-progress formula edit.
  const initialTreeRef = useRef(initialRuleTree);
  useEffect(() => {
    if (initialRuleTree !== initialTreeRef.current) {
      initialTreeRef.current = initialRuleTree;
      if (!dirty) {
        setTreeState(
          initialRuleTree ? backendToUI(initialRuleTree) : newLeaf(""),
        );
        setStatus("idle");
        setErrorByNodeId(new Map());
        setRawErrors([]);
      }
    }
  }, [initialRuleTree, dirty]);

  const setTree = useCallback((next: UINode) => {
    setTreeState(next);
    setDirty(true);
    // Don't clear errors on each keystroke — the red outlines stay until the
    // user clicks Save again. Clearing on change would leave the user guessing
    // what changed without re-validating.
  }, []);

  const applyErrors = useCallback(
    (errs: Array<{ path: string; message: string }>, treeForPath: UINode) => {
      const pathMap = buildPathMap(treeForPath);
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
    },
    [],
  );

  const save = useCallback(async () => {
    if (!mountedRef.current) return;
    setStatus("saving");
    setErrorByNodeId(new Map());
    setRawErrors([]);

    const backendNode = uiToBackend(tree);
    const result = await api.definitions.saveDraft(definitionId, {
      ruleTree: backendNode,
    });

    if (!mountedRef.current) return;

    if (result.error) {
      setStatus("error");
      const errs = result.error.errors ?? [];
      if (errs.length === 0 && result.error.message) {
        setRawErrors([{ path: "", message: result.error.message }]);
      } else {
        applyErrors(errs, tree);
      }
      return;
    }

    setStatus("saved");
    setDirty(false);
    // After a successful save the open draft contains the just-saved tree.
    // Surface that to the UI so the Publish button enables.
    setHasDraft(true);
  }, [definitionId, tree, applyErrors]);

  const validate = useCallback(async () => {
    if (!mountedRef.current) return;
    setStatus("saving");
    const backendNode = uiToBackend(tree);
    const result = await api.definitions.validate(definitionId, {
      ruleTree: backendNode,
    });
    if (!mountedRef.current) return;

    if (result.error) {
      setStatus("error");
      const errs = result.error.errors ?? [];
      applyErrors(errs, tree);
      return;
    }
    const d = result.data as { valid?: boolean; errors?: Array<{ path: string; message: string }> };
    if (d.valid === false || (d.errors && d.errors.length > 0)) {
      setStatus("error");
      applyErrors(d.errors ?? [], tree);
    } else {
      setStatus("saved");
      setErrorByNodeId(new Map());
      setRawErrors([]);
    }
  }, [definitionId, tree, applyErrors]);

  const publish = useCallback(async () => {
    if (!mountedRef.current) return;
    setStatus("publishing");
    setErrorByNodeId(new Map());
    setRawErrors([]);

    const result = await api.definitions.publish(definitionId);
    if (!mountedRef.current) return;

    if (result.error) {
      setStatus("error");
      const errs = result.error.errors ?? [];
      if (errs.length === 0 && result.error.message) {
        setRawErrors([{ path: "", message: result.error.message }]);
      } else {
        applyErrors(errs, tree);
      }
      return;
    }

    // The publish response is the now-immutable version row.
    // backend serialises it as VersionResponse { version, createdAt, status }.
    const data = result.data as unknown as {
      version?: number;
      createdAt?: string;
    };
    if (typeof data.version === "number") {
      setPublished({
        version: data.version,
        createdAt: data.createdAt ?? "",
      });
    }
    // Publishing transitions the row from draft → published, so there's no
    // open draft anymore. The user must Save again to create the next draft.
    setHasDraft(false);
    setStatus("published");
  }, [definitionId, tree, applyErrors]);

  // Silence unused-variable lint on the variables parameter — kept on the
  // signature because callers pass it for future use (per-variable error
  // highlighting tied to a re-validation pass).
  void variables;

  return {
    tree,
    status,
    dirty,
    errorByNodeId,
    rawErrors,
    published,
    hasDraft,
    setTree,
    save,
    validate,
    publish,
  };
}
