"use client";

// ErrorAlert surfaces the top-level error envelope. When the failure is a
// VALIDATION_FAILED with path-keyed details, the form's inline FieldError
// components have already shown them — this alert renders the outer message
// plus any field errors whose paths the form *didn't* claim (we pass them in
// as `extraFieldErrors` so stale-draft errors aren't silently lost).

import type { APIError, FieldError } from "@/lib/domain-types";

interface Props {
  error?: APIError;
  // Errors not shown inline anywhere — render them as a list so the user has
  // at least something to act on.
  extraFieldErrors?: readonly FieldError[];
}

export function ErrorAlert({ error, extraFieldErrors = [] }: Props) {
  if (!error) return null;
  const hasExtras = extraFieldErrors.length > 0;
  return (
    <div
      role="alert"
      data-testid="error-alert"
      data-error-code={error.code}
      className="mb-4 rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800"
    >
      <p className="font-medium">{error.message}</p>
      {hasExtras && (
        <ul className="mt-2 list-disc pl-5 text-xs">
          {extraFieldErrors.map((e) => (
            <li key={`${e.path}:${e.code}`}>
              <span className="font-mono">{e.path || "(root)"}</span>: {e.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
