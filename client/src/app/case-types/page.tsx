"use client";

// Case types list page — /case-types
// Shows all case types for the current company with create/delete affordances.
//
// Backend routes for /v1/case-types are not yet landed; the page handles
// NOT_IMPLEMENTED and NETWORK errors gracefully, showing a "coming soon" notice.

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { ErrorAlert } from "@/components/feedback/ErrorAlert";
import type { APIError } from "@/lib/domain-types";
import { caseTypesClient } from "@/lib/case-types-client";
import type { CaseType } from "@/lib/case-types-client";

export default function CaseTypesPage() {
  const [caseTypes, setCaseTypes] = useState<CaseType[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<APIError | undefined>(undefined);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<APIError | null>(null);

  const [showCreate, setShowCreate] = useState<boolean>(false);
  const [createKey, setCreateKey] = useState<string>("");
  const [createName, setCreateName] = useState<string>("");
  const [creating, setCreating] = useState<boolean>(false);
  const [createError, setCreateError] = useState<APIError | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(undefined);
    const r = await caseTypesClient.list();
    setLoading(false);
    if (r.error) {
      setLoadError(r.error);
      return;
    }
    setCaseTypes(r.data.caseTypes);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch; setState runs after await
    void load();
  }, [load]);

  useEffect(() => {
    document.title = "Case Types — Calculation Engine";
  }, []);

  async function handleDelete(ct: CaseType) {
    setDeletingId(ct.id);
    setDeleteError(null);
    const r = await caseTypesClient.delete(ct.id);
    setDeletingId(null);
    if (r.error) {
      setDeleteError(r.error);
      return;
    }
    setCaseTypes((prev) => prev.filter((c) => c.id !== ct.id));
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setCreateError(null);
    const r = await caseTypesClient.create({ key: createKey.trim(), name: createName.trim() });
    setCreating(false);
    if (r.error) {
      setCreateError(r.error);
      return;
    }
    setCaseTypes((prev) => [...prev, r.data]);
    setShowCreate(false);
    setCreateKey("");
    setCreateName("");
  }

  return (
    <main data-testid="case-types-page" className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Case Types</h1>
        <button
          type="button"
          data-testid="case-type-add-btn"
          onClick={() => setShowCreate((v) => !v)}
          className="rounded bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
        >
          {showCreate ? "Cancel" : "Add case type"}
        </button>
      </div>

      {/* Create form */}
      {showCreate && (
        <form
          data-testid="case-type-create-form"
          onSubmit={(e) => { void handleCreate(e); }}
          className="rounded border border-zinc-200 bg-zinc-50 p-4 space-y-3"
        >
          <h2 className="text-sm font-semibold">New case type</h2>

          <div>
            <label htmlFor="ct-key" className="block text-xs font-medium text-zinc-600 mb-1">
              Key (slug)
            </label>
            <input
              id="ct-key"
              data-testid="case-type-key-input"
              type="text"
              value={createKey}
              onChange={(e) => setCreateKey(e.target.value)}
              required
              placeholder="e.g. standard_policy"
              className="w-full rounded border border-zinc-300 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label htmlFor="ct-name" className="block text-xs font-medium text-zinc-600 mb-1">
              Name
            </label>
            <input
              id="ct-name"
              data-testid="case-type-name-input"
              type="text"
              value={createName}
              onChange={(e) => setCreateName(e.target.value)}
              required
              placeholder="e.g. Standard Policy"
              className="w-full rounded border border-zinc-300 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {createError && <ErrorAlert error={createError} />}

          <div className="flex gap-2">
            <button
              type="submit"
              data-testid="case-type-create-submit"
              disabled={creating || !createKey.trim() || !createName.trim()}
              className="rounded bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {creating ? "Creating…" : "Create"}
            </button>
            <button
              type="button"
              data-testid="case-type-create-cancel"
              onClick={() => { setShowCreate(false); setCreateKey(""); setCreateName(""); setCreateError(null); }}
              className="rounded border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-50"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Load errors */}
      {loadError && <ErrorAlert error={loadError} />}
      {deleteError && <ErrorAlert error={deleteError} />}

      {/* Loading state */}
      {loading && (
        <div data-testid="case-types-loading" className="text-sm text-zinc-500">
          Loading case types…
        </div>
      )}

      {/* Empty state */}
      {!loading && !loadError && caseTypes.length === 0 && (
        <div
          data-testid="case-types-empty"
          className="rounded border border-dashed border-zinc-300 p-8 text-center text-sm text-zinc-500"
        >
          No case types yet. Add your first case type to provide master-data values for
          rule evaluation.
        </div>
      )}

      {/* Table */}
      {!loading && caseTypes.length > 0 && (
        <table className="w-full border-collapse text-sm" data-testid="case-types-table">
          <thead>
            <tr className="border-b border-zinc-200 text-left text-xs font-medium text-zinc-500">
              <th className="py-2 pr-4">Key</th>
              <th className="py-2 pr-4">Name</th>
              <th className="py-2 pr-4">Values</th>
              <th className="py-2" />
            </tr>
          </thead>
          <tbody>
            {caseTypes.map((ct) => (
              <tr
                key={ct.id}
                data-testid={`case-type-row-${ct.key}`}
                className="border-b border-zinc-100 hover:bg-zinc-50"
              >
                <td className="py-2 pr-4 font-mono text-xs">{ct.key}</td>
                <td className="py-2 pr-4">{ct.name}</td>
                <td className="py-2 pr-4 text-zinc-500">{ct.values.length}</td>
                <td className="py-2">
                  <div className="flex gap-2">
                    <Link
                      href={`/case-types/${ct.id}`}
                      data-testid={`case-type-edit-${ct.key}`}
                      className="rounded border border-zinc-300 px-2 py-1 text-xs hover:bg-zinc-50"
                    >
                      Edit
                    </Link>
                    <button
                      type="button"
                      data-testid={`case-type-delete-${ct.key}`}
                      disabled={deletingId === ct.id}
                      onClick={() => { void handleDelete(ct); }}
                      className="rounded border border-red-200 px-2 py-1 text-xs text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {deletingId === ct.id ? "Deleting…" : "Delete"}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
