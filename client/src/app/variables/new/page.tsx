"use client";

// Create page. Renders <VariableForm> in create mode and forwards the typed
// payload to the API client. On success we redirect to the list — keeping the
// happy-path UX dead simple.

import { useRouter } from "next/navigation";
import { useCallback } from "react";

import { VariableForm } from "@/components/variables/VariableForm";
import { variables as variablesAPI } from "@/lib/api-client";
import type { APIError, CreateRequest, UpdateRequest } from "@/lib/domain-types";

export default function NewVariablePage() {
  const router = useRouter();

  const onSubmit = useCallback(
    async (req: CreateRequest | UpdateRequest): Promise<APIError | null> => {
      // The shape of req is the same for both verbs here; the route only ever
      // creates so we cast safely.
      const r = await variablesAPI.create(req as CreateRequest);
      if (r.error) return r.error;
      router.push("/variables");
      return null;
    },
    [router],
  );

  return (
    <div>
      <div className="mb-4">
        <h1 className="text-xl font-semibold">New variable</h1>
        <p className="mt-1 text-sm text-zinc-600">
          Variables are the typed inputs that formulas and conditions reference. They are
          scoped to the active company.
        </p>
      </div>
      <VariableForm onSubmit={onSubmit} onCancel={() => router.push("/variables")} />
    </div>
  );
}
