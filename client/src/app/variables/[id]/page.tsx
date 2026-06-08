"use client";

// Detail + edit page. Next.js 16: the `params` prop is a Promise — we unwrap
// it with React's `use` hook (see node_modules/next/dist/docs/01-app/.../page.md).
//
// The flow:
//   1. mount → fetch variable by id → show form (or error/loading state)
//   2. submit → PUT, surface envelope errors inline via VariableForm
//   3. delete → DELETE + redirect to list

import { useRouter } from "next/navigation";
import { use, useCallback, useEffect, useState } from "react";

import { ErrorAlert } from "@/components/feedback/ErrorAlert";
import { TypeBadge } from "@/components/variables/TypeBadge";
import { VariableForm } from "@/components/variables/VariableForm";
import { variables as variablesAPI } from "@/lib/api-client";
import type { APIError, CreateRequest, UpdateRequest, Variable } from "@/lib/domain-types";

interface Props {
  params: Promise<{ id: string }>;
}

export default function VariableDetailPage({ params }: Props) {
  const { id } = use(params);
  const router = useRouter();

  const [variable, setVariable] = useState<Variable | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<APIError | undefined>(undefined);
  const [deleting, setDeleting] = useState<boolean>(false);

  const reload = useCallback(async () => {
    setLoading(true);
    setLoadError(undefined);
    const r = await variablesAPI.get(id);
    if (r.error) {
      setVariable(null);
      setLoadError(r.error);
    } else {
      setVariable(r.data);
    }
    setLoading(false);
  }, [id]);

  useEffect(() => {
    // Same async-fetch pattern as the list page: all setState calls inside
    // reload() run after at least one await tick. See variables/page.tsx for
    // the longer commentary.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch; setState runs after await
    void reload();
  }, [reload]);

  const onSubmit = useCallback(
    async (req: CreateRequest | UpdateRequest): Promise<APIError | null> => {
      const r = await variablesAPI.update(id, req as UpdateRequest);
      if (r.error) return r.error;
      // Refresh the local copy so the form prefill matches the persisted state.
      setVariable(r.data);
      return null;
    },
    [id],
  );

  const onDelete = useCallback(async () => {
    if (!variable) return;
    const ok =
      typeof window === "undefined"
        ? true
        : window.confirm(`Delete variable "${variable.key}"? This cannot be undone.`);
    if (!ok) return;
    setDeleting(true);
    const r = await variablesAPI.delete(id);
    if (r.error) {
      setDeleting(false);
      setLoadError(r.error);
      return;
    }
    router.push("/variables");
  }, [id, variable, router]);

  if (loading) {
    return (
      <div
        data-testid="variable-detail-loading"
        className="rounded border border-zinc-200 p-4 text-sm text-zinc-500"
      >
        Loading variable…
      </div>
    );
  }

  if (!variable) {
    return (
      <div>
        <ErrorAlert error={loadError} />
        <button
          type="button"
          onClick={() => router.push("/variables")}
          className="rounded border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-100"
        >
          Back to variables
        </button>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">
            Variable: <span className="font-mono text-base">{variable.key}</span>
          </h1>
          <p className="mt-1 flex items-center gap-2 text-sm text-zinc-600">
            <TypeBadge type={variable.type} />
            <span>{variable.required ? "required" : "optional"}</span>
            {variable.isEnum ? <span>· {variable.options.length} enum options</span> : null}
          </p>
        </div>
        <button
          type="button"
          onClick={onDelete}
          disabled={deleting}
          data-testid="variable-detail-delete"
          className="rounded border border-red-300 px-3 py-1.5 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50"
        >
          {deleting ? "Deleting…" : "Delete"}
        </button>
      </div>

      <ErrorAlert error={loadError} />

      <VariableForm
        initial={variable}
        onSubmit={onSubmit}
        onCancel={() => router.push("/variables")}
        submitLabel="Save changes"
      />
    </div>
  );
}
