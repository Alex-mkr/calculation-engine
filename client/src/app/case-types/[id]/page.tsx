"use client";

// Case type detail/edit page — /case-types/[id]
// Edit the name and the typed key:value entries for a single case type.
//
// Next.js 16: params is a Promise<{id:string}> — unwrap with React.use().

import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";

import { ErrorAlert } from "@/components/feedback/ErrorAlert";
import type { APIError } from "@/lib/domain-types";
import { caseTypesClient } from "@/lib/case-types-client";
import type { CaseType, CaseTypeValue, CaseTypeValueType } from "@/lib/case-types-client";

interface Props {
  params: Promise<{ id: string }>;
}

export default function CaseTypeDetailPage({ params }: Props) {
  const { id } = use(params);
  return <CaseTypeDetailInner id={id} />;
}

// ─── Inner component (exported for tests) ─────────────────────────────────────

interface InnerProps {
  id: string;
}

export function CaseTypeDetailInner({ id }: InnerProps) {
  const [caseType, setCaseType] = useState<CaseType | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<APIError | undefined>(undefined);
  const [notFound, setNotFound] = useState<boolean>(false);

  // Editing state
  const [editName, setEditName] = useState<string>("");
  const [values, setValues] = useState<CaseTypeValue[]>([]);
  const [dirty, setDirty] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<APIError | undefined>(undefined);
  const [savedFlash, setSavedFlash] = useState<boolean>(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(undefined);
    const r = await caseTypesClient.get(id);
    setLoading(false);
    if (r.error) {
      if (r.error.code === "NOT_FOUND") {
        setNotFound(true);
      } else {
        setLoadError(r.error);
      }
      return;
    }
    setCaseType(r.data);
    setEditName(r.data.name);
    setValues(r.data.values);
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch; setState runs after await
    void load();
  }, [load]);

  useEffect(() => {
    document.title = caseType
      ? `${caseType.name} — Case Types — Calculation Engine`
      : "Case Type — Calculation Engine";
  }, [caseType]);

  function markDirty() {
    setDirty(true);
    setSaveError(undefined);
  }

  function handleNameChange(v: string) {
    setEditName(v);
    markDirty();
  }

  function handleValueChange(index: number, field: keyof CaseTypeValue, raw: string) {
    setValues((prev) => {
      const next = [...prev];
      if (field === "varKey") {
        next[index] = { ...next[index], varKey: raw };
      } else if (field === "valueType") {
        next[index] = {
          ...next[index],
          valueType: raw as CaseTypeValueType,
          // Reset the value when type changes.
          value: raw === "float" ? 0 : "",
        };
      } else if (field === "value") {
        const vt = next[index].valueType;
        next[index] = {
          ...next[index],
          value: vt === "float" ? (parseFloat(raw) || 0) : raw,
        };
      }
      return next;
    });
    markDirty();
  }

  function handleAddValue() {
    setValues((prev) => [...prev, { varKey: "", valueType: "string", value: "" }]);
    markDirty();
  }

  function handleRemoveValue(index: number) {
    setValues((prev) => prev.filter((_, i) => i !== index));
    markDirty();
  }

  async function handleSave() {
    if (!dirty || saving) return;
    setSaving(true);
    setSaveError(undefined);
    const r = await caseTypesClient.update(id, { name: editName.trim(), values });
    setSaving(false);
    if (r.error) {
      setSaveError(r.error);
      return;
    }
    setCaseType(r.data);
    setDirty(false);
    setSavedFlash(true);
    setTimeout(() => setSavedFlash(false), 2000);
  }

  function handleDiscard() {
    if (!caseType) return;
    setEditName(caseType.name);
    setValues(caseType.values);
    setDirty(false);
    setSaveError(undefined);
  }

  // ── Loading ────────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div
        data-testid="case-type-loading"
        className="rounded border border-zinc-200 p-4 text-sm text-zinc-500"
      >
        Loading…
      </div>
    );
  }

  if (notFound) {
    return (
      <div data-testid="case-type-not-found" className="space-y-4">
        <div className="rounded border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          Case type not found.
        </div>
        <Link
          href="/case-types"
          className="inline-block rounded border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-50"
        >
          Back to case types
        </Link>
      </div>
    );
  }

  if (!caseType) {
    return <ErrorAlert error={loadError} />;
  }

  // ── Edit form ──────────────────────────────────────────────────────────────

  return (
    <main
      data-testid="case-type-detail-page"
      className="mx-auto max-w-2xl space-y-6 px-4 py-8"
    >
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-zinc-500">
        <Link href="/case-types" className="hover:underline">
          Case Types
        </Link>
        <span aria-hidden>/</span>
        <span className="text-zinc-700">{caseType.key}</span>
      </div>

      {/* Name field */}
      <div>
        <label htmlFor="ct-edit-name" className="block text-sm font-medium text-zinc-700 mb-1">
          Name
        </label>
        <input
          id="ct-edit-name"
          data-testid="case-type-edit-name"
          type="text"
          value={editName}
          onChange={(e) => handleNameChange(e.target.value)}
          className="w-full rounded border border-zinc-300 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      {/* Values table */}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Values</h2>
          <button
            type="button"
            data-testid="ct-value-add"
            onClick={handleAddValue}
            className="rounded border border-zinc-300 px-2 py-1 text-xs hover:bg-zinc-50"
          >
            Add value
          </button>
        </div>

        {values.length === 0 && (
          <p data-testid="ct-values-empty" className="text-sm text-zinc-400">
            No values yet.
          </p>
        )}

        <div className="space-y-2">
          {values.map((v, i) => (
            <div key={i} data-testid={`ct-value-row-${i}`} className="flex items-center gap-2">
              <input
                type="text"
                data-testid={`ct-value-key-${i}`}
                value={v.varKey}
                onChange={(e) => handleValueChange(i, "varKey", e.target.value)}
                placeholder="var_key"
                className="flex-1 rounded border border-zinc-300 px-2 py-1 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <select
                data-testid={`ct-value-type-${i}`}
                value={v.valueType}
                onChange={(e) => handleValueChange(i, "valueType", e.target.value)}
                className="rounded border border-zinc-300 px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="string">string</option>
                <option value="float">float</option>
              </select>
              <input
                type={v.valueType === "float" ? "number" : "text"}
                data-testid={`ct-value-value-${i}`}
                value={String(v.value)}
                onChange={(e) => handleValueChange(i, "value", e.target.value)}
                placeholder={v.valueType === "float" ? "0" : "value"}
                step={v.valueType === "float" ? "any" : undefined}
                className="flex-1 rounded border border-zinc-300 px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="button"
                data-testid={`ct-value-remove-${i}`}
                onClick={() => handleRemoveValue(i)}
                className="rounded border border-red-200 px-2 py-1 text-xs text-red-600 hover:bg-red-50"
                aria-label={`Remove value ${i}`}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Actions */}
      {saveError && <ErrorAlert error={saveError} />}

      <div className="flex items-center gap-3">
        <button
          type="button"
          data-testid="case-type-save"
          onClick={() => { void handleSave(); }}
          disabled={!dirty || saving}
          className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          data-testid="case-type-discard"
          onClick={handleDiscard}
          disabled={!dirty || saving}
          className="rounded border border-zinc-300 px-4 py-2 text-sm hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Discard
        </button>
        {savedFlash && (
          <span data-testid="case-type-saved-flash" className="text-sm text-green-600 font-medium">
            Saved
          </span>
        )}
      </div>
    </main>
  );
}
