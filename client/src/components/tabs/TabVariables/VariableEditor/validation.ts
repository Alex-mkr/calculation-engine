// validation.ts — client-side pre-flight validation for the variable editor.
//
// Mirrors backend validator rules (server/internal/validator/variables.go) so
// users see inline feedback instantly. Backend is still the source of truth and
// will reject bad data; these checks avoid the round-trip for obvious mistakes.
//
// Backend key regex: ^[a-z][a-z0-9_]{0,62}$
// (lowercase only; starts with letter; letters/digits/underscores; max 63 chars)

import type { UIVariable } from "../varTypeBridge";

export interface ValidationResult {
  valid: boolean;
  // Per-field error messages. Key names match the field in UIVariable.
  fieldErrors: Partial<Record<keyof UIVariable | "options" | "elements" | "fields", string>>;
  // First overall error message (for the banner in the modal).
  firstError: string | null;
}

// Exact regex from server/internal/validator/variables.go
const KEY_REGEX = /^[a-z][a-z0-9_]{0,62}$/;
const FIELD_KEY_REGEX = /^[a-z][a-z0-9_]{0,62}$/;

export function validateVariable(
  v: UIVariable,
  existingKeys: string[],
): ValidationResult {
  const fieldErrors: ValidationResult["fieldErrors"] = {};
  const errors: string[] = [];

  // ── key ───────────────────────────────────────────────────────────────────
  const key = v.key.trim();
  if (!key) {
    const msg = "Variable key is required.";
    fieldErrors.key = msg;
    errors.push(msg);
  } else if (!KEY_REGEX.test(key)) {
    const msg =
      'Key must match snake_case: lowercase letters, digits, and underscores, starting with a lowercase letter (e.g. "my_variable"). Max 63 characters.';
    fieldErrors.key = msg;
    errors.push(msg);
  } else if (existingKeys.includes(key)) {
    const msg = `A variable with key "${key}" already exists on this rule.`;
    fieldErrors.key = msg;
    errors.push(msg);
  }

  // ── enum options (enum_string / enum_float) ───────────────────────────────
  if (v.type === "enum_string" || v.type === "enum_float") {
    if (v.options.length === 0) {
      const msg = "At least one enum option is required.";
      fieldErrors.options = msg;
      errors.push(msg);
    } else {
      const isFloat = v.type === "enum_float";
      for (const o of v.options) {
        if (o.label.trim() === "") {
          const msg = "Every enum option must have a non-empty label.";
          if (!fieldErrors.options) {
            fieldErrors.options = msg;
            errors.push(msg);
          }
          break;
        }
        if (String(o.value).trim() === "") {
          const msg = "Every enum option must have a non-empty value.";
          if (!fieldErrors.options) {
            fieldErrors.options = msg;
            errors.push(msg);
          }
          break;
        }
        if (isFloat && !isFinite(Number(o.value))) {
          const msg = `Enum (float) option values must be valid numbers. "${o.value}" is not a number.`;
          if (!fieldErrors.options) {
            fieldErrors.options = msg;
            errors.push(msg);
          }
          break;
        }
      }
    }
  }

  // ── array_string elements ─────────────────────────────────────────────────
  if (v.type === "array_string") {
    if (v.elements.length === 0) {
      const msg = "At least one allowed element value is required.";
      fieldErrors.elements = msg;
      errors.push(msg);
    } else {
      const seen = new Set<string>();
      for (const el of v.elements) {
        if (el.trim() === "") {
          const msg = "Element values must be non-empty strings.";
          if (!fieldErrors.elements) {
            fieldErrors.elements = msg;
            errors.push(msg);
          }
          break;
        }
        if (seen.has(el)) {
          const msg = `Duplicate element "${el}". Each element must be unique.`;
          if (!fieldErrors.elements) {
            fieldErrors.elements = msg;
            errors.push(msg);
          }
          break;
        }
        seen.add(el);
      }
    }
  }

  // ── record_list fields ────────────────────────────────────────────────────
  if (v.type === "record_list") {
    if (v.fields.length === 0) {
      const msg = "At least one record field is required.";
      fieldErrors.fields = msg;
      errors.push(msg);
    } else {
      const seen = new Set<string>();
      for (const f of v.fields) {
        const fk = f.key.trim();
        if (fk === "") {
          const msg = "Every record field must have a non-empty key.";
          if (!fieldErrors.fields) {
            fieldErrors.fields = msg;
            errors.push(msg);
          }
          break;
        }
        if (!FIELD_KEY_REGEX.test(fk)) {
          const msg = `Field key "${fk}" is invalid. Use snake_case: lowercase letters, digits, and underscores, starting with a lowercase letter.`;
          if (!fieldErrors.fields) {
            fieldErrors.fields = msg;
            errors.push(msg);
          }
          break;
        }
        if (seen.has(fk)) {
          const msg = `Duplicate field key "${fk}". Each field must have a unique key.`;
          if (!fieldErrors.fields) {
            fieldErrors.fields = msg;
            errors.push(msg);
          }
          break;
        }
        seen.add(fk);
      }
    }
  }

  return {
    valid: errors.length === 0,
    fieldErrors,
    firstError: errors[0] ?? null,
  };
}
