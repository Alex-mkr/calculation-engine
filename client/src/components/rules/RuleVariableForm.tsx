"use client";

// RuleVariableForm is the create/edit form for a per-rule RuleVariable.
// Functionally analogous to VariableForm (which targets the company-wide
// Variable type with id + createdAt), but typed to RuleVariable which has
// neither. Key is locked in edit mode because the Variables tab uses it as
// the identity key when replacing entries in the array.

import { useId, useMemo, useState } from "react";
import type { FormEvent } from "react";

import { ErrorAlert } from "@/components/feedback/ErrorAlert";
import { FieldError } from "@/components/feedback/FieldError";
import { ValidatedInput } from "@/components/forms/ValidatedInput";
import { ValidatedSelect } from "@/components/forms/ValidatedSelect";
import { OptionsEditor, blankOption } from "@/components/variables/OptionsEditor";
import type { APIError, EnumOption, FieldError as FieldErrorShape, VarType } from "@/lib/domain-types";
import { VAR_TYPES } from "@/lib/domain-types";
import type { RuleVariable } from "@/lib/rules-types";

// KEY_RE mirrors the validation rule in the spec: §7.4 variable key regex.
export const KEY_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

interface Props {
  // Undefined ⇒ create mode; defined ⇒ edit mode (key locked).
  initial?: RuleVariable;
  // Keys already used by other variables in this rule — used for local
  // duplicate detection. When editing, pass the list excluding the current key.
  existingKeys: string[];
  onSubmit: (v: RuleVariable) => Promise<APIError | null>;
  onCancel: () => void;
}

const TYPE_OPTIONS: { value: VarType; label: string }[] = VAR_TYPES.map((t) => ({
  value: t,
  label: t,
}));

