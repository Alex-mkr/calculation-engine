"use client";

// RulesTable — pure presentational. Renders a cross-company admin table of
// rules. Sorting is managed via `sortField` / `sortDir` props; the parent owns
// the state so the page can combine it with search filtering.

import type { Rule } from "@/lib/rules-types";

export type SortField = "companyId" | "name";
export type SortDir = "asc" | "desc";

interface Props {
  rules: Rule[];
  onEdit: (id: string) => void;
  // Sort state — parent owns it so search + sort compose cleanly.
  sortField: SortField;
  sortDir: SortDir;
  onSort: (field: SortField) => void;
}

// Arrow indicator for active column header.
function SortIndicator({ active, dir }: { active: boolean; dir: SortDir }) {
  if (!active) return <span className="ml-1 text-zinc-300" aria-hidden="true">↕</span>;
  return (
    <span className="ml-1" aria-hidden="true">
      {dir === "asc" ? "▲" : "▼"}
    </span>
  );
}

export function RulesTable({ rules, onEdit, sortField, sortDir, onSort }: Props) {
  return (
    <table
      data-testid="rules-table"
      className="w-full overflow-hidden rounded border border-zinc-200 text-sm"
    >
      <thead className="bg-zinc-50 text-left text-xs uppercase text-zinc-500">
        <tr>
          <th
            scope="col"
            aria-sort={sortField === "companyId" ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
            className="px-3 py-2"
          >
            <button
              type="button"
              data-testid="sort-companyId"
              onClick={() => onSort("companyId")}
              className="flex items-center font-semibold uppercase tracking-wide text-zinc-500 hover:text-zinc-700"
            >
              Company ID
              <SortIndicator active={sortField === "companyId"} dir={sortDir} />
            </button>
          </th>
          <th
            scope="col"
            aria-sort={sortField === "name" ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
            className="px-3 py-2"
          >
            <button
              type="button"
              data-testid="sort-name"
              onClick={() => onSort("name")}
              className="flex items-center font-semibold uppercase tracking-wide text-zinc-500 hover:text-zinc-700"
            >
              Rule Name
              <SortIndicator active={sortField === "name"} dir={sortDir} />
            </button>
          </th>
          <th scope="col" className="px-3 py-2">
            Action
          </th>
        </tr>
      </thead>
      <tbody>
        {rules.map((rule) => (
          <tr
            key={rule.id}
            data-testid={`rule-row-${rule.id}`}
            className="border-t border-zinc-100"
          >
            <td data-testid={`rule-company-${rule.id}`} className="px-3 py-2 font-mono text-xs">
              {rule.companyId}
            </td>
            <td data-testid={`rule-name-${rule.id}`} className="px-3 py-2">
              {rule.name}
            </td>
            <td className="px-3 py-2">
              <button
                type="button"
                data-testid={`rule-edit-${rule.id}`}
                onClick={() => onEdit(rule.id)}
                className="rounded border border-zinc-300 px-2 py-1 text-xs hover:bg-zinc-50"
              >
                Edit
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
