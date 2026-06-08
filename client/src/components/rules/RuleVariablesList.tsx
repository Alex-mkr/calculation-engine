"use client";

// RuleVariablesList renders the per-rule variable registry as a table.
// Analogous to VariableList but typed to RuleVariable (no id / createdAt).
// Rows are keyed by `key` — the spec's identity field within a rule's
// variable array. The Edit action calls onEdit(key) instead of linking away.

import { TypeBadge } from "@/components/variables/TypeBadge";
import type { RuleVariable } from "@/lib/rules-types";

interface Props {
  variables: RuleVariable[];
  // key of the variable currently being deleted (or null/undefined when none).
  deletingKey?: string | null;
  onEdit: (key: string) => void;
  onDelete: (key: string) => void;
}

export function RuleVariablesList({ variables, deletingKey, onEdit, onDelete }: Props) {
  if (variables.length === 0) {
    return (
      <div
        data-testid="rule-variables-empty"
        className="rounded border border-dashed border-zinc-300 p-6 text-center text-sm text-zinc-500"
      >
        No variables yet. Add the first one above.
      </div>
    );
  }

  return (
    <table
      data-testid="rule-variables-table"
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
          const isDeleting = deletingKey === v.key;
          return (
            <tr
              key={v.key}
              data-testid={`rule-variable-row-${v.key}`}
              className="border-t border-zinc-100"
            >
              <td className="px-3 py-2 font-mono text-xs">{v.key}</td>
              <td className="px-3 py-2">{v.name}</td>
              <td className="px-3 py-2">
                <TypeBadge type={v.type} />
              </td>
              <td className="px-3 py-2">{v.required ? "yes" : "no"}</td>
              <td className="px-3 py-2">{v.isEnum ? `${v.options.length} options` : "—"}</td>
              <td className="px-3 py-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onEdit(v.key)}
                    data-testid={`rule-variable-edit-${v.key}`}
                    className="rounded border border-zinc-300 px-2 py-1 text-xs hover:bg-zinc-50"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(v.key)}
                    disabled={isDeleting}
                    data-testid={`rule-variable-delete-${v.key}`}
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
