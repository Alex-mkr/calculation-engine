"use client";

// CreateRuleModal — create a new rule.
//
// UX:
//   - The user types a friendly Name (e.g. "Vehicle Insurance Premium").
//   - The form auto-derives a snake_case Key (e.g. "vehicle_insurance_premium").
//   - An "Advanced" toggle exposes the Key field for manual override.
//   - Backend field errors (path == "key" or "name") are surfaced under their
//     respective inputs; other errors are shown above the buttons.

import { useEffect, useRef, useState } from "react";
import { FieldError } from "@/components/feedback/FieldError";
import type { FieldError as FieldErrorShape } from "@/lib/domain-types";
import type { RulesClient } from "@/lib/rules-types";

interface Props {
  client: RulesClient;
  onCreated: (id: string) => void;
  onClose: () => void;
}

// slugify turns "Vehicle Insurance Premium" into "vehicle_insurance_premium".
// Drops non-[a-z0-9_] characters, collapses underscores, ensures the result
// starts with a letter and is <= 63 chars (matches the backend key regex).
export function slugify(input: string): string {
  let s = input.toLowerCase().trim();
  // Replace any run of non-[a-z0-9_] with a single underscore.
  s = s.replace(/[^a-z0-9_]+/g, "_");
  // Collapse runs of underscores.
  s = s.replace(/_+/g, "_");
  // Strip leading/trailing underscores.
  s = s.replace(/^_+|_+$/g, "");
  // Backend requires the first char to be a letter; prefix if necessary.
  if (s.length > 0 && /^[0-9]/.test(s)) s = "r_" + s;
  // Clamp to 63 chars.
  if (s.length > 63) s = s.slice(0, 63);
  return s;
}

const KEY_REGEX = /^[a-z][a-z0-9_]{0,62}$/;

