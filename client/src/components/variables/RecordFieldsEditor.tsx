"use client";

// RecordFieldsEditor lets the user define the schema of a record_list variable.
// Each field has a key (regex ^[a-z][a-z0-9_]{0,62}$) and a type (float | string).
// The component is controlled — the parent owns the array and passes it down.

import type { FieldError as FieldErrorShape } from "@/lib/domain-types";
import type { RecordField } from "@/lib/domain-types";

const FIELD_TYPE_OPTIONS: { value: RecordField["type"]; label: string }[] = [
  { value: "float", label: "Float" },
  { value: "string", label: "String" },
];

// Regex from the spec §13 variable_record_field.field_key semantics.
const FIELD_KEY_RE = /^[a-z][a-z0-9_]{0,62}$/;

interface Props {
  fields: RecordField[];
  onChange: (next: RecordField[]) => void;
  // Server-side field-level errors for the parent form's envelope.
  errors?: readonly FieldErrorShape[];
  disabled?: boolean;
}

function findFieldError(
  errors: readonly FieldErrorShape[] | undefined,
  index: number,
  sub: "key" | "type",
): FieldErrorShape | undefined {
  return errors?.find((e) => e.path === `fields[${index}].${sub}`);
}

function blank(): RecordField {
  return { key: "", type: "float" };
}

export function RecordFieldsEditor({ fields, onChange, errors, disabled }: Props) {
  function add() {
    onChange([...fields, blank()]);
  }

  function remove(index: number) {
    const copy = fields.slice();
    copy.splice(index, 1);
    onChange(copy);
  }

  function update(index: number, next: RecordField) {
    const copy = fields.slice();
    copy[index] = next;
    onChange(copy);
  }

  function move(index: number, delta: -1 | 1) {
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= fields.length) return;
    const copy = fields.slice();
    const [item] = copy.splice(index, 1);
    copy.splice(targetIndex, 0, item);
    onChange(copy);
  }

  // Client-side duplicate key detection — purely a UX hint.
  const dupKeys = new Set<string>();
  const seenKeys = new Map<string, number>();
  for (const f of fields) {
    const k = f.key.trim();
    if (!k) continue;
    if (seenKeys.has(k)) {
      dupKeys.add(k);
    } else {
      seenKeys.set(k, 1);
    }
  }

  return (
    <div className="mb-3" data-testid="record-fields-editor">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-sm font-medium text-zinc-700">Record fields</p>
        <button
          type="button"
          onClick={add}
          disabled={disabled}
          data-testid="record-field-add"
          className="rounded border border-zinc-300 bg-white px-2 py-1 text-xs hover:bg-zinc-50 disabled:opacity-50"
        >
          + Add field
        </button>
      </div>

      {fields.length === 0 ? (
        <p className="text-sm text-zinc-500">No fields yet. Add at least one.</p>
      ) : (
        <ol className="space-y-2" data-testid="record-fields-list">
          {fields.map((field, i) => {
            const keyErr = findFieldError(errors, i, "key");
            const typeErr = findFieldError(errors, i, "type");
            const isDupClient = dupKeys.has(field.key.trim()) && field.key.trim() !== "";
            const isKeyInvalid = field.key.trim() !== "" && !FIELD_KEY_RE.test(field.key.trim());

            return (
              <li
                key={i}
                data-testid={`record-field-row-${i}`}
                className="rounded border border-zinc-200 p-2"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
                  {/* Key */}
                  <div className="flex-1">
                    <label className="block text-xs text-zinc-600">
                      Field key
                    </label>
                    <input
                      type="text"
                      value={field.key}
                      disabled={disabled}
                      placeholder="e.g. amount"
                      onChange={(e) => update(i, { ...field, key: e.target.value })}
                      data-testid={`record-field-key-${i}`}
                      aria-invalid={keyErr || isDupClient || isKeyInvalid ? true : undefined}
                      className={
                        "mt-1 block w-full rounded border px-2 py-1 text-sm " +
                        (keyErr || isDupClient || isKeyInvalid
                          ? "border-red-400"
                          : "border-zinc-300")
                      }
                    />
                    {keyErr ? (
                      <p
                        role="alert"
                        data-testid={`record-field-key-error-${i}`}
                        data-error-code={keyErr.code}
                        className="mt-1 text-xs text-red-600"
                      >
                        {keyErr.message}
                      </p>
                    ) : isDupClient ? (
                      <p
                        data-testid={`record-field-key-warn-${i}`}
                        className="mt-1 text-xs text-amber-700"
                      >
                        duplicate field key (server will reject)
                      </p>
                    ) : isKeyInvalid ? (
                      <p
                        data-testid={`record-field-key-format-${i}`}
                        className="mt-1 text-xs text-amber-700"
                      >
                        must match ^[a-z][a-z0-9_]&#123;0,62&#125;$
                      </p>
                    ) : null}
                  </div>

                  {/* Type */}
                  <div className="w-36 shrink-0">
                    <label className="block text-xs text-zinc-600">Type</label>
                    <select
                      value={field.type}
                      disabled={disabled}
                      onChange={(e) =>
                        update(i, { ...field, type: e.target.value as RecordField["type"] })
                      }
                      data-testid={`record-field-type-${i}`}
                      aria-invalid={typeErr ? true : undefined}
                      className={
                        "mt-1 block w-full rounded border px-2 py-1 text-sm " +
                        (typeErr ? "border-red-400" : "border-zinc-300")
                      }
                    >
                      {FIELD_TYPE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    {typeErr ? (
                      <p
                        role="alert"
                        data-testid={`record-field-type-error-${i}`}
                        data-error-code={typeErr.code}
                        className="mt-1 text-xs text-red-600"
                      >
                        {typeErr.message}
                      </p>
                    ) : null}
                  </div>

                  {/* Move/remove buttons */}
                  <div className="flex shrink-0 items-center gap-1 pt-5 sm:pt-6">
                    <button
                      type="button"
                      onClick={() => move(i, -1)}
                      disabled={disabled || i === 0}
                      data-testid={`record-field-up-${i}`}
                      aria-label="Move up"
                      className="rounded border border-zinc-300 bg-white px-2 py-1 text-xs hover:bg-zinc-50 disabled:opacity-30"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      onClick={() => move(i, 1)}
                      disabled={disabled || i === fields.length - 1}
                      data-testid={`record-field-down-${i}`}
                      aria-label="Move down"
                      className="rounded border border-zinc-300 bg-white px-2 py-1 text-xs hover:bg-zinc-50 disabled:opacity-30"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(i)}
                      disabled={disabled}
                      data-testid={`record-field-remove-${i}`}
                      aria-label="Remove field"
                      className="rounded border border-red-300 bg-white px-2 py-1 text-xs text-red-700 hover:bg-red-50 disabled:opacity-30"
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

// Exported for tests only.
export const __testing = { FIELD_KEY_RE, blank };
