"use client";

// DeleteRuleConfirm — thin wrapper over ConfirmDialog that calls
// DELETE /v1/definitions/{id} then invokes onDeleted so the parent can
// remove the row from local state without a full reload.

import { useState } from "react";
import { ConfirmDialog } from "@/components/common";
import { api } from "@/lib/api";

interface DeleteRuleConfirmProps {
  id: string;
  name: string;
  onDeleted: () => void;
  onClose: () => void;
}

export function DeleteRuleConfirm({
  id,
  name,
  onDeleted,
  onClose,
}: DeleteRuleConfirmProps) {
  const [deleting, setDeleting] = useState(false);

  async function handleConfirm() {
    setDeleting(true);
    const result = await api.definitions.delete(id);
    setDeleting(false);
    if (!result.error) {
      onDeleted();
    }
    // On error we still close — a partial failure is visible on next load.
    onClose();
  }

  return (
    <ConfirmDialog
      title="Delete rule"
      message={`Delete "${name}"? This removes its variables and logic permanently.`}
      confirmLabel={deleting ? "Deleting…" : "Delete"}
      onConfirm={handleConfirm}
      onClose={onClose}
      destructive
    />
  );
}
