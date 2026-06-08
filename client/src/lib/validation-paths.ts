// Maps server-emitted error paths (e.g. "options[1].value") to the inputs in
// the form. The server is the source of truth; the validator/variables.go
// builds these paths so we mirror its grammar here:
//
//   - top-level fields: "key", "name", "type", "default", "isEnum"
//   - array element fields: "options[<n>].key" / "options[<n>].value"
//   - bare array: "options" (e.g. EMPTY_ENUM)
//
// This module deliberately exposes both `findFieldError(envelope, path)` and
// `findOptionError(envelope, index, sub)` so call-sites stay readable.

import type { APIError, FieldError } from "./domain-types";

// findFieldError returns the first matching FieldError or undefined. We don't
// merge duplicates — the server already collapses identical findings.
export function findFieldError(
  errors: readonly FieldError[] | undefined,
  path: string,
): FieldError | undefined {
  if (!errors || errors.length === 0) return undefined;
  return errors.find((e) => e.path === path);
}

// findOptionError is a tiny convenience for the common case in OptionsEditor
// where each row needs the key/value error for a known index. `sub` is "key"
// or "value"; passing undefined means "any error on this option row".
export function findOptionError(
  errors: readonly FieldError[] | undefined,
  index: number,
  sub?: "key" | "value",
): FieldError | undefined {
  if (!errors || errors.length === 0) return undefined;
  const prefix = `options[${index}]`;
  if (sub === undefined) {
    return errors.find((e) => e.path === prefix || e.path.startsWith(prefix + "."));
  }
  return errors.find((e) => e.path === `${prefix}.${sub}`);
}

// fieldErrorsExcluding returns errors that do NOT match any of the supplied
// paths. We use it in ErrorAlert to surface "everything not already shown
// inline" so users never lose a server-side message just because the UI
// didn't know about its path (e.g. a stale draft scenario).
export function fieldErrorsExcluding(
  errors: readonly FieldError[] | undefined,
  shownPaths: readonly string[],
): FieldError[] {
  if (!errors || errors.length === 0) return [];
  const shown = new Set(shownPaths);
  return errors.filter((e) => !shown.has(e.path));
}

// pickEnvelopeError unwraps `error` from a Result for components that only
// care about it. Pure shape transformer; returns undefined when not present.
export function pickEnvelopeError(value: { error?: APIError } | undefined): APIError | undefined {
  return value?.error;
}
