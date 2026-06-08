"use client";

// RuleConfigTab — owns the working draft of the rule tree.
// Save persists via rulesStub.update; Discard resets to the last saved tree.

import { useCallback, useState } from "react";

import { ErrorAlert } from "@/components/feedback/ErrorAlert";
import { rulesStub } from "@/lib/rules-stub-client";
import type { Rule, RuleNode } from "@/lib/rules-types";
import { RuleNodeEditor } from "./RuleNodeEditor";

interface Props {
  rule: Rule;
  // Called with the refreshed rule after a successful save so the parent can
  // update its copy. Matches the pattern in RuleVariablesTab.
  onSave: (updated: Rule) => void;
}

export function RuleConfigTab({ rule, onSave }: Props) {
  const [working, setWorking] = useState<RuleNode | null>(rule.ruleTree);
  const [dirty, setDirty] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [savedFlash, setSavedFlash] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<import("@/lib/domain-types").APIError | undefined>(undefined);

  function handleChange(next: RuleNode) {
    setWorking(next);
    setDirty(true);
    setSaveError(undefined);
  }

  const handleSave = useCallback(async () => {
    if (!dirty || saving) return;
    setSaving(true);
    setSaveError(undefined);
    const r = await rulesStub.update(rule.id, { ruleTree: working });
    setSaving(false);
    if (r.error) {
      setSaveError(r.error);
      return;
    }
    setDirty(false);
    onSave(r.data);
    setSavedFlash(true);
    // Clear the "Saved" flash after 2 s.
    setTimeout(() => setSavedFlash(false), 2000);
  }, [dirty, saving, rule.id, working, onSave]);

  function handleDiscard() {
    setWorking(rule.ruleTree);
    setDirty(false);
    setSaveError(undefined);
  }

  return (
    <div data-testid="rule-config-tab">
      {/* Action bar */}
      <div className="mb-4 flex items-center gap-3">
        <button
          type="button"
          data-testid="rule-config-save"
          onClick={() => { void handleSave(); }}
          disabled={!dirty || saving}
          className="rounded bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          data-testid="rule-config-discard"
          onClick={handleDiscard}
          disabled={!dirty || saving}
          className="rounded border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Discard
        </button>
        {savedFlash ? (
          <span
            data-testid="rule-config-saved-flash"
            className="text-sm font-medium text-green-600"
          >
            Saved
          </span>
        ) : null}
      </div>

      {saveError ? <ErrorAlert error={saveError} /> : null}

      {/* Tree editor */}
      <div className="rounded border border-zinc-200 p-4">
        <RuleNodeEditor
          node={working}
          variables={rule.variables}
          onChange={handleChange}
          depth={0}
        />
      </div>
    </div>
  );
}
