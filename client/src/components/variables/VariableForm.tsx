"use client";

// VariableForm is the shared create/edit form for a single variable. The
// parent page passes either no `initial` (create mode) or the loaded variable
// (edit mode). On edit, key + type are rendered disabled because the server
// rejects changes to either (IMMUTABLE_FIELD).
//
// State is local to this component. The parent handles the API call via
// `onSubmit` so we can show server-side error envelopes without prop-drilling
// the api-client into here.

import { useId, useMemo, useState } from "react";
import type { FormEvent, ReactNode } from "react";

import { ErrorAlert } from "@/components/feedback/ErrorAlert";
import { FieldError } from "@/components/feedback/FieldError";
import { ValidatedInput } from "@/components/forms/ValidatedInput";
import { ValidatedSelect } from "@/components/forms/ValidatedSelect";
import { OptionsEditor, blankOption } from "@/components/variables/OptionsEditor";
import { RecordFieldsEditor } from "@/components/variables/RecordFieldsEditor";
import type {
  APIError,
  CreateRequest,
  EnumOption,
  RecordField,
  UpdateRequest,
  VarType,
  Variable,
} from "@/lib/domain-types";
import { VAR_TYPES } from "@/lib/domain-types";
import { fieldErrorsExcluding, findFieldError } from "@/lib/validation-paths";

interface Props {
  // Undefined ⇒ create mode; defined ⇒ edit mode (key + type are locked).
  initial?: Variable;
  // Submit handler — receives a fully-formed wire DTO and returns either ok
  // (no error to display) or an APIError envelope to render inline.
  onSubmit: (req: CreateRequest | UpdateRequest) => Promise<APIError | null>;
  // Optional cancel handler — when set, the form shows a Cancel button.
  onCancel?: () => void;
  // Optional submit-button label override.
  submitLabel?: ReactNode;
}

const TYPE_LABELS: Record<VarType, string> = {
  string: "String",
  float: "Float",
  array_string: "Array of strings",
  record_list: "Record list",
};

const TYPE_OPTIONS: { value: VarType; label: string }[] = VAR_TYPES.map((t) => ({
  value: t,
  label: TYPE_LABELS[t],
}));

