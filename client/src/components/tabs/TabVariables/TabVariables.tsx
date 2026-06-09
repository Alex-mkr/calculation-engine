"use client";

// TabVariables/index.tsx — list view for per-rule variable CRUD.
//
// On mount: fetches variables from GET /v1/definitions/{id}/variables.
// Add variable: opens VariableEditor for a new blank UIVariable.
// Edit variable: opens VariableEditor pre-populated with the existing variable.
// Delete: shows a ConfirmDialog then calls DELETE.

import { useEffect, useState } from "react";
import { Button, Icon, Card, Banner } from "@/ds";
import { EmptyState, ConfirmDialog } from "@/components/common";
import { VariableRow } from "./VariableRow";
import { VariableEditor } from "./VariableEditor";
import { useVariables } from "./useVariables";
import { newUIVariable } from "./varTypeBridge";
import type { UIVariable } from "./varTypeBridge";

interface TabVariablesProps {
  definitionId: string;
  onVariablesChanged?: (count: number) => void;
}

export function TabVariables({
  definitionId,
  onVariablesChanged,
}: TabVariablesProps) {
  const { variables, loading, error, save, remove } = useVariables(definitionId);

  const [editing, setEditing] = useState<UIVariable | null>(null);
  const [deleting, setDeleting] = useState<UIVariable | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Notify parent when the count changes — must be an effect, never a setState
  // during render (React 19 enforces this hard; calling onVariablesChanged in
  // the render body triggers a cross-component update warning).
  useEffect(() => {
    onVariablesChanged?.(variables.length);
  }, [variables.length, onVariablesChanged]);

  const handleSave = async (v: UIVariable) => {
    setSaveError(null);
    const err = await save(v);
    if (err) {
      setSaveError(err);
      return;
    }
    setEditing(null);
  };

  const handleDelete = async () => {
    if (!deleting?.id) {
      setDeleting(null);
      return;
    }
    const err = await remove(deleting.id);
    if (err) setSaveError(err);
    setDeleting(null);
  };

  return (
    <div
      data-testid="tab-variables"
      className="ce-fadein"
      style={{ display: "flex", flexDirection: "column", gap: 16 }}
    >
      {/* Header row */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span className="pxl-h3">Variables</span>
          <span
            className="pxl-body-sm"
            style={{ color: "var(--pxl-text-secondary)" }}
          >
            {loading
              ? "Loading…"
              : `${variables.length} defined · these become the inputs on the Evaluate tab.`}
          </span>
        </div>
        <Button
          variant="primary"
          leftIcon={<Icon name="plus" size={16} />}
          onClick={() => {
            setSaveError(null);
            setEditing(newUIVariable());
          }}
          data-testid="add-variable-btn"
        >
          Add variable
        </Button>
      </div>

      {/* Backend error banner */}
      {saveError && (
        <Banner variant="danger" title={saveError} />
      )}

      {error && (
        <Banner variant="danger" title={error} />
      )}

      {/* Loading skeleton */}
      {loading ? (
        <Card padding="none" elevation="xs">
          <div
            data-testid="variables-skeleton"
            style={{ padding: "32px 18px", textAlign: "center" }}
          >
            <span
              className="pxl-body-sm"
              style={{ color: "var(--pxl-text-placeholder)" }}
            >
              Loading variables…
            </span>
          </div>
        </Card>
      ) : variables.length === 0 ? (
        /* Empty state */
        <Card padding="none" elevation="xs">
          <EmptyState
            icon="grid"
            title="No variables yet"
            message="Variables are the typed inputs your formulas and conditions read. Add the first one to get started."
            action={
              <Button
                variant="secondary"
                leftIcon={<Icon name="plus" size={16} />}
                onClick={() => {
                  setSaveError(null);
                  setEditing(newUIVariable());
                }}
              >
                Add variable
              </Button>
            }
          />
        </Card>
      ) : (
        /* Variables list */
        <Card
          padding="none"
          elevation="xs"
          style={{ overflow: "hidden" }}
          data-testid="variables-list"
        >
          {variables.map((v, i) => (
            <VariableRow
              key={v.id ?? v.key}
              variable={v}
              index={i}
              onEdit={(vr) => {
                setSaveError(null);
                setEditing({ ...vr });
              }}
              onDelete={(vr) => setDeleting(vr)}
            />
          ))}
        </Card>
      )}

      {/* Variable editor modal */}
      {editing && (
        <VariableEditor
          variable={editing}
          existingKeys={variables
            .filter((vr) => vr.id !== editing.id)
            .map((vr) => vr.key)}
          onSave={handleSave}
          onClose={() => setEditing(null)}
        />
      )}

      {/* Delete confirm dialog */}
      {deleting && (
        <ConfirmDialog
          title="Delete variable"
          message={`Delete "${deleting.key}"? Conditions or formulas that reference it will need updating.`}
          onConfirm={handleDelete}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
