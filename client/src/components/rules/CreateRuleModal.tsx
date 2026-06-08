"use client";

// CreateRuleModal — modal form for creating a new rule. On success, closes
// itself, calls onCreated(newId) so the page can refresh + navigate. Error
// codes from the stub are mapped to per-field FieldError components.

import { useEffect, useRef, useState } from "react";
import { FieldError } from "@/components/feedback/FieldError";
import type { FieldError as FieldErrorShape } from "@/lib/domain-types";
import type { RulesClient } from "@/lib/rules-types";

interface Props {
  client: RulesClient;
  onCreated: (id: string) => void;
  onClose: () => void;
}

// Map stub error codes to the field they belong to.
const COMPANY_CODES = new Set(["rule_company_required"]);
const NAME_CODES = new Set(["rule_name_required", "rule_name_too_long", "rule_duplicate_name"]);

function toFieldError(code: string, message: string): FieldErrorShape {
  return { path: "", code, message };
}

export function CreateRuleModal({ client, onCreated, onClose }: Props) {
  const [companyId, setCompanyId] = useState("");
  const [name, setName] = useState("");
  const [companyError, setCompanyError] = useState<FieldErrorShape | undefined>();
  const [nameError, setNameError] = useState<FieldErrorShape | undefined>();
  const [inflight, setInflight] = useState(false);
  const backdropRef = useRef<HTMLDivElement>(null);

  // Client-side empty check: whitespace-only is also rejected.
  const companyTrimmed = companyId.trim();
  const nameTrimmed = name.trim();
  const canSubmit = companyTrimmed.length > 0 && nameTrimmed.length > 0 && !inflight;

  // Close on Esc, but not while inflight (flight should not be aborted silently).
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !inflight) onClose();
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [inflight, onClose]);

  // Focus the first input on open.
  const firstInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    firstInputRef.current?.focus();
  }, []);

  function handleBackdrop(e: React.MouseEvent) {
    if (e.target === backdropRef.current && !inflight) onClose();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    // Client-side whitespace guard — don't call the stub for obviously empty values.
    if (!companyTrimmed) {
      setCompanyError(toFieldError("rule_company_required", "Company ID is required"));
      return;
    }
    if (!nameTrimmed) {
      setNameError(toFieldError("rule_name_required", "Rule name is required"));
      return;
    }

    setCompanyError(undefined);
    setNameError(undefined);
    setInflight(true);
    const result = await client.create({ companyId: companyTrimmed, name: nameTrimmed });
    setInflight(false);

    if (result.error) {
      const { code, message } = result.error;
      if (COMPANY_CODES.has(code)) {
        setCompanyError(toFieldError(code, message));
      } else if (NAME_CODES.has(code)) {
        setNameError(toFieldError(code, message));
      } else {
        // Fallback: surface under name to keep something visible.
        setNameError(toFieldError(code, message));
      }
      return;
    }

    onCreated(result.data.id);
  }

  return (
    // Backdrop
    <div
      ref={backdropRef}
      data-testid="create-rule-backdrop"
      onClick={handleBackdrop}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      aria-modal="true"
      role="dialog"
      aria-labelledby="create-rule-title"
    >
      {/* Modal panel — stop propagation so clicks inside don't close. */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded bg-white p-6 shadow-lg"
      >
        <h2 id="create-rule-title" className="mb-4 text-lg font-semibold">
          Create rule
        </h2>

        <form onSubmit={handleSubmit} noValidate>
          <div className="mb-4">
            <label
              htmlFor="create-rule-company"
              className="mb-1 block text-sm font-medium text-zinc-700"
            >
              Company ID
            </label>
            <input
              id="create-rule-company"
              data-testid="create-rule-company-input"
              type="text"
              value={companyId}
              onChange={(e) => setCompanyId(e.target.value)}
              disabled={inflight}
              ref={firstInputRef}
              aria-describedby={companyError ? "create-rule-company-error" : undefined}
              className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none disabled:opacity-60"
              placeholder="e.g. company-abc"
            />
            {companyError && (
              <FieldError
                id="create-rule-company-error"
                error={companyError}
              />
            )}
          </div>

          <div className="mb-6">
            <label
              htmlFor="create-rule-name"
              className="mb-1 block text-sm font-medium text-zinc-700"
            >
              Rule name
            </label>
            <input
              id="create-rule-name"
              data-testid="create-rule-name-input"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={inflight}
              aria-describedby={nameError ? "create-rule-name-error" : undefined}
              className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none disabled:opacity-60"
              placeholder="e.g. Salary Calculation"
            />
            {nameError && (
              <FieldError
                id="create-rule-name-error"
                error={nameError}
              />
            )}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              data-testid="create-rule-cancel"
              onClick={onClose}
              disabled={inflight}
              className="rounded border border-zinc-300 px-4 py-2 text-sm hover:bg-zinc-50 disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              data-testid="create-rule-submit"
              disabled={!canSubmit}
              className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {inflight ? "Creating…" : "Create rule"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
