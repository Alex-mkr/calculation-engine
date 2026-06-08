"use client";

// RuleDetailInner contains all the logic for the rule detail view.
// It is split out from page.tsx so tests can render it with a plain string
// id, bypassing the React.use(params) Suspense dance that jsdom can't handle.

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { ErrorAlert } from "@/components/feedback/ErrorAlert";
import { EvaluatePreviewTab } from "@/components/rules/EvaluatePreviewTab";
import { RuleConfigTab } from "@/components/rules/RuleConfigTab";
import { RuleVariablesTab } from "@/components/rules/RuleVariablesTab";
import type { APIError } from "@/lib/domain-types";
import { rulesClient } from "@/lib/rules-client";
import type { Rule } from "@/lib/rules-types";

type Tab = "variables" | "config" | "evaluate";

function isTab(v: string | null | undefined): v is Tab {
  return v === "variables" || v === "config" || v === "evaluate";
}

interface Props {
  id: string;
}

export function RuleDetailInner({ id }: Props) {
  const router = useRouter();
  // useSearchParams can return null when the Suspense boundary isn't present.
  // Guard and default to "variables".
  const searchParams = useSearchParams();
  const rawTab = searchParams?.get("tab");
  const activeTab: Tab = isTab(rawTab) ? rawTab : "variables";

  const [rule, setRule] = useState<Rule | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<APIError | undefined>(undefined);
  const [notFound, setNotFound] = useState<boolean>(false);

  // Inline-edit name state.
  const [editingName, setEditingName] = useState<boolean>(false);
  const [nameInput, setNameInput] = useState<string>("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [savingName, setSavingName] = useState<boolean>(false);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const loadRule = useCallback(async () => {
    setLoading(true);
    setLoadError(undefined);
    const r = await rulesClient.get(id);
    if (r.error) {
      if (r.error.code === "NOT_FOUND") {
        setNotFound(true);
      } else {
        setLoadError(r.error);
      }
      setRule(null);
    } else {
      setRule(r.data);
      setNotFound(false);
    }
    setLoading(false);
  }, [id]);

  useEffect(() => {
    // All setState calls inside loadRule() run after at least one await tick.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch; setState runs after await
    void loadRule();
  }, [loadRule]);

  // Set document.title from useEffect (not metadata — SPA, see AGENTS.md).
  useEffect(() => {
    document.title = rule
      ? `${rule.name} — Calculation Engine`
      : "Rule — Calculation Engine";
  }, [rule]);

  // Focus the name input when edit mode opens.
  useEffect(() => {
    if (editingName) {
      nameInputRef.current?.focus();
      nameInputRef.current?.select();
    }
  }, [editingName]);

  function startEditName() {
    if (!rule) return;
    setNameInput(rule.name);
    setNameError(null);
    setEditingName(true);
  }

  async function commitName() {
    if (!rule) return;
    // Guard against re-entry: Enter triggers onKeyDown → commitName, the input
    // then disables and loses focus → onBlur would fire commitName again.
    if (savingName) return;
    const trimmed = nameInput.trim();
    if (!trimmed) {
      setNameError("Rule name is required.");
      return;
    }
    setSavingName(true);
    const r = await rulesClient.update(rule.id, { name: trimmed });
    setSavingName(false);
    if (r.error) {
      const { code, message } = r.error;
      if (code === "VALIDATION_FAILED") {
        setNameError("Rule name is required.");
      } else {
        setNameError(message);
      }
      return;
    }
    setRule(r.data);
    setEditingName(false);
    setNameError(null);
  }

  function cancelEditName() {
    setEditingName(false);
    setNameError(null);
  }

  function switchTab(tab: Tab) {
    const current = searchParams?.toString() ?? "";
    const params = new URLSearchParams(current);
    params.set("tab", tab);
    router.replace(`/rules/${id}?${params.toString()}`);
  }

  const handleRuleUpdated = useCallback((updated: Rule) => {
    setRule(updated);
  }, []);

  // ── Loading ──────────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div
        data-testid="rule-detail-loading"
        className="rounded border border-zinc-200 p-4 text-sm text-zinc-500"
      >
        Loading rule…
      </div>
    );
  }

  // ── Not found ────────────────────────────────────────────────────────────────

  if (notFound) {
    return (
      <div data-testid="rule-detail-not-found" className="space-y-4">
        <div className="rounded border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          Rule not found. It may have been deleted, or the URL is incorrect.
        </div>
        <Link
          href="/"
          className="inline-block rounded border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-50"
        >
          Back to rules
        </Link>
      </div>
    );
  }

  if (!rule) {
    return <ErrorAlert error={loadError} />;
  }

  // ── Main layout ──────────────────────────────────────────────────────────────

  return (
    <div data-testid="rule-detail-page">
      {/* Page header */}
      <div className="mb-6">
        <div className="mb-2 flex items-center gap-2 text-sm text-zinc-500">
          <Link href="/" className="hover:underline">
            Rules
          </Link>
          <span aria-hidden>/</span>
          <span className="text-zinc-700">{rule.name}</span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Inline name editor */}
          {editingName ? (
            <div className="flex items-center gap-2">
              <input
                ref={nameInputRef}
                data-testid="rule-name-input"
                type="text"
                value={nameInput}
                onChange={(e) => {
                  setNameInput(e.target.value);
                  if (nameError) setNameError(null);
                }}
                onBlur={commitName}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void commitName();
                  if (e.key === "Escape") cancelEditName();
                }}
                disabled={savingName}
                className="rounded border border-blue-400 px-2 py-1 text-lg font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                aria-label="Edit rule name"
              />
              {savingName ? (
                <span className="text-xs text-zinc-500">Saving…</span>
              ) : null}
            </div>
          ) : (
            <button
              type="button"
              data-testid="rule-name-display"
              onClick={startEditName}
              className="text-xl font-semibold hover:underline focus:underline focus:outline-none"
              title="Click to edit rule name"
            >
              {rule.name}
            </button>
          )}

          {/* Company id badge — immutable */}
          <span
            data-testid="rule-company-badge"
            className="rounded bg-zinc-100 px-2 py-0.5 font-mono text-xs text-zinc-600"
          >
            {rule.companyId}
          </span>

          {/* Status badge */}
          <span
            data-testid="rule-status-badge"
            className="rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800"
          >
            {rule.status}
          </span>
        </div>

        {/* Inline name error */}
        {nameError ? (
          <p
            data-testid="rule-name-error"
            role="alert"
            className="mt-1 text-sm text-red-600"
          >
            {nameError}
          </p>
        ) : null}
      </div>

      {/* Tabs */}
      <div className="mb-6 border-b border-zinc-200">
        <nav className="-mb-px flex gap-4" aria-label="Rule sections">
          <button
            type="button"
            data-testid="tab-variables"
            onClick={() => switchTab("variables")}
            aria-current={activeTab === "variables" ? "page" : undefined}
            className={
              "pb-2 text-sm font-medium focus:outline-none " +
              (activeTab === "variables"
                ? "border-b-2 border-blue-600 text-blue-600"
                : "text-zinc-500 hover:text-zinc-700")
            }
          >
            Variables
          </button>
          <button
            type="button"
            data-testid="tab-config"
            onClick={() => switchTab("config")}
            aria-current={activeTab === "config" ? "page" : undefined}
            className={
              "pb-2 text-sm font-medium focus:outline-none " +
              (activeTab === "config"
                ? "border-b-2 border-blue-600 text-blue-600"
                : "text-zinc-500 hover:text-zinc-700")
            }
          >
            Rule Config
          </button>
          <button
            type="button"
            data-testid="tab-evaluate"
            onClick={() => switchTab("evaluate")}
            aria-current={activeTab === "evaluate" ? "page" : undefined}
            className={
              "pb-2 text-sm font-medium focus:outline-none " +
              (activeTab === "evaluate"
                ? "border-b-2 border-blue-600 text-blue-600"
                : "text-zinc-500 hover:text-zinc-700")
            }
          >
            Evaluate
          </button>
        </nav>
      </div>

      {/* Tab panels */}
      {activeTab === "variables" ? (
        <RuleVariablesTab
          rule={rule}
          rulesClient={rulesClient}
          onRuleUpdated={handleRuleUpdated}
        />
      ) : activeTab === "config" ? (
        <RuleConfigTab
          rule={rule}
          rulesClient={rulesClient}
          onSave={handleRuleUpdated}
        />
      ) : (
        <EvaluatePreviewTab rule={rule} rulesClient={rulesClient} />
      )}
    </div>
  );
}
