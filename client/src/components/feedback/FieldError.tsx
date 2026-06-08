"use client";

// FieldError renders a single inline error under a form input. The shape matches
// what the server emits in the validation envelope (see api/errors.go). We
// surface both the human message and the machine code in a data-* attribute so
// tests can assert on the latter without grepping localised text.

import type { FieldError as FieldErrorShape } from "@/lib/domain-types";

interface Props {
  error?: FieldErrorShape;
  // Render nothing when no error present — keeps caller JSX clean.
  // Optional id so a parent <input> can wire aria-describedby.
  id?: string;
}

export function FieldError({ error, id }: Props) {
  if (!error) return null;
  return (
    <p
      role="alert"
      id={id}
      data-testid="field-error"
      data-error-code={error.code}
      data-error-path={error.path}
      className="mt-1 text-sm text-red-600"
    >
      {error.message}
    </p>
  );
}
