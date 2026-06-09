"use client";

// RecordFields.tsx — (field key, field type) row editor for record_list variables.

import { Input, IconButton, Icon, Button, Select } from "@/ds";
import { Field } from "@/components/common";
import type { UIField } from "../varTypeBridge";

const FIELD_TYPE_OPTIONS = [
  { value: "float", label: "Float" },
  { value: "string", label: "String" },
];

interface RecordFieldsProps {
  fields: UIField[];
  errorMessage?: string;
  onChange: (fields: UIField[]) => void;
}

function shortId(): string {
  return Math.random().toString(36).slice(2, 9);
}

export function RecordFields({
  fields,
  errorMessage,
  onChange,
}: RecordFieldsProps) {
  const addField = () =>
    onChange([...fields, { id: shortId(), key: "", type: "float" }]);

  const setField = (id: string, patch: Partial<UIField>) =>
    onChange(fields.map((f) => (f.id === id ? { ...f, ...patch } : f)));

  const delField = (id: string) =>
    onChange(fields.filter((f) => f.id !== id));

  return (
    <Field
      label="Record fields"
      caption="Each record in the collection has these fields; aggregate them with SUM / SUMIFS / etc."
    >
      <div
        data-testid="record-fields-list"
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 8,
          maxHeight: 220,
          overflowY: "auto",
        }}
      >
        {fields.map((f) => (
          <div
            key={f.id}
            data-testid="record-field-row"
            style={{ display: "flex", gap: 8, alignItems: "center" }}
          >
            <Input
              placeholder="field key (e.g. amount)"
              value={f.key}
              data-testid="record-field-key"
              onChange={(e) => setField(f.id, { key: e.target.value })}
            />
            <div style={{ width: 130, flexShrink: 0 }}>
              <Select
                options={FIELD_TYPE_OPTIONS}
                value={f.type}
                onChange={(val) =>
                  setField(f.id, { type: val as UIField["type"] })
                }
              />
            </div>
            <IconButton
              ariaLabel="Remove field"
              variant="ghost"
              onClick={() => delField(f.id)}
            >
              <Icon name="trash" size={16} />
            </IconButton>
          </div>
        ))}

        <Button
          variant="tertiary"
          size="sm"
          leftIcon={<Icon name="plus" size={14} />}
          onClick={addField}
          data-testid="add-field-btn"
          style={{ alignSelf: "flex-start" }}
        >
          Add field
        </Button>
      </div>
      {errorMessage && (
        <span
          data-testid="record-fields-error"
          style={{
            color: "var(--pxl-text-danger)",
            fontSize: 12,
            marginTop: 2,
          }}
        >
          {errorMessage}
        </span>
      )}
    </Field>
  );
}
