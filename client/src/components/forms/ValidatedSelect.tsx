"use client";

// ValidatedSelect mirrors ValidatedInput for `<select>` elements. Used by the
// type picker and any other constrained-choice fields. Options are passed as
// a typed array so the parent doesn't need to know about <option> markup.

import { useId } from "react";
import type { ChangeEvent, ReactNode } from "react";

import { FieldError } from "@/components/feedback/FieldError";
import type { FieldError as FieldErrorShape } from "@/lib/domain-types";

export interface SelectOption<V extends string> {
  value: V;
  label: ReactNode;
  disabled?: boolean;
}

interface Props<V extends string> {
  label: ReactNode;
  value: V;
  onChange: (next: V) => void;
  options: readonly SelectOption<V>[];
  error?: FieldErrorShape;
  disabled?: boolean;
  required?: boolean;
  testId?: string;
  hint?: ReactNode;
  name?: string;
}

export function ValidatedSelect<V extends string>({
  label,
  value,
  onChange,
  options,
  error,
  disabled,
  required,
  testId,
  hint,
  name,
}: Props<V>) {
  const reactId = useId();
  const selectId = `${reactId}-select`;
  const errorId = `${reactId}-error`;
  const hintId = hint ? `${reactId}-hint` : undefined;

  return (
    <div className="mb-3">
      <label htmlFor={selectId} className="block text-sm font-medium text-zinc-700">
        {label}
        {required ? <span aria-hidden className="text-red-600"> *</span> : null}
      </label>
      {hint ? (
        <p id={hintId} className="mt-0.5 text-xs text-zinc-500">
          {hint}
        </p>
      ) : null}
      <select
        id={selectId}
        name={name}
        value={value}
        onChange={(e: ChangeEvent<HTMLSelectElement>) => onChange(e.target.value as V)}
        disabled={disabled}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={[hintId, error ? errorId : undefined].filter(Boolean).join(" ") || undefined}
        data-testid={testId}
        className={
          "mt-1 block w-full rounded border px-2 py-1.5 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 " +
          (error ? "border-red-400" : "border-zinc-300") +
          (disabled ? " bg-zinc-100 text-zinc-500" : "")
        }
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} disabled={opt.disabled}>
            {opt.label}
          </option>
        ))}
      </select>
      <FieldError id={errorId} error={error} />
    </div>
  );
}
