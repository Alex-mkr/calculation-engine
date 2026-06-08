"use client";

// EvaluatePreviewTab — lets the user supply a variable payload and evaluate
// the rule against it via the Integration API. Shows the returned value and
// an optional trace tree.
//
// Note: the Integration API evaluates the *latest published* version of a rule.
// If the rule has never been published, evaluation will fail with a NOT_FOUND
// (or equivalent) error from the server. The UI surfaces this clearly.

import { useState } from "react";

import { ErrorAlert } from "@/components/feedback/ErrorAlert";
import type { APIError } from "@/lib/domain-types";
import type { EvaluateResponse, Rule, RulesClient, TraceNode } from "@/lib/rules-types";

interface Props {
  rule: Rule;
  rulesClient: RulesClient;
}

// ── Trace renderer ────────────────────────────────────────────────────────────

function TraceDisplay({ trace }: { trace: TraceNode }) {
  return (
    <div data-testid="trace-display" className="space-y-2 font-mono text-xs">
      {trace.matchedBranch !== undefined && (
        <div data-testid="trace-matched-branch">
          <span className="font-semibold text-zinc-600">Matched branch:</span>{" "}
          <span className="text-blue-700">{trace.matchedBranch}</span>
        </div>
      )}

      {trace.formula && (
        <div data-testid="trace-formula">
          <span className="font-semibold text-zinc-600">Formula:</span>{" "}
          <code className="rounded bg-zinc-100 px-1 py-0.5 text-zinc-800">{trace.formula}</code>
        </div>
      )}

      {trace.conditions && trace.conditions.length > 0 && (
        <div data-testid="trace-conditions">
          <span className="mb-1 block font-semibold text-zinc-600">Conditions:</span>
          <ul className="ml-4 list-none space-y-0.5">
            {trace.conditions.map((c, i) => (
              <li key={i} data-testid={`trace-condition-${i}`}>
                <span className="mr-2 text-zinc-500">{c.path}</span>
                <span
                  className={
                    c.result
                      ? "rounded bg-green-100 px-1 text-green-800"
                      : "rounded bg-red-100 px-1 text-red-800"
                  }
                >
                  {c.result ? "true" : "false"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {trace.resolvedVars && Object.keys(trace.resolvedVars).length > 0 && (
        <div data-testid="trace-resolved-vars">
          <span className="mb-1 block font-semibold text-zinc-600">Resolved variables:</span>
          <ul className="ml-4 list-none space-y-0.5">
            {Object.entries(trace.resolvedVars).map(([k, v]) => (
              <li key={k} data-testid={`trace-var-${k}`}>
                <span className="text-zinc-500">{k}:</span>{" "}
                <span className="text-zinc-800">{String(v)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export function EvaluatePreviewTab({ rule, rulesClient }: Props) {
  // Raw JSON editor for the variables payload.
  const [variablesJson, setVariablesJson] = useState<string>("{}");
  const [jsonError, setJsonError] = useState<string | null>(null);

  const [includeTrace, setIncludeTrace] = useState<boolean>(true);
  const [evaluating, setEvaluating] = useState<boolean>(false);
  const [result, setResult] = useState<EvaluateResponse | null>(null);
  const [evalError, setEvalError] = useState<APIError | undefined>(undefined);

  function handleJsonChange(raw: string) {
    setVariablesJson(raw);
    // Validate JSON on each keystroke so errors are immediate.
    try {
      JSON.parse(raw);
      setJsonError(null);
    } catch {
      setJsonError("Invalid JSON");
    }
  }

  async function handleEvaluate() {
    if (evaluating) return;

    // Parse + validate JSON first.
    let variables: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(variablesJson);
      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
        setJsonError("Variables must be a JSON object");
        return;
      }
      variables = parsed as Record<string, unknown>;
    } catch {
      setJsonError("Invalid JSON");
      return;
    }

    setEvaluating(true);
    setEvalError(undefined);
    setResult(null);

    const r = await rulesClient.evaluate(rule.key, {
      variables,
      trace: includeTrace || undefined,
    });

    setEvaluating(false);
    if (r.error) {
      setEvalError(r.error);
      return;
    }
    setResult(r.data);
  }

  const isPublished = rule.status === "published";

  return (
    <div data-testid="evaluate-preview-tab" className="space-y-6">
      {/* Unpublished warning */}
      {!isPublished && (
        <div
          data-testid="evaluate-unpublished-warning"
          className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
          role="alert"
        >
          This rule has not been published yet. Evaluation targets the latest published version —
          publish the rule first.
        </div>
      )}

      {/* Variables payload editor */}
      <div>
        <label
          htmlFor="evaluate-variables-json"
          className="mb-1 block text-sm font-medium text-zinc-700"
        >
          Variables (JSON object)
        </label>
        <textarea
          id="evaluate-variables-json"
          data-testid="evaluate-variables-json"
          value={variablesJson}
          onChange={(e) => handleJsonChange(e.target.value)}
          rows={8}
          spellCheck={false}
          className={
            "w-full rounded border px-3 py-2 font-mono text-sm focus:outline-none focus:ring-2 " +
            (jsonError
              ? "border-red-400 focus:ring-red-400"
              : "border-zinc-300 focus:ring-blue-500")
          }
          aria-describedby={jsonError ? "evaluate-json-error" : undefined}
        />
        {jsonError && (
          <p
            id="evaluate-json-error"
            data-testid="evaluate-json-error"
            role="alert"
            className="mt-1 text-xs text-red-600"
          >
            {jsonError}
          </p>
        )}
      </div>

      {/* Options */}
      <div className="flex items-center gap-2">
        <input
          id="evaluate-include-trace"
          data-testid="evaluate-include-trace"
          type="checkbox"
          checked={includeTrace}
          onChange={(e) => setIncludeTrace(e.target.checked)}
          className="rounded border-zinc-300"
        />
        <label htmlFor="evaluate-include-trace" className="text-sm text-zinc-700">
          Include trace
        </label>
      </div>

      {/* Evaluate button */}
      <button
        type="button"
        data-testid="evaluate-submit"
        onClick={() => {
          void handleEvaluate();
        }}
        disabled={evaluating || !!jsonError}
        className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {evaluating ? "Evaluating…" : "Evaluate"}
      </button>

      {/* Error */}
      {evalError ? <ErrorAlert error={evalError} /> : null}

      {/* Result */}
      {result && (
        <div data-testid="evaluate-result" className="space-y-4">
          <div className="rounded border border-green-200 bg-green-50 p-4">
            <p className="mb-1 text-xs font-medium uppercase tracking-wider text-green-700">
              Result (version {result.ruleVersion})
            </p>
            <p data-testid="evaluate-result-value" className="font-mono text-2xl font-bold text-green-900">
              {result.value}
            </p>
          </div>

          {result.trace && (
            <div className="rounded border border-zinc-200 p-4">
              <p className="mb-3 text-xs font-medium uppercase tracking-wider text-zinc-500">
                Trace
              </p>
              <TraceDisplay trace={result.trace} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