export function VariableForm({ initial, onSubmit, onCancel, submitLabel }: Props) {
  const isEdit = initial !== undefined;

  // Local state. Default field is rendered as a text input today (always a
  // string in the UI) and only sent to the server if non-empty; the plan
  // explicitly punts richer default editing past this slice.
  const [key, setKey] = useState<string>(initial?.key ?? "");
  const [name, setName] = useState<string>(initial?.name ?? "");
  const [type, setType] = useState<VarType>(initial?.type ?? "string");
  const [required, setRequired] = useState<boolean>(initial?.required ?? true);
  const [isEnum, setIsEnum] = useState<boolean>(initial?.isEnum ?? false);
  const [options, setOptions] = useState<EnumOption[]>(initial?.options ?? []);
  const [fields, setFields] = useState<RecordField[]>(initial?.fields ?? []);
  const [inflight, setInflight] = useState<boolean>(false);
  const [serverError, setServerError] = useState<APIError | null>(null);

  // Switching type clears options and fields — the UX choice picked by the plan.
  // Without it, a float options array could leak into a string variable and the
  // server would reject every row with OPTION_VALUE_TYPE.
  function onTypeChange(next: VarType) {
    setType(next);
    if (options.length > 0) {
      setOptions([]);
    }
    // record_list cannot have enum options.
    if (next === "record_list" && isEnum) {
      setIsEnum(false);
    }
    // Non-record_list types don't use fields.
    if (next !== "record_list" && fields.length > 0) {
      setFields([]);
    }
  }

  function onIsEnumChange(next: boolean) {
    setIsEnum(next);
    // Non-enum cannot have options.
    if (!next && options.length > 0) setOptions([]);
  }

  // Disable the submit button when local invariants are broken. The server
  // still gets the last word — these are UX hints.
  const submitDisabled = useMemo(() => {
    if (inflight) return true;
    if (!isEdit && key.trim() === "") return true;
    if (name.trim() === "") return true;
    if (isEnum && options.length === 0) return true;
    if (type === "record_list" && fields.length === 0) return true;
    return false;
  }, [inflight, isEdit, key, name, isEnum, options.length, type, fields.length]);

  // Field errors come from the server envelope. Wrap in useMemo so the
  // identity is stable across renders that didn't actually change the array;
  // otherwise the extraFieldErrors memo below would invalidate every render.
  const errors = useMemo(() => serverError?.errors ?? [], [serverError]);

  // Paths the form claims an inline display for. Used to surface "extras" in
  // ErrorAlert so a stale path doesn't get silently swallowed.
  const claimedPaths = useMemo(() => {
    const base = ["key", "name", "type", "isEnum", "options", "default", "fields"];
    options.forEach((_, i) => {
      base.push(`options[${i}].key`, `options[${i}].value`);
    });
    fields.forEach((_, i) => {
      base.push(`fields[${i}].key`, `fields[${i}].type`);
    });
    return base;
  }, [options, fields]);

  const extraFieldErrors = useMemo(
    () => fieldErrorsExcluding(errors, claimedPaths),
    [errors, claimedPaths],
  );

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitDisabled) return;
    setInflight(true);
    const req = buildRequest(
      { key, name, type, required, isEnum, options, fields },
      isEdit,
    );
    try {
      const err = await onSubmit(req);
      setServerError(err);
    } finally {
      setInflight(false);
    }
  }

  const formId = useId();

  return (
    <form
      id={formId}
      data-testid="variable-form"
      onSubmit={handleSubmit}
      className="max-w-2xl"
    >
      <ErrorAlert error={serverError ?? undefined} extraFieldErrors={extraFieldErrors} />

      <ValidatedInput
        label="Key"
        value={key}
        onChange={setKey}
        required
        disabled={isEdit}
        autoComplete="off"
        hint={
          isEdit
            ? "Key is immutable after creation."
            : "Lower-case letters, digits and underscores; must start with a letter."
        }
        testId="variable-key-input"
        error={findFieldError(errors, "key")}
      />

      <ValidatedInput
        label="Name"
        value={name}
        onChange={setName}
        required
        autoComplete="off"
        testId="variable-name-input"
        error={findFieldError(errors, "name")}
      />

      <ValidatedSelect<VarType>
        label="Type"
        value={type}
        onChange={onTypeChange}
        options={TYPE_OPTIONS}
        required
        disabled={isEdit}
        hint={isEdit ? "Type is immutable after creation." : undefined}
        testId="variable-type-select"
        error={findFieldError(errors, "type")}
      />

      <div className="mb-3 flex items-center gap-2">
        <input
          id={`${formId}-required`}
          data-testid="variable-required-checkbox"
          type="checkbox"
          checked={required}
          onChange={(e) => setRequired(e.target.checked)}
          className="h-4 w-4 rounded border-zinc-300 text-blue-600 focus:ring-blue-500"
        />
        <label htmlFor={`${formId}-required`} className="text-sm text-zinc-700">
          Required (request must supply this variable; otherwise the default applies)
        </label>
      </div>

      {/* Enum section — hidden for record_list (server rejects isEnum=true on record_list). */}
      {type !== "record_list" ? (
        <div className="mb-3 flex items-center gap-2">
          <input
            id={`${formId}-isenum`}
            data-testid="variable-isenum-checkbox"
            type="checkbox"
            checked={isEnum}
            onChange={(e) => onIsEnumChange(e.target.checked)}
            className="h-4 w-4 rounded border-zinc-300 text-blue-600 focus:ring-blue-500"
          />
          <label htmlFor={`${formId}-isenum`} className="text-sm text-zinc-700">
            This variable is an enumeration
          </label>
        </div>
      ) : null}

      {isEnum && type !== "record_list" ? (
        <>
          <OptionsEditor
            type={type}
            options={options}
            onChange={setOptions}
            errors={errors}
            disabled={inflight}
          />
          {/* Render the top-level options error (e.g. EMPTY_ENUM) under the editor. */}
          <FieldError error={findFieldError(errors, "options")} />
          {isEnum && options.length === 0 ? (
            <p data-testid="enum-empty-hint" className="mt-1 text-xs text-amber-700">
              Enum variables need at least one option.
            </p>
          ) : null}
        </>
      ) : null}

      {/* Record fields editor — shown only for record_list type. */}
      {type === "record_list" ? (
        <>
          <RecordFieldsEditor
            fields={fields}
            onChange={setFields}
            errors={errors}
            disabled={inflight}
          />
          <FieldError error={findFieldError(errors, "fields")} />
          {fields.length === 0 ? (
            <p data-testid="record-fields-empty-hint" className="mt-1 text-xs text-amber-700">
              Record list variables need at least one field.
            </p>
          ) : null}
        </>
      ) : null}

      <div className="mt-4 flex items-center gap-2">
        <button
          type="submit"
          disabled={submitDisabled}
          data-testid="variable-submit"
          className="rounded bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {inflight ? "Saving…" : (submitLabel ?? (isEdit ? "Save changes" : "Create variable"))}
        </button>
        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            disabled={inflight}
            data-testid="variable-cancel"
            className="rounded border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-50 disabled:opacity-50"
          >
            Cancel
          </button>
        ) : null}
      </div>
    </form>
  );
}

interface FormState {
  key: string;
  name: string;
  type: VarType;
  required: boolean;
  isEnum: boolean;
  options: EnumOption[];
  fields: RecordField[];
}

// buildRequest converts the local form state into the wire DTO. Trims strings
// so leading/trailing whitespace doesn't slip past the server's name length
// check (the validator trims internally too — staying consistent here avoids
// "looks ok in the UI, fails on submit" surprises).
function buildRequest(state: FormState, isEdit: boolean): CreateRequest | UpdateRequest {
  void isEdit; // shape is identical today; kept as a positional reminder.
  const base = {
    key: state.key.trim(),
    name: state.name.trim(),
    type: state.type,
    required: state.required,
    isEnum: state.type !== "record_list" ? state.isEnum : false,
    options: state.isEnum && state.type !== "record_list" ? state.options.map(normaliseOption) : [],
    // `default` is intentionally omitted — see Props comment.
  };
  if (state.type === "record_list") {
    return { ...base, fields: state.fields };
  }
  return base;
}

function normaliseOption(opt: EnumOption): EnumOption {
  return { key: opt.key, value: opt.value };
}

// Exported only for tests — keeps the unit test free of importing the parent
// `buildRequest` shape twice.
export const __testing = { buildRequest, blankOption };
