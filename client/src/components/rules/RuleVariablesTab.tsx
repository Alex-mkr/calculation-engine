"use client";

// RuleVariablesTab manages the per-rule variable registry. It renders the
// current variables list, an Add button that opens the create form, and
// inline edit mode for existing variables. All persistence goes through the
// rulesClient prop so the parent (page) controls which stub/client to use.

import { useCallback, useState } from "react";

import { ErrorAlert } from "@/components/feedback/ErrorAlert";
import { RuleVariableForm } from "@/components/rules/RuleVariableForm";
import { RuleVariablesList } from "@/components/rules/RuleVariablesList";
import type { APIError } from "@/lib/domain-types";
import type { Rule, RulesClient, RuleVariable } from "@/lib/rules-types";

interface Props {
  rule: Rule;
  rulesClient: RulesClient;
  // Called after every successful mutation so the parent can refresh its copy.
  onRuleUpdated: (updated: Rule) => void;
}

type FormMode =
  | { kind: "closed" }
  | { kind: "create" }
  | { kind: "edit"; editingKey: string };

export function RuleVariablesTab({ rule, rulesClient, onRuleUpdated }: Props) {
  const [mode, setMode] = useState<FormMode>({ kind: "closed" });
  const [deletingKey, setDeletingKey] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<APIError | null>(null);

  // submitVariable handles both create and edit; returns APIError|null for the form.
  const submitVariable = useCallback(
    async (v: RuleVariable): Promise<APIError | null> => {
      const existing = rule.variables;
      // Replace existing entry by key, or append when creating.
      const nextVariables = existing.some((ev) => ev.key === v.key)
        ? existing.map((ev) => (ev.key === v.key ? v : ev))
        : [...existing, v];

      const r = await rulesClient.update(rule.id, { variables: nextVariables });
      if (r.error) return r.error;

      onRuleUpdated(r.data);
      setMode({ kind: "closed" });
      return null;
    },
    [rule, rulesClient, onRuleUpdated],
  );

  const deleteVariable = useCallback(
    async (key: string) => {
      const confirmed =
        typeof window === "undefined"
          ? true
          : window.confirm(`Delete variable "${key}"? This cannot be undone.`);
      if (!confirmed) return;

      setDeleteError(null);
      setDeletingKey(key);
      const nextVariables = rule.variables.filter((v) => v.key !== key);
      const r = await rulesClient.update(rule.id, { variables: nextVariables });
      setDeletingKey(null);

      if (r.error) {
        setDeleteError(r.error);
        return;
      }
      onRuleUpdated(r.data);
    },
    [rule, rulesClient, onRuleUpdated],
  );

  const editingVar =
    mode.kind === "edit"
      ? rule.variables.find((v) => v.key === mode.editingKey)
      : undefined;

  // Keys already used, excluding the variable being edited (so its own key
  // doesn't flag itself as a duplicate).
  const existingKeys = rule.variables
    .map((v) => v.key)
    .filter((k) => mode.kind === "edit" ? k !== mode.editingKey : true);

  return (
    <div data-testid="rule-variables-tab">
      {/* Delete errors surface here; form errors are inline in the form. */}
      {deleteError ? <ErrorAlert error={deleteError} /> : null}

      {mode.kind === "closed" ? (
        <div className="mb-4">
          <button
            type="button"
            data-testid="rule-variable-add-btn"
            onClick={() => setMode({ kind: "create" })}
            className="rounded bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
          >
            + Add variable
          </button>
        </div>
      ) : null}

      {mode.kind === "create" ? (
        <div className="mb-6 rounded border border-zinc-200 p-4" data-testid="rule-variable-form-panel">
          <h3 className="mb-3 text-sm font-semibold text-zinc-700">New variable</h3>
          <RuleVariableForm
            existingKeys={existingKeys}
            onSubmit={submitVariable}
            onCancel={() => setMode({ kind: "closed" })}
          />
        </div>
      ) : null}

      {mode.kind === "edit" && editingVar ? (
        <div className="mb-6 rounded border border-zinc-200 p-4" data-testid="rule-variable-form-panel">
          <h3 className="mb-3 text-sm font-semibold text-zinc-700">Edit variable</h3>
          <RuleVariableForm
            initial={editingVar}
            existingKeys={existingKeys}
            onSubmit={submitVariable}
            onCancel={() => setMode({ kind: "closed" })}
          />
        </div>
      ) : null}

      <RuleVariablesList
        variables={rule.variables}
        deletingKey={deletingKey}
        onEdit={(key) => setMode({ kind: "edit", editingKey: key })}
        onDelete={deleteVariable}
      />
    </div>
  );
}
