"use client";

// RecordListInput — repeatable rows of cells for record_list variables.
// Ported from mockup/tabEvaluate.jsx RecordListInput.

import { Input, Button, IconButton, Icon } from "@/ds";
import type { UIVariable } from "@/components/tabs/TabVariables/varTypeBridge";

export type RecordRow = Record<string, string>;

interface RecordListInputProps {
  v: UIVariable;
  value: RecordRow[];
  onChange: (rows: RecordRow[]) => void;
}

export function RecordListInput({ v, value, onChange }: RecordListInputProps) {
  const fields = v.fields;

  if (fields.length === 0) {
    return (
      <span
        className="pxl-body-sm"
        style={{ color: "var(--pxl-text-placeholder)" }}
      >
        Define record fields on the Variables tab first.
      </span>
    );
  }

  const addRow = () => {
    const row: RecordRow = {};
    fields.forEach((f) => {
      row[f.key] = "";
    });
    onChange([...value, row]);
  };

  const setCell = (i: number, key: string, val: string) => {
    onChange(
      value.map((r, idx) => (idx === i ? { ...r, [key]: val } : r)),
    );
  };

  const delRow = (i: number) => {
    onChange(value.filter((_, idx) => idx !== i));
  };

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 8,
        border: "1px solid var(--pxl-border-default)",
        borderRadius: "var(--pxl-radius-md)",
        padding: 10,
      }}
    >
      {value.length === 0 && (
        <span
          className="pxl-label-sm"
          style={{ color: "var(--pxl-text-placeholder)" }}
        >
          No records — add one below.
        </span>
      )}
      {value.map((row, i) => (
        <div
          key={i}
          style={{ display: "flex", gap: 6, alignItems: "center" }}
        >
          {fields.map((f) => (
            <div key={f.key} style={{ flex: 1, minWidth: 0 }}>
              <Input
                type={f.type === "float" ? "number" : "text"}
                placeholder={f.key}
                value={row[f.key] ?? ""}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  setCell(i, f.key, e.target.value)
                }
              />
            </div>
          ))}
          <IconButton
            ariaLabel="Remove record"
            variant="ghost"
            onClick={() => delRow(i)}
          >
            <Icon name="close" size={15} />
          </IconButton>
        </div>
      ))}
      <Button
        variant="tertiary"
        size="sm"
        leftIcon={<Icon name="plus" size={14} />}
        onClick={addRow}
        style={{ alignSelf: "flex-start" }}
      >
        Add record
      </Button>
    </div>
  );
}