export function RuleVariableForm({ initial, existingKeys, onSubmit, onCancel }: Props) {
  const isEdit = initial !== undefined;

  const [key, setKey] = useState<string>(initial?.key ?? "");
  const [name, setName] = useState<string>(initial?.name ?? "");
  const [type, setType] = useState<VarType>(initial?.type ?? "string");
  const [required, setRequired] = useState<boolean>(initial?.required ?? true);
  const [isEnum, setIsEnum] = useState<boolean>(initial?.isEnum ?? false);
  const [options, setOptions] = useState<EnumOption[]>(initial?.options ?? []);
  const [inflight, setInflight] = useState<boolean>(false);
  const [serverError, setServerError] = useState<APIError | null>(null);

  // Local validation errors (client-side only — no server round-trip for
  // variable saves since we go through the stub directly).
  const [localErrors, setLocalErrors] = useState<FieldErrorShape[]>([]);

  function onTypeChange(next: VarType) {
    setType(next);
    // Clear options when type changes to avoid type-mismatched option values.
    if (options.length > 0) setOptions([]);
    // array_string cannot be an enum.
    if (next === "array_string" && isEnum) setIsEnum(false);
  }

  function onIsEnumChange(next: boolean) {
    setIsEnum(next);
    if (!next && options.length > 0) setOptions([]);
  }

  // Run client-side validation and return the error array (empty = valid).
  function validate(): FieldErrorShape[] {
    const errs: FieldErrorShape[] = [];
    const trimmedKey = key.trim();
    const trimmedName = name.trim();

    if (!isEdit) {
      if (!trimmedKey) {
        errs.push({ path: "key", code: "INVALID_KEY", message: "Key is required." });
      } else if (!KEY_RE.test(trimmedKey)) {
        errs.push({
          path: "key",
          code: "INVALID_KEY",
          message: "Key must match /^[A-Za-z_][A-Za-z0-9_]*$/ (start with a letter or underscore).",
        });
      } else if (existingKeys.includes(trimmedKey)) {
        errs.push({ path: "key", code: "DUPLICATE_KEY", message: "A variable with this key already exists in this rule." });
      }
    }

    if (!trimmedName) {
      errs.push({ path: "name", code: "INVALID_NAME", message: "Name is required." });
    }

    if (isEnum) {
      if (options.length === 0) {
        errs.push({ path: "options", code: "EMPTY_ENUM", message: "Enum variables need at least one option." });
      } else {
        const optKeys = options.map((o) => String(o.key).trim()).filter(Boolean);
        const seenKeys = new Set<string>();
        const dupKeys = new Set<string>();
        for (const k of optKeys) {
          if (seenKeys.has(k)) dupKeys.add(k);
          seenKeys.add(k);
        }
        options.forEach((opt, i) => {
          const ok = String(opt.key).trim();
          if (dupKeys.has(ok)) {
            errs.push({ path: `options[${i}].key`, code: "DUPLICATE_OPTION_KEY", message: "Duplicate option key." });
          }
        });

        // Check duplicate values.
        const seenVals = new Map<string, number>();
        options.forEach((opt, i) => {
          const valStr = JSON.stringify(opt.value);
          const prev = seenVals.get(valStr);
          if (prev !== undefined) {
            errs.push({ path: `options[${i}].value`, code: "DUPLICATE_OPTION_VALUE", message: "Duplicate option value." });
            if (!errs.find((e) => e.path === `options[${prev}].value` && e.code === "DUPLICATE_OPTION_VALUE")) {
              errs.push({ path: `options[${prev}].value`, code: "DUPLICATE_OPTION_VALUE", message: "Duplicate option value." });
            }
          } else {
            seenVals.set(valStr, i);
          }
        });

        // Integer enum: every value must parse to a finite integer.
        if (type === "integer") {
          options.forEach((opt, i) => {
            const v = opt.value;
            const asNum = typeof v === "number" ? v : Number(v);
            if (!Number.isFinite(asNum) || !Number.isInteger(asNum)) {
              if (!errs.find((e) => e.path === `options[${i}].value`)) {
                errs.push({ path: `options[${i}].value`, code: "OPTION_VALUE_TYPE", message: "Integer enum values must be whole numbers." });
              }
            }
          });
        }
      }
    }

    return errs;
  }

  const submitDisabled = useMemo(() => {
    if (inflight) return true;
    if (!isEdit && key.trim() === "") return true;
    if (name.trim() === "") return true;
    if (isEnum && options.length === 0) return true;
    return false;
  }, [inflight, isEdit, key, name, isEnum, options.length]);

  // Derive displayed errors: prefer local errors; server errors fill in only
  // when there are no local errors (which means a server round-trip just happened).
  // Memoized so downstream useMemo hooks have a stable reference.
  const displayErrors = useMemo(
    () => (localErrors.length > 0 ? localErrors : (serverError?.errors ?? [])),
    [localErrors, serverError],
  );

  function findErr(path: string): FieldErrorShape | undefined {
    return displayErrors.find((e) => e.path === path);
  }

  const formId = useId();

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitDisabled) return;

    const errs = validate();
    if (errs.length > 0) {
      setLocalErrors(errs);
      return;
    }
    setLocalErrors([]);

    setInflight(true);
    const variable: RuleVariable = {
      key: key.trim(),
      name: name.trim(),
      type,
      required,
      isEnum,
      options: isEnum ? options : [],
    };

    try {
      const err = await onSubmit(variable);
      setServerError(err);
      if (err) {
        // If server returned errors with paths, surface them as localErrors.
        if (err.errors.length > 0) setLocalErrors(err.errors);
      }
    } finally {
      setInflight(false);
    }
  }

  // Paths the form claims inline display for — so ErrorAlert can surface extras.
  const claimedPaths = useMemo(() => {
    const base = ["key", "name", "type", "isEnum", "options"];
    options.forEach((_, i) => {
      base.push(`options[${i}].key`, `options[${i}].value`);
    });
    return base;
  }, [options]);

  const extraFieldErrors = useMemo(() => {
    const shown = new Set(claimedPaths);
    return displayErrors.filter((e) => !shown.has(e.path));
  }, [displayErrors, claimedPaths]);

  // Top-level error envelope: only show when there's no path-keyed breakdown.
  const topLevelError: APIError | undefined = serverError && serverError.errors.length === 0
    ? serverError
    : undefined;

  return (
    <form
      id={formId}
      data-testid="rule-variable-form"
      onSubmit={handleSubmit}
      className="max-w-2xl"
    >
      <ErrorAlert error={topLevelError} extraFieldErrors={extraFieldErrors} />

      <ValidatedInput
        label="Key"
        value={key}
        onChange={setKey}
        required
        disabled={isEdit}
        autoComplete="off"
        hint={
          isEdit
            ? "Key is the identity for this variable and cannot be changed."
            : "Must match /^[A-Za-z_][A-Za-z0-9_]*$/ — start with a letter or underscore."
        }
        testId="rule-variable-key-input"
        error={findErr("key")}
      />

      <ValidatedInput
        label="Name"
        value={name}
        onChange={setName}
        required
        autoComplete="off"
        testId="rule-variable-name-input"
        error={findErr("name")}
      />

      <ValidatedSelect<VarType>
        label="Type"
        value={type}
        onChange={onTypeChange}
        options={TYPE_OPTIONS}
        required
        disabled={isEdit}
        hint={isEdit ? "Type is immutable once a variable is created." : undefined}
        testId="rule-variable-type-select"
        error={findErr("type")}
      />

      <div className="mb-3 flex items-center gap-2">
        <input
          id={`${formId}-required`}
          data-testid="rule-variable-required-checkbox"
          type="checkbox"
          checked={required}
          onChange={(e) => setRequired(e.target.checked)}
          className="h-4 w-4 rounded border-zinc-300 text-blue-600 focus:ring-blue-500"
        />
        <label htmlFor={`${formId}-required`} className="text-sm text-zinc-700">
          Required
        </label>
      </div>

      <div className="mb-3 flex items-center gap-2">
        <input
          id={`${formId}-isenum`}
          data-testid="rule-variable-isenum-checkbox"
          type="checkbox"
          checked={isEnum}
          // array_string cannot have enum options — disable the toggle.
          disabled={type === "array_string"}
          onChange={(e) => onIsEnumChange(e.target.checked)}
          className="h-4 w-4 rounded border-zinc-300 text-blue-600 focus:ring-blue-500 disabled:opacity-50"
        />
        <label htmlFor={`${formId}-isenum`} className="text-sm text-zinc-700">
          This variable is an enumeration
          {type === "array_string" ? (
            <span className="ml-2 text-xs text-zinc-500">(not allowed for array_string)</span>
          ) : null}
        </label>
      </div>

      {isEnum ? (
        <>
          <OptionsEditor
            type={type}
            options={options}
            onChange={setOptions}
            errors={displayErrors}
            disabled={inflight}
          />
          <FieldError error={findErr("options")} />
          {isEnum && options.length === 0 ? (
            <p data-testid="rule-enum-empty-hint" className="mt-1 text-xs text-amber-700">
              Enum variables need at least one option.
            </p>
          ) : null}
        </>
      ) : null}

      <div className="mt-4 flex items-center gap-2">
        <button
          type="submit"
          disabled={submitDisabled}
          data-testid="rule-variable-submit"
          className="rounded bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {inflight ? "Saving…" : (isEdit ? "Save changes" : "Add variable")}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={inflight}
          data-testid="rule-variable-cancel"
          className="rounded border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-50 disabled:opacity-50"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

// Exported only for tests.
export const __testing = { KEY_RE, blankOption };
