"use client";

// InputControl — renders the right input control for a variable based on its type.
// Ported from mockup/tabEvaluate.jsx InputControl.

import { Input, Select } from "@/ds";
import { TypeBadge, ChipPicker } from "@/components/common";
import { RecordListInput } from "./RecordListInput";
import type { UIVariable } from "@/components/tabs/TabVariables/varTypeBridge";
import type { RecordRow } from "./RecordListInput";

interface InputControlProps {
  v: UIVariable;
  value: unknown;
  onChange: (value: unknown) => void;
}

function Caption({ notes }: { notes?: string }) {
  if (!notes) return null;
  return (
    <span
      className="pxl-label-sm"
      style={{
        color: "var(--pxl-text-secondary)",
        display: "block",
        marginTop: 6,
      }}
    >
      {notes}
    </span>
  );
}

export function InputControl({ v, value, onChange }: InputControlProps) {
  const head = (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        marginBottom: 6,
      }}
    >
      <span className="pxl-label-semibold">
        {v.key}
        {v.required && (
          <span
            style={{ color: "var(--pxl-text-danger)", marginLeft: 2 }}
          >
            *
          </span>
        )}
      </span>
      <TypeBadge type={v.type} />
    </div>
  );

  if (v.type === "enum_string" || v.type === "enum_float") {
    return (
      <div data-testid={`input-${v.key}`}>
        {head}
        <Select
          placeholder="Select…"
          options={v.options.map((o) => ({
            value: String(o.value),
            label: `${o.label}  ·  ${o.value}`,
          }))}
          value={String(value ?? "")}
          onChange={(val: string) => onChange(val)}
        />
        <Caption notes={v.description} />
      </div>
    );
  }

  if (v.type === "array_string") {
    const arr = (value as string[] | undefined) ?? [];
    const toggle = (e: string) => {
      const has = arr.includes(e);
      onChange(has ? arr.filter((x) => x !== e) : [...arr, e]);
    };
    return (
      <div data-testid={`input-${v.key}`}>
        {head}
        <ChipPicker
          options={v.elements}
          selected={arr}
          onToggle={toggle}
          emptyHint="no element values defined"
        />
        <Caption notes={v.description} />
      </div>
    );
  }

  if (v.type === "record_list") {
    const rows = (value as RecordRow[] | undefined) ?? [];
    return (
      <div data-testid={`input-${v.key}`}>
        {head}
        <RecordListInput
          v={v}
          value={rows}
          onChange={(rows) => onChange(rows)}
        />
        <Caption notes={v.description} />
      </div>
    );
  }

  if (v.type === "float") {
    return (
      <div data-testid={`input-${v.key}`}>
        {head}
        <Input
          type="number"
          placeholder="0"
          value={typeof value === "string" ? value : ""}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
            onChange(e.target.value)
          }
        />
        <Caption notes={v.description} />
      </div>
    );
  }

  // string (default)
  return (
    <div data-testid={`input-${v.key}`}>
      {head}
      <Input
        placeholder="text value"
        value={typeof value === "string" ? value : ""}
        onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
          onChange(e.target.value)
        }
      />
      <Caption notes={v.description} />
    </div>
  );
}
