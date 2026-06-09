"use client";

// EnumOptions.tsx — (label, value) row editor for enum_string and enum_float.
// For enum_float the value column accepts only numeric input.

import { Input, IconButton, Icon, Button } from "@/ds";
import { Field } from "@/components/common";
import type { UIOption } from "../varTypeBridge";

interface EnumOptionsProps {
  options: UIOption[];
  isFloat: boolean;
  errorMessage?: string;
  onChange: (options: UIOption[]) => void;
}

function shortId(): string {
  return Math.random().toString(36).slice(2, 9);
}

export function EnumOptions({
  options,
  isFloat,
  errorMessage,
  onChange,
}: EnumOptionsProps) {
  const addOption = () =>
    onChange([...options, { id: shortId(), label: "", value: "" }]);

  const setOption = (id: string, patch: Partial<UIOption>) =>
    onChange(options.map((o) => (o.id === id ? { ...o, ...patch } : o)));

  const delOption = (id: string) =>
    onChange(options.filter((o) => o.id !== id));

  return (
    <Field
      label={`Enum options (${isFloat ? "numeric values" : "string values"})`}
      caption={
        isFloat
          ? "Values are numbers used directly in formula arithmetic."
          : "Values are strings compared inside conditions."
      }
    >
      <div
        data-testid="enum-options-list"
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 8,
          maxHeight: 220,
          overflowY: "auto",
        }}
      >
        {options.map((o) => (
          <div
            key={o.id}
            data-testid="enum-option-row"
            style={{ display: "flex", gap: 8, alignItems: "center" }}
          >
            <Input
              placeholder="Label"
              value={o.label}
              data-testid="enum-option-label"
              onChange={(e) => setOption(o.id, { label: e.target.value })}
            />
            <Input
              placeholder={isFloat ? "e.g. 130" : "e.g. comprehensive"}
              value={o.value}
              data-testid="enum-option-value"
              onChange={(e) => setOption(o.id, { value: e.target.value })}
            />
            <IconButton
              ariaLabel="Remove option"
              variant="ghost"
              onClick={() => delOption(o.id)}
            >
              <Icon name="trash" size={16} />
            </IconButton>
          </div>
        ))}

        <Button
          variant="tertiary"
          size="sm"
          leftIcon={<Icon name="plus" size={14} />}
          onClick={addOption}
          data-testid="add-option-btn"
          style={{ alignSelf: "flex-start" }}
        >
          Add option
        </Button>
      </div>
      {errorMessage && (
        <span
          data-testid="enum-options-error"
          style={{ color: "var(--pxl-text-danger)", fontSize: 12, marginTop: 2 }}
        >
          {errorMessage}
        </span>
      )}
    </Field>
  );
}
