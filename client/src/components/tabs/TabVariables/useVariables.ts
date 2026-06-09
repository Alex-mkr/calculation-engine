"use client";

// useVariables — owns the list of variables for a rule definition.
// Kept separate from useRuleDetail so neither hook grows two concerns.

import { useState, useCallback, useEffect } from "react";
import { api } from "@/lib/api";
import { toUI, toBackend } from "./varTypeBridge";
import type { UIVariable } from "./varTypeBridge";

export interface UseVariablesReturn {
  variables: UIVariable[];
  loading: boolean;
  error: string | null;
  /** Create or update a variable and refresh the list. */
  save: (v: UIVariable) => Promise<string | null>;
  /** Delete a variable by id and refresh the list. */
  remove: (id: string) => Promise<string | null>;
  /** Re-fetch from the backend. */
  refresh: () => Promise<void>;
}

export function useVariables(definitionId: string): UseVariablesReturn {
  const [variables, setVariables] = useState<UIVariable[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    const result = await api.variables.list(definitionId);
    if (result.error) {
      setError(result.error.message ?? "Failed to load variables.");
    } else {
      setVariables((result.data.variables ?? []).map(toUI));
    }
    setLoading(false);
  }, [definitionId]);

  useEffect(() => {
    // Intentional async fetch on mount — setState calls are inside the async
    // callback, not in the effect body itself, which is the pattern required by
    // client/AGENTS.md for initial data loading.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  const save = useCallback(
    async (v: UIVariable): Promise<string | null> => {
      const payload = toBackend(v);

      if (v.id) {
        // Update existing
        const result = await api.variables.update(definitionId, v.id, payload);
        if (result.error) {
          return (
            result.error.errors?.[0]?.message ??
            result.error.message ??
            "Failed to save variable."
          );
        }
      } else {
        // Create new
        const result = await api.variables.create(definitionId, payload);
        if (result.error) {
          return (
            result.error.errors?.[0]?.message ??
            result.error.message ??
            "Failed to save variable."
          );
        }
      }

      await refresh();
      return null;
    },
    [definitionId, refresh],
  );

  const remove = useCallback(
    async (id: string): Promise<string | null> => {
      const result = await api.variables.delete(definitionId, id);
      if (result.error) {
        return result.error.message ?? "Failed to delete variable.";
      }
      await refresh();
      return null;
    },
    [definitionId, refresh],
  );

  return { variables, loading, error, save, remove, refresh };
}
