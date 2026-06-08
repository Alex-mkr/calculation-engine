"use client";

// List page for variables. Pure SPA — fetches on mount and on every company
// change via onCompanyChange. Delete is wired in here so the row state can
// reflect the inflight id.

import Link from "next/link";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

import { VariableList } from "@/components/variables/VariableList";
import { variables as variablesAPI } from "@/lib/api-client";
import { onCompanyChange, getCompanyId } from "@/lib/company";
import type { APIError, Variable } from "@/lib/domain-types";

export default function VariablesPage() {
  // Subscribe to the company store via useSyncExternalStore so the React 19
  // compiler / set-state-in-effect rule stays happy. The hook returns the
  // current company id and re-renders the page whenever the user switches.
  const companyId = useSyncExternalStore<string | null>(
    (cb) => onCompanyChange(cb),
    () => getCompanyId(),
    () => null,
  );

  const [items, setItems] = useState<Variable[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<APIError | undefined>(undefined);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // refresh is intentionally NOT synchronous about setState: every setState
  // it calls happens after at least one await tick. That keeps React 19's
  // compiler happy when invoked from a useEffect.
  const refresh = useCallback(async () => {
    if (!getCompanyId()) {
      return;
    }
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

  // Effect: whenever the active company changes (including the initial mount),
  // kick off a refresh. The setState calls inside refresh() all run after at
  // least one `await` tick, so they aren't synchronous from React's view —
  // the React-19 `set-state-in-effect` lint can't see through the async
  // boundary, hence the explicit disable. This is the canonical SPA
  // data-fetching pattern; see CLAUDE.md §3 / the SPA guide in node_modules.
  useEffect(() => {
    if (!companyId) {
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch; setState runs after await
    void refresh();
  }, [companyId, refresh]);

  const hasCompany = companyId !== null;

  const onDelete = useCallback(
    async (v: Variable) => {
      const ok = typeof window === "undefined"
        ? true
        : window.confirm(`Delete variable "${v.key}"? This cannot be undone.`);
      if (!ok) return;
      setDeletingId(v.id);
      const r = await variablesAPI.delete(v.id);
      setDeletingId(null);
      if (r.error) {
        // Surface the failure inline at the top; the row stays.
        setError(r.error);
        return;
      }
      // Refresh so the deleted row disappears and indices stay correct.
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

      {!hasCompany ? (
        <div
          data-testid="variables-need-company"
          className="rounded border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900"
        >
          Pick a company in the banner above to view its variables.
        </div>
      ) : (
        <VariableList
          loading={loading && items.length === 0}
          variables={items}
          error={error}
          onDelete={onDelete}
          deletingId={deletingId}
        />
      )}
    </div>
  );
}
