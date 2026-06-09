"use client";

// VariableEditor/index.tsx — modal shell for creating and editing variables.
// Picks the right sub-editor based on the chosen UI type.

import { useState } from "react";
import { Button, Input, Select, Switch, Banner } from "@/ds";
import { Modal, Field } from "@/components/common";
import type { UIVariable, UIVarType } from "../varTypeBridge";
import { validateVariable } from "./validation";
import { EnumOptions } from "./EnumOptions";
import { ArrayElements } from "./ArrayElements";
import { RecordFields } from "./RecordFields";

const VAR_TYPE_OPTIONS: Array<{ value: UIVarType; label: string }> = [
  { value: "string", label: "String" },
  { value: "float", label: "Float" },
  { value: "array_string", label: "Array of strings" },
  { value: "enum_string", label: "Enum (string)" },
  { value: "enum_float", label: "Enum (float)" },
  { value: "record_list", label: "Record list" },
];

const TYPE_DESC: Record<UIVarType, string> = {
  string: "Free-text value, compared in conditions.",
  float: "Decimal number, used directly in arithmetic.",
  array_string: "A list of selectable string values. Use IN / IS in conditions.",
  enum_string: "Pick-one; the value is a string, compared in conditions.",
  enum_float: "Pick-one; the value is a number, consumed directly in formulas.",
  record_list: "A collection of records. Aggregate with SUM / SUMIFS / etc.",
};

interface VariableEditorProps {
  variable: UIVariable;
  existingKeys: string[];
  onSave: (v: UIVariable) => void;
  onClose: () => void;
}

export function VariableEditor({
  variable,
  existingKeys,
  onSave,
  onClose,
}: VariableEditorProps) {
  const [v, setV] = useState<UIVariable>({ ...variable });
  const [submitted, setSubmitted] = useState(false);

  const set = (patch: Partial<UIVariable>) => setV((prev) => ({ ...prev, ...patch }));

  const changeType = (type: UIVarType) => {
    set({
      type,
      // Preserve sub-data so switching back doesn't lose work, but initialise
      // arrays so they always exist.
      options: v.options ?? [],
      elements: v.elements ?? [],
      fields: v.fields ?? [],
    });
  };

  const validation = submitted
    ? validateVariable({ ...v, key: v.key.trim() }, existingKeys)
    : { valid: true, fieldErrors: {}, firstError: null };

  const handleSubmit = () => {
    setSubmitted(true);
    const result = validateVariable({ ...v, key: v.key.trim() }, existingKeys);
    if (!result.valid) return;
    onSave({ ...v, key: v.key.trim() });
  };

  const isEditing = Boolean(variable.id);
  const isEnum = v.type === "enum_string" || v.type === "enum_float";

  return (
    <Modal
      title={isEditing ? "Edit variable" : "New variable"}
      subtitle={TYPE_DESC[v.type]}
      onClose={onClose}
      width={560}
      overflowVisible
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={handleSubmit}
            data-testid="save-variable-btn"
          >
            Save variable
          </Button>
        </>
      }
    >
      <div
        data-testid="variable-editor-form"
        style={{ display: "flex", flexDirection: "column", gap: 16, paddingBottom: 4 }}
      >
        {submitted && validation.firstError && (
          <Banner variant="danger" title={validation.firstError} />
        )}

        {/* Key + Type row */}
        <div
          style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}
        >
          <Input
            label="Key"
            required
            placeholder="e.g. sum_insured"
            value={v.key}
            data-testid="input-var-key"
            error={submitted ? validation.fieldErrors.key : undefined}
            onChange={(e) => {
              set({ key: e.target.value });
            }}
          />
          <Field label="Type" required>
            <Select
              options={VAR_TYPE_OPTIONS}
              value={v.type}
              onChange={(val) => changeType(val as UIVarType)}
            />
          </Field>
        </div>

        {/* Description */}
        <Input
          label="Description"
          placeholder="What this variable represents"
          value={v.description}
          data-testid="input-var-description"
          onChange={(e) => set({ description: e.target.value })}
        />

        {/* Required toggle */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "10px 12px",
            border: "1px solid var(--pxl-border-default)",
            borderRadius: "var(--pxl-radius-md)",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span className="pxl-label-semibold">Required</span>
            <span
              className="pxl-label-sm"
              style={{ color: "var(--pxl-text-secondary)" }}
            >
              Must be supplied on evaluate, else a 422 error.
            </span>
          </div>
          <Switch
            checked={v.required}
            onChange={(checked) => set({ required: checked })}
          />
        </div>

        {/* Sub-editor: enum options */}
        {isEnum && (
          <EnumOptions
            options={v.options}
            isFloat={v.type === "enum_float"}
            errorMessage={submitted ? validation.fieldErrors.options : undefined}
            onChange={(options) => set({ options })}
          />
        )}

        {/* Sub-editor: array elements */}
        {v.type === "array_string" && (
          <ArrayElements
            elements={v.elements}
            errorMessage={submitted ? validation.fieldErrors.elements : undefined}
            onChange={(elements) => set({ elements })}
          />
        )}

        {/* Sub-editor: record fields */}
        {v.type === "record_list" && (
          <RecordFields
            fields={v.fields}
            errorMessage={submitted ? validation.fieldErrors.fields : undefined}
            onChange={(fields) => set({ fields })}
          />
        )}
      </div>
    </Modal>
  );
}
