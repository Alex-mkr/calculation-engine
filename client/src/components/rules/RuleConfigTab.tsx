"use client";

// RuleConfigTab — owns the working draft of the rule tree.
// Save persists via rulesClient.update; Discard resets to the last saved tree.
// Validate calls rulesClient.validate and surfaces field-level errors.
// Publish calls rulesClient.publish and refreshes the rule.

import { useCallback, useState } from "react";

import { ErrorAlert } from "@/components/feedback/ErrorAlert";
import type { FieldError } from "@/lib/domain-types";
import type { Rule, RuleNode, RulesClient } from "@/lib/rules-types";
import { RuleNodeEditor } from "./RuleNodeEditor";

interface Props {
  rule: Rule;
  rulesClient: RulesClient;
  // Called with the refreshed rule after a successful save so the parent can
  // update its copy. Matches the pattern in RuleVariablesTab.
  onSave: (updated: Rule) => void;
}

export function RuleConfigTab({ rule, rulesClient, onSave }: Props) {
  const [working, setWorking] = useState<RuleNode | null>(rule.ruleTree);
  const [dirty, setDirty] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [savedFlash, setSavedFlash] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<import("@/lib/domain-types").APIError | undefined>(
    undefined,
  );

  // Validate state
  const [validating, setValidating] = useState<boolean>(false);
  const [validateErrors, setValidateErrors] = useState<FieldError[]>([]);
  const [validateOk, setValidateOk] = useState<boolean>(false);

  // Publish state
  const [publishing, setPublishing] = useState<boolean>(false);
  const [publishError, setPublishError] = useState<
    import("@/lib/domain-types").APIError | undefined
  >(undefined);
  const [publishedFlash, setPublishedFlash] = useState<boolean>(false);

  function handleChange(next: RuleNode) {
    setWorking(next);
    setDirty(true);
    setSaveError(undefined);
    setValidateErrors([]);
    setValidateOk(false);
  }

  const handleSave = useCallback(async () => {
    if (!dirty || saving) return;
    setSaving(true);
    setSaveError(undefined);
    const r = await rulesClient.update(rule.id, { ruleTree: working });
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
  }, [dirty, saving, rule.id, working, onSave, rulesClient]);

  function handleDiscard() {
    setWorking(rule.ruleTree);
    setDirty(false);
    setSaveError(undefined);
    setValidateErrors([]);
    setValidateOk(false);
  }

  const handleValidate = useCallback(async () => {
    if (validating) return;
    setValidating(true);
    setValidateErrors([]);
    setValidateOk(false);
    const r = await rulesClient.validate(rule.id, { ruleTree: working });
    setValidating(false);
    if (r.error) {
      setSaveError(r.error);
      return;
    }
    if (r.data.valid) {
      setValidateOk(true);
    } else {
      setValidateErrors(r.data.errors ?? []);
    }
  }, [validating, rule.id, working, rulesClient]);

  const handlePublish = useCallback(async () => {
    if (publishing) return;
    setPublishing(true);
    setPublishError(undefined);
    const r = await rulesClient.publish(rule.id);
    setPublishing(false);
    if (r.error) {
      setPublishError(r.error);
      return;
    }
    onSave(r.data);
    setPublishedFlash(true);
    setTimeout(() => setPublishedFlash(false), 2000);
  }, [publishing, rule.id, rulesClient, onSave]);

  return (
    <div data-testid="rule-config-tab">
      {/* Action bar */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          data-testid="rule-config-save"
          onClick={() => {
            void handleSave();
          }}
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
        <button
          type="button"
          data-testid="rule-config-validate"
          onClick={() => {
            void handleValidate();
          }}
          disabled={validating}
          className="rounded border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {validating ? "Validating…" : "Validate"}
        </button>
        <button
          type="button"
          data-testid="rule-config-publish"
          onClick={() => {
            void handlePublish();
          }}
          disabled={publishing || rule.status === "published"}
          className="rounded bg-green-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {publishing ? "Publishing…" : rule.status === "published" ? "Published" : "Publish"}
        </button>

        {savedFlash ? (
          <span data-testid="rule-config-saved-flash" className="text-sm font-medium text-green-600">
            Saved
          </span>
        ) : null}

        {publishedFlash ? (
          <span
            data-testid="rule-config-published-flash"
            className="text-sm font-medium text-green-600"
          >
            Published!
          </span>
        ) : null}

        {validateOk && !validating ? (
          <span
            data-testid="rule-config-validate-ok"
            className="text-sm font-medium text-green-600"
          >
            Valid
          </span>
        ) : null}
      </div>

      {saveError ? <ErrorAlert error={saveError} /> : null}
      {publishError ? (
        <div data-testid="rule-config-publish-error">
          <ErrorAlert error={publishError} />
        </div>
      ) : null}

      {/* Validate errors */}
      {validateErrors.length > 0 ? (
        <ul
          data-testid="rule-config-validate-errors"
          className="mb-4 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800"
          role="alert"
        >
          {validateErrors.map((e, i) => (
            <li key={i} data-testid={`validate-error-${i}`} data-error-path={e.path} data-error-code={e.code}>
              <span className="font-mono text-xs text-red-500">{e.path}</span>: {e.message}
            </li>
          ))}
        </ul>
      ) : null}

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