export function CreateRuleModal({ client, onCreated, onClose }: Props) {
  const [name, setName] = useState("");
  const [keyTouched, setKeyTouched] = useState(false);
  const [keyInput, setKeyInput] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [nameError, setNameError] = useState<FieldErrorShape | undefined>();
  const [keyError, setKeyError] = useState<FieldErrorShape | undefined>();
  const [topError, setTopError] = useState<string | undefined>();
  const [inflight, setInflight] = useState(false);
  const backdropRef = useRef<HTMLDivElement>(null);

  const effectiveKey = keyTouched ? keyInput : slugify(name);
  const nameTrimmed = name.trim();
  const canSubmit = nameTrimmed.length > 0 && effectiveKey.length > 0 && !inflight;

  // Esc closes (unless inflight).
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !inflight) onClose();
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [inflight, onClose]);

  const firstInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    firstInputRef.current?.focus();
  }, []);

  function handleBackdrop(e: React.MouseEvent) {
    if (e.target === backdropRef.current && !inflight) onClose();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    setNameError(undefined);
    setKeyError(undefined);
    setTopError(undefined);

    if (!nameTrimmed) {
      setNameError({ path: "name", code: "MISSING_FIELD", message: "Name is required." });
      return;
    }
    if (!effectiveKey) {
      setKeyError({
        path: "key",
        code: "MISSING_FIELD",
        message:
          "Key is required. Use snake_case: lowercase letters, digits, and underscores, starting with a letter (e.g. \"my_rule\").",
      });
      return;
    }
    if (!KEY_REGEX.test(effectiveKey)) {
      setKeyError({
        path: "key",
        code: "INVALID_KEY",
        message:
          "Key must be snake_case: lowercase letters, digits, and underscores, starting with a letter (max 63 characters).",
      });
      setShowAdvanced(true);
      return;
    }

    setInflight(true);
    const result = await client.create({
      companyId: "", // header-driven on the real client; legacy stub ignores empty
      key: effectiveKey,
      name: nameTrimmed,
    });
    setInflight(false);

    if (result.error) {
      // Map per-field validator errors onto the right input.
      const fes = result.error.errors ?? [];
      let mappedAny = false;
      for (const fe of fes) {
        if (fe.path === "name") {
          setNameError(fe);
          mappedAny = true;
        } else if (fe.path === "key") {
          setKeyError(fe);
          setShowAdvanced(true);
          mappedAny = true;
        }
      }
      // For 409 DUPLICATE_KEY the backend returns no field errors; map the
      // outer message onto the key field so the user sees what to fix.
      if (result.error.code === "DUPLICATE_KEY") {
        setKeyError({
          path: "key",
          code: result.error.code,
          message: result.error.message,
        });
        setShowAdvanced(true);
        mappedAny = true;
      }
      if (!mappedAny) {
        setTopError(result.error.message);
      }
      return;
    }

    onCreated(result.data.id);
  }

  return (
    <div
      ref={backdropRef}
      data-testid="create-rule-backdrop"
      onClick={handleBackdrop}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      aria-modal="true"
      role="dialog"
      aria-labelledby="create-rule-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded bg-white p-6 shadow-lg"
      >
        <h2 id="create-rule-title" className="mb-4 text-lg font-semibold">
          Create rule
        </h2>

        <form onSubmit={handleSubmit} noValidate>
          {/* Name */}
          <div className="mb-4">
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
              ref={firstInputRef}
              onChange={(e) => {
                setName(e.target.value);
                if (nameError) setNameError(undefined);
              }}
              disabled={inflight}
              aria-describedby={nameError ? "create-rule-name-error" : "create-rule-name-help"}
              className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none disabled:opacity-60"
              placeholder="e.g. Vehicle Insurance Premium"
            />
            <p id="create-rule-name-help" className="mt-1 text-xs text-zinc-500">
              Human-readable label. 1–200 characters.
            </p>
            {nameError && <FieldError id="create-rule-name-error" error={nameError} />}
          </div>

          {/* Auto-key preview / advanced toggle */}
          <div className="mb-4">
            <div className="flex items-center justify-between">
              <label
                htmlFor="create-rule-key"
                className="text-sm font-medium text-zinc-700"
              >
                Key
              </label>
              <button
                type="button"
                data-testid="create-rule-advanced-toggle"
                onClick={() => {
                  if (!showAdvanced) {
                    // Seed the editable key from the current slug, then mark
                    // it touched so the user can override.
                    setKeyInput(effectiveKey);
                    setKeyTouched(true);
                  } else {
                    setKeyTouched(false);
                    setKeyInput("");
                  }
                  setShowAdvanced((v) => !v);
                  if (keyError) setKeyError(undefined);
                }}
                className="text-xs text-blue-600 hover:underline"
              >
                {showAdvanced ? "Use auto-generated key" : "Edit key"}
              </button>
            </div>
            {showAdvanced ? (
              <input
                id="create-rule-key"
                data-testid="create-rule-key-input"
                type="text"
                value={keyInput}
                onChange={(e) => {
                  setKeyInput(e.target.value);
                  if (keyError) setKeyError(undefined);
                }}
                disabled={inflight}
                aria-describedby={keyError ? "create-rule-key-error" : "create-rule-key-help"}
                className="mt-1 w-full rounded border border-zinc-300 px-3 py-2 font-mono text-sm focus:border-blue-500 focus:outline-none disabled:opacity-60"
                placeholder="e.g. vehicle_insurance_premium"
              />
            ) : (
              <div
                id="create-rule-key"
                data-testid="create-rule-key-display"
                className="mt-1 rounded border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-sm text-zinc-700"
              >
                {effectiveKey || (
                  <span className="text-zinc-400">(derived from name)</span>
                )}
              </div>
            )}
            <p id="create-rule-key-help" className="mt-1 text-xs text-zinc-500">
              snake_case identifier used by the API. Auto-generated from the name; click{" "}
              <em>Edit key</em> to override. Allowed: lowercase letters, digits, underscores;
              must start with a letter; max 63 characters.
            </p>
            {keyError && <FieldError id="create-rule-key-error" error={keyError} />}
          </div>

          {topError && (
            <div
              data-testid="create-rule-top-error"
              role="alert"
              className="mb-3 rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800"
            >
              {topError}
            </div>
          )}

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
