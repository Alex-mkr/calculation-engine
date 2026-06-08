"use client";

// List page for variables — pure SPA, fetches on mount.

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { VariableList } from "@/components/variables/VariableList";
import { variables as variablesAPI } from "@/lib/api-client";
import type { APIError, Variable } from "@/lib/domain-types";

export default function VariablesPage() {
  const [items, setItems] = useState<Variable[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<APIError | undefined>(undefined);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const r = await variablesAPI.list();
    if (r.error) {
      setError(r.error);
      setItems([]);
    } else {
      setItems(r.data.variables ?? []);
      setError(undefined);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch; setState runs after await
    void refresh();
  }, [refresh]);

  const onDelete = useCallback(
    async (v: Variable) => {
      const ok =
        typeof window === "undefined"
          ? true
          : window.confirm(`Delete variable "${v.key}"? This cannot be undone.`);
      if (!ok) return;
      setDeletingId(v.id);
      const r = await variablesAPI.delete(v.id);
      setDeletingId(null);
      if (r.error) {
        setError(r.error);
        return;
      }
      await refresh();
    },
    [refresh],
  );

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-semibold">Variables</h1>
        <Link
          href="/variables/new"
          data-testid="variables-new-link"
          className="rounded bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
        >
          + New variable
        </Link>
      </div>

      <VariableList
        loading={loading && items.length === 0}
        variables={items}
        error={error}
        onDelete={onDelete}
        deletingId={deletingId}
      />
    </div>
  );
}
