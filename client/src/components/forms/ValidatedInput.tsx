"use client";

// ValidatedInput is the standard text-input wrapper. It owns the label, the
// input, and the inline FieldError so consumers can't accidentally render an
// input without an error slot. The `error` prop comes pre-resolved from
// validation-paths.ts.

import { useId } from "react";
import type { ChangeEvent, ReactNode } from "react";

import { FieldError } from "@/components/feedback/FieldError";
import type { FieldError as FieldErrorShape } from "@/lib/domain-types";

interface Props {
  label: ReactNode;
  value: string;
  onChange: (next: string) => void;
  error?: FieldErrorShape;
  // Optional native props passed through; we whitelist the few we actually
  // need so unknown props can't leak past TypeScript.
  type?: "text" | "number" | "email";
  placeholder?: string;
  // Disabled (for immutable fields on edit, e.g. `key`).
  disabled?: boolean;
  required?: boolean;
  autoComplete?: string;
  // testid helps Playwright + unit tests target by label-free selector.
  testId?: string;
  // Optional help/description text under the label.
  hint?: ReactNode;
  // Optional name attribute — required by some browsers' autofill behaviour.
  name?: string;
}

export function ValidatedInput({
  label,
  value,
  onChange,
  error,
  type = "text",
  placeholder,
  disabled,
  required,
  autoComplete,
  testId,
  hint,
  name,
}: Props) {
  const reactId = useId();
  const inputId = `${reactId}-input`;
  const errorId = `${reactId}-error`;
  const hintId = hint ? `${reactId}-hint` : undefined;

  return (
    <div className="mb-3">
      <label htmlFor={inputId} className="block text-sm font-medium text-zinc-700">
        {label}
        {required ? <span aria-hidden className="text-red-600"> *</span> : null}
      </label>
      {hint ? (
        <p id={hintId} className="mt-0.5 text-xs text-zinc-500">
          {hint}
        </p>
      ) : null}
      <input
        id={inputId}
        name={name}
        type={type}
        value={value}
        onChange={(e: ChangeEvent<HTMLInputElement>) => onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        required={required}
        autoComplete={autoComplete}
        aria-invalid={error ? true : undefined}
        aria-describedby={[hintId, error ? errorId : undefined].filter(Boolean).join(" ") || undefined}
        data-testid={testId}
        className={
          "mt-1 block w-full rounded border px-2 py-1.5 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 " +
          (error ? "border-red-400" : "border-zinc-300") +
          (disabled ? " bg-zinc-100 text-zinc-500" : "")
        }
      />
      <FieldError id={errorId} error={error} />
    </div>
  );
}
