"use client";

// OptionsEditor renders the (key, value) list for an enum variable. The shape
// of `value` is type-dependent:
//   - string         → text input
//   - float          → number input (we store the parsed number, not a string,
//                      so the API payload matches the wire DTO without an extra
//                      coercion step at submit time)
//   - array_string   → comma-separated text input (per the plan; no fancy
//                      multi-tag widget for the beta)
//
// The parent owns the array and renumbers indices on reorder/delete; the child
// only emits events. Keeping state in the parent makes error-path mapping
// trivial: an error at options[2].value always refers to the 3rd row, even
// after we delete the 1st.

import type { EnumOption, FieldError, VarType } from "@/lib/domain-types";
import { findOptionError } from "@/lib/validation-paths";

interface Props {
  type: VarType;
  options: EnumOption[];
  onChange: (next: EnumOption[]) => void;
  // Server-side errors for this list (full envelope.errors).
  errors?: readonly FieldError[];
  // Disabled disables every input/button — used while a submit is inflight.
  disabled?: boolean;
}

export function OptionsEditor({ type, options, onChange, errors, disabled }: Props) {
  function updateOption(index: number, next: EnumOption) {
    const copy = options.slice();
    copy[index] = next;
    onChange(copy);
  }

  function removeOption(index: number) {
    const copy = options.slice();
    copy.splice(index, 1);
    onChange(copy);
  }

  function moveOption(index: number, delta: -1 | 1) {
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= options.length) return;
    const copy = options.slice();
    const [item] = copy.splice(index, 1);
    copy.splice(targetIndex, 0, item);
    onChange(copy);
  }

  function addOption() {
    onChange([...options, blankOption(type)]);
  }

  // Client-side duplicate detection — purely a UX hint; the server is the
  // source of truth (validator/variables.go). We compute the set up-front so
  // each row can flag itself in O(1).
  const dupKeys = collectDuplicates(options.map((o) => o.key.trim()).filter(Boolean));

  return (
    <div className="mb-3">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-sm font-medium text-zinc-700">Enum options</p>
        <button
          type="button"
          onClick={addOption}
          disabled={disabled}
          className="rounded border border-zinc-300 bg-white px-2 py-1 text-xs hover:bg-zinc-50 disabled:opacity-50"
          data-testid="options-add"
        >
          + Add option
        </button>
      </div>

      {options.length === 0 ? (
        <p className="text-sm text-zinc-500">No options yet. Add at least one.</p>
      ) : (
        <ol className="space-y-2" data-testid="options-list">
          {options.map((opt, i) => {
            const keyError = findOptionError(errors, i, "key");
            const valError = findOptionError(errors, i, "value");
            const isDupClient = dupKeys.has(opt.key.trim()) && opt.key.trim() !== "";
            return (
              <li
                key={i}
                data-testid={`option-row-${i}`}
                className="rounded border border-zinc-200 p-2"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
                  <div className="flex-1">
                    <label className="block text-xs text-zinc-600">Key (label)</label>
                    <input
                      type="text"
                      value={opt.key}
                      disabled={disabled}
                      onChange={(e) => updateOption(i, { ...opt, key: e.target.value })}
                      data-testid={`option-key-${i}`}
                      aria-invalid={keyError ? true : undefined}
                      className={
                        "mt-1 block w-full rounded border px-2 py-1 text-sm " +
                        (keyError ? "border-red-400" : "border-zinc-300")
                      }
                    />
                    {keyError ? (
                      <p
                        role="alert"
                        data-testid={`option-key-error-${i}`}
                        data-error-code={keyError.code}
                        className="mt-1 text-xs text-red-600"
                      >
                        {keyError.message}
                      </p>
                    ) : isDupClient ? (
                      <p
                        data-testid={`option-key-warn-${i}`}
                        className="mt-1 text-xs text-amber-700"
                      >
                        duplicate key (server will reject)
                      </p>
                    ) : null}
                  </div>
                  <div className="flex-1">
                    <label className="block text-xs text-zinc-600">Value (used in eval)</label>
                    <OptionValueInput
                      type={type}
                      value={opt.value}
                      disabled={disabled}
                      onChange={(next) => updateOption(i, { ...opt, value: next })}
                      testId={`option-value-${i}`}
                      hasError={!!valError}
                    />
                    {valError ? (
                      <p
                        role="alert"
                        data-testid={`option-value-error-${i}`}
                        data-error-code={valError.code}
                        className="mt-1 text-xs text-red-600"
                      >
                        {valError.message}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-1 pt-5 sm:pt-6">
                    <button
                      type="button"
                      onClick={() => moveOption(i, -1)}
                      disabled={disabled || i === 0}
                      className="rounded border border-zinc-300 bg-white px-2 py-1 text-xs hover:bg-zinc-50 disabled:opacity-30"
                      data-testid={`option-up-${i}`}
                      aria-label="Move up"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      onClick={() => moveOption(i, 1)}
                      disabled={disabled || i === options.length - 1}
                      className="rounded border border-zinc-300 bg-white px-2 py-1 text-xs hover:bg-zinc-50 disabled:opacity-30"
                      data-testid={`option-down-${i}`}
                      aria-label="Move down"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      onClick={() => removeOption(i)}
                      disabled={disabled}
                      className="rounded border border-red-300 bg-white px-2 py-1 text-xs text-red-700 hover:bg-red-50 disabled:opacity-30"
                      data-testid={`option-remove-${i}`}
                      aria-label="Remove option"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

// blankOption returns a fresh row with a type-appropriate value placeholder so
// the React-controlled input receives a stable, defined value from the get-go.
export function blankOption(type: VarType): EnumOption {
  switch (type) {
    case "float":
      return { key: "", value: 0 };
    case "array_string":
      return { key: "", value: [] };
    case "record_list":
      // record_list cannot have enum options (ENUM_ON_RECORD_LIST server error).
      // Fallthrough to string as a safe default; the form prevents reaching here.
      return { key: "", value: "" };
    case "string":
    default:
      return { key: "", value: "" };
  }
}

function collectDuplicates(keys: string[]): Set<string> {
  const seen = new Map<string, number>();
  const dupes = new Set<string>();
  for (const k of keys) {
    seen.set(k, (seen.get(k) ?? 0) + 1);
  }
  for (const [k, count] of seen) {
    if (count > 1) dupes.add(k);
  }
  return dupes;
}

// ─── one-off value input per type ─────────────────────────────────────────

interface OptionValueInputProps {
  type: VarType;
  value: unknown;
  disabled?: boolean;
  hasError?: boolean;
  testId: string;
  onChange: (next: unknown) => void;
}

function OptionValueInput({ type, value, disabled, hasError, testId, onChange }: OptionValueInputProps) {
  const baseClass =
    "mt-1 block w-full rounded border px-2 py-1 text-sm " +
    (hasError ? "border-red-400" : "border-zinc-300");

  if (type === "float") {
    const numValue = typeof value === "number" && Number.isFinite(value) ? value : 0;
    return (
      <input
        type="number"
        value={Number.isNaN(numValue) ? "" : numValue}
        disabled={disabled}
        onChange={(e) => {
          // The wire expects a float; an empty input becomes 0 so the value
          // stays defined. The server still type-checks (OPTION_VALUE_TYPE)
          // if a non-numeric value slipped through.
          const raw = e.target.value;
          if (raw === "") {
            onChange(0);
            return;
          }
          const parsed = Number(raw);
          if (Number.isFinite(parsed)) onChange(parsed);
        }}
        step="any"
        data-testid={testId}
        aria-invalid={hasError ? true : undefined}
        className={baseClass}
      />
    );
  }

  if (type === "array_string") {
    // Comma-separated for simplicity; the storage shape is string[]. Trim each
    // segment but preserve internal whitespace (which the server does too).
    const asArray: string[] = Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
    const asText = asArray.join(", ");
    return (
      <input
        type="text"
        value={asText}
        placeholder="comma,separated,values"
        disabled={disabled}
        onChange={(e) => {
          const raw = e.target.value;
          // An empty input becomes []; otherwise split on `,` and trim each piece.
          const parts = raw === "" ? [] : raw.split(",").map((s) => s.trim());
          onChange(parts);
        }}
        data-testid={testId}
        aria-invalid={hasError ? true : undefined}
        className={baseClass}
      />
    );
  }

  // string (and the fallback)
  const strValue = typeof value === "string" ? value : "";
  return (
    <input
      type="text"
      value={strValue}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      data-testid={testId}
      aria-invalid={hasError ? true : undefined}
      className={baseClass}
    />
  );
}
