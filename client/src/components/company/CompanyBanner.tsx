"use client";

// CompanyBanner is the always-visible "Acting as <company_id>" strip at the
// top of every page. Until real auth lands it's the only mechanism the user
// has to switch tenants, and it's the only point of truth for what tenant
// every API request uses — see lib/api-client.ts.
//
// Implementation notes:
//   - Uses useSyncExternalStore to read from lib/company.ts. That hook is the
//     React-19-blessed way to bridge a non-React store: it handles
//     subscribe/unsubscribe, avoids the `react-hooks/set-state-in-effect`
//     lint, and stays out of the React Compiler's hair.
//   - During SSR (Next still attempts a server render even for client
//     components) the snapshot is null; we render a stable placeholder so
//     the hydration step doesn't trip on a mismatch.
//   - After a successful switch we call window.location.reload() to drop any
//     in-flight component state (variable lists, draft forms) — we don't want
//     a draft for company A landing in company B.

import { useState, useSyncExternalStore } from "react";
import type { FormEvent } from "react";

import { getCompanyId, onCompanyChange, setCompanyId } from "@/lib/company";

interface Props {
  // Optional callback invoked after a switch. Defaults to a full reload, which
  // is the safest behaviour given the lack of cross-component drafts cleanup.
  onAfterChange?: () => void;
}

export function CompanyBanner({ onAfterChange }: Props) {
  const companyId = useSyncExternalStore<string | null>(
    (cb) => onCompanyChange(cb),
    () => getCompanyId(),
    () => null,
  );
  // Hydration sentinel — true once the snapshot returned by the client read
  // can be trusted. useSyncExternalStore handles the actual server/client
  // snapshot dance; this flag only controls the initial placeholder so the
  // first paint has stable contents.
  const hydrated = typeof window !== "undefined";

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  function startEdit() {
    setDraft(companyId ?? "");
    setEditing(true);
  }

  function cancelEdit() {
    setEditing(false);
    setDraft("");
  }

  function submitEdit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = draft.trim();
    setCompanyId(trimmed === "" ? null : trimmed);
    setEditing(false);
    setDraft("");
    if (onAfterChange) {
      onAfterChange();
    } else if (typeof window !== "undefined") {
      window.location.reload();
    }
  }

  if (!hydrated) {
    return (
      <header
        data-testid="company-banner"
        className="border-b border-zinc-200 bg-zinc-50 px-4 py-2 text-sm text-zinc-600"
      >
        Loading…
      </header>
    );
  }

  return (
    <header
      data-testid="company-banner"
      data-company-id={companyId ?? ""}
      className="border-b border-zinc-200 bg-zinc-50 px-4 py-2 text-sm text-zinc-700"
    >
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
        <div>
          <span className="font-semibold">Acting as:</span>{" "}
          {companyId ? (
            <span data-testid="company-banner-id" className="font-mono">
              {companyId}
            </span>
          ) : (
            <span data-testid="company-banner-empty" className="italic text-red-700">
              (no company set — pick one before using the app)
            </span>
          )}
        </div>
        {editing ? (
          <form onSubmit={submitEdit} className="flex items-center gap-2">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="company id"
              autoFocus
              data-testid="company-banner-input"
              className="rounded border border-zinc-300 px-2 py-1 text-sm"
            />
            <button
              type="submit"
              data-testid="company-banner-save"
              className="rounded bg-blue-600 px-2 py-1 text-xs font-medium text-white hover:bg-blue-700"
            >
              Save
            </button>
            <button
              type="button"
              onClick={cancelEdit}
              data-testid="company-banner-cancel"
              className="rounded border border-zinc-300 px-2 py-1 text-xs hover:bg-zinc-100"
            >
              Cancel
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={startEdit}
            data-testid="company-banner-edit"
            className="rounded border border-zinc-300 bg-white px-2 py-1 text-xs hover:bg-zinc-100"
          >
            {companyId ? "Change" : "Set company"}
          </button>
        )}
      </div>
    </header>
  );
}
