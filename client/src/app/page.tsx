"use client";

// Rules admin page — cross-company table of all rules. Intentionally does NOT
// read getCompanyId() or go through apiFetch; the rulesStub bypasses tenancy
// filtering so the admin sees every company's rules in one view.

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { RulesTable } from "@/components/rules/RulesTable";
import { CreateRuleModal } from "@/components/rules/CreateRuleModal";
import { ErrorAlert } from "@/components/feedback/ErrorAlert";
import { rulesStub } from "@/lib/rules-stub-client";
import type { RulesClient, Rule } from "@/lib/rules-types";
import type { SortField, SortDir } from "@/components/rules/RulesTable";

interface Props {
  // Optional DI seam for testing — defaults to the singleton stub.
  client?: RulesClient;
}

export default function RulesPage({ client = rulesStub }: Props) {
  const router = useRouter();

  const [rules, setRules] = useState<Rule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<import("@/lib/domain-types").APIError | undefined>();
  const [showCreate, setShowCreate] = useState(false);
  const [search, setSearch] = useState("");
  const [sortField, setSortField] = useState<SortField>("companyId");
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  // Load rules from the stub. All setState calls run after at least one await
  // tick, so the React 19 set-state-in-effect lint is satisfied across the async
  // boundary. The eslint disable below is the canonical pattern; see AGENTS.md.
  const refresh = useCallback(async () => {
    const result = await client.list();
    if (result.error) {
      setError(result.error);
      setRules([]);
    } else {
      setRules(result.data.rules);
      setError(undefined);
    }
    setLoading(false);
  }, [client]);

  // Initial load on mount.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch; setState runs after await
    void refresh();
  }, [refresh]);

  function handleSort(field: SortField) {
    if (field === sortField) {
      // Toggle direction on the active column.
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir("asc");
    }
  }

  function handleEdit(id: string) {
    router.push(`/rules/${id}`);
  }

  function handleCreated(id: string) {
    setShowCreate(false);
    // Refresh the list, then navigate to the detail page.
    void refresh().then(() => {
      router.push(`/rules/${id}`);
    });
  }

  // Filter: case-insensitive substring match on companyId OR name.
  const q = search.toLowerCase();
  const filtered = rules.filter(
    (r) =>
      q === "" ||
      r.companyId.toLowerCase().includes(q) ||
      r.name.toLowerCase().includes(q),
  );

  // Sort the filtered list. Initial sortField is companyId asc — admin-friendly
  // default for a cross-company view; clicking a header toggles direction.
  const sorted = [...filtered].sort((a, b) => {
    const av = a[sortField];
    const bv = b[sortField];
    const cmp = av < bv ? -1 : av > bv ? 1 : 0;
    return sortDir === "asc" ? cmp : -cmp;
  });

  const isEmpty = !loading && !error && rules.length === 0;
  const hasFilteredEmpty = !loading && !error && rules.length > 0 && sorted.length === 0;

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Rules</h1>
          <p className="mt-0.5 text-sm text-zinc-500">
            Cross-company admin view. Each rule belongs to one company.
          </p>
        </div>
        <button
          type="button"
          data-testid="create-rule-btn"
          onClick={() => setShowCreate(true)}
          className="rounded bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
        >
          + Create rule
        </button>
      </div>

      {/* Toolbar */}
      <div className="mb-3">
        <input
          type="search"
          data-testid="rules-search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by company or rule name…"
          className="w-full max-w-sm rounded border border-zinc-300 px-3 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
        />
      </div>

      {/* Global fetch error */}
      {error && <ErrorAlert data-testid="rules-error" error={error} />}

      {/* Loading skeleton */}
      {loading && (
        <div
          data-testid="rules-loading"
          className="rounded border border-zinc-200 p-4 text-sm text-zinc-500"
        >
          Loading rules…
        </div>
      )}

      {/* Empty state — no rules at all */}
      {isEmpty && (
        <div
          data-testid="rules-empty"
          className="rounded border border-dashed border-zinc-300 p-8 text-center text-sm text-zinc-500"
        >
          <p className="mb-3">No rules yet. Create your first one.</p>
          <button
            type="button"
            data-testid="create-rule-empty-btn"
            onClick={() => setShowCreate(true)}
            className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            + Create rule
          </button>
        </div>
      )}

      {/* Search produced zero results but rules exist */}
      {hasFilteredEmpty && (
        <div
          data-testid="rules-no-match"
          className="rounded border border-zinc-200 p-4 text-sm text-zinc-500"
        >
          No rules match &ldquo;{search}&rdquo;.
        </div>
      )}

      {/* Table */}
      {!loading && !error && sorted.length > 0 && (
        <RulesTable
          rules={sorted}
          onEdit={handleEdit}
          sortField={sortField}
          sortDir={sortDir}
          onSort={handleSort}
        />
      )}

      {/* Create modal */}
      {showCreate && (
        <CreateRuleModal
          client={client}
          onCreated={handleCreated}
          onClose={() => setShowCreate(false)}
        />
      )}
    </div>
  );
}
