"use client";

// VariableList renders a tabular view of the company's variables. The parent
// page owns the fetch + loading/error state; this component is presentational.

import Link from "next/link";

import { ErrorAlert } from "@/components/feedback/ErrorAlert";
import { TypeBadge } from "@/components/variables/TypeBadge";
import type { APIError, Variable } from "@/lib/domain-types";

interface Props {
  loading?: boolean;
  variables: Variable[];
  error?: APIError;
  // onDelete returns a Promise so the row can show a per-row inflight state
  // while the API roundtrips.
  onDelete: (v: Variable) => Promise<void>;
  // Track which row is currently mid-delete so the button can disable + show.
  deletingId?: string | null;
}

export function VariableList({ loading, variables, error, onDelete, deletingId }: Props) {
  if (loading) {
    return (
      <div data-testid="variables-loading" className="rounded border border-zinc-200 p-4 text-sm text-zinc-500">
        Loading variables…
      </div>
    );
  }

  if (error) {
    return <ErrorAlert error={error} />;
  }

  if (variables.length === 0) {
    return (
      <div
        data-testid="variables-empty"
        className="rounded border border-dashed border-zinc-300 p-6 text-center text-sm text-zinc-500"
      >
        <p>No variables yet for this company.</p>
        <Link
          href="/variables/new"
          className="mt-2 inline-block rounded bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
        >
          Create your first variable
        </Link>
      </div>
    );
  }

  return (
    <table
      data-testid="variables-table"
      className="w-full overflow-hidden rounded border border-zinc-200 text-sm"
    >
      <thead className="bg-zinc-50 text-left text-xs uppercase text-zinc-500">
        <tr>
          <th className="px-3 py-2">Key</th>
          <th className="px-3 py-2">Name</th>
          <th className="px-3 py-2">Type</th>
          <th className="px-3 py-2">Required</th>
          <th className="px-3 py-2">Enum</th>
          <th className="px-3 py-2">Actions</th>
        </tr>
      </thead>
      <tbody>
        {variables.map((v) => {
          const isDeleting = deletingId === v.id;
          return (
            <tr key={v.id} data-testid={`variable-row-${v.key}`} className="border-t border-zinc-100">
              <td className="px-3 py-2 font-mono text-xs">{v.key}</td>
              <td className="px-3 py-2">{v.name}</td>
              <td className="px-3 py-2">
                <TypeBadge type={v.type} />
              </td>
              <td className="px-3 py-2">{v.required ? "yes" : "no"}</td>
              <td className="px-3 py-2">{v.isEnum ? `${v.options.length} options` : "—"}</td>
              <td className="px-3 py-2">
                <div className="flex items-center gap-2">
                  <Link
                    href={`/variables/${v.id}`}
                    data-testid={`variable-edit-${v.key}`}
                    className="rounded border border-zinc-300 px-2 py-1 text-xs hover:bg-zinc-50"
                  >
                    Edit
                  </Link>
                  <button
                    type="button"
                    onClick={() => onDelete(v)}
                    disabled={isDeleting}
                    data-testid={`variable-delete-${v.key}`}
                    className="rounded border border-red-300 px-2 py-1 text-xs text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    {isDeleting ? "Deleting…" : "Delete"}
                  </button>
                </div>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
