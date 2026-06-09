"use client";

import { Select, IconButton, Icon } from "@/ds";
import { ValueControl } from "./ValueControl";
import type { UIComparison } from "./uiTypes";
import type { DefinitionVariable } from "@/lib/api/definitions";

const SCALAR_OPS = [
  { value: "==", label: "== (equals)" },
  { value: "!=", label: "!= (not equal)" },
  { value: ">", label: "> (greater than)" },
  { value: ">=", label: ">= (at least)" },
  { value: "<", label: "< (less than)" },
  { value: "<=", label: "<= (at most)" },
];

const ARRAY_OPS = [
  { value: "IN", label: "IN (contains any of)" },
  { value: "IS", label: "IS (contains all of)" },
];

function opsForType(type: string) {
  return type === "array_string" ? ARRAY_OPS : SCALAR_OPS;
}

interface ComparisonRowProps {
  cmp: UIComparison;
  vars: DefinitionVariable[];
  varsByKey: Record<string, DefinitionVariable>;
  onChange: (updated: UIComparison) => void;
  onRemove: () => void;
  /** If provided, show a red outline on this row. */
  error?: string;
}

/** A single comparison row: variable picker + operator + value control + trash. */
export function ComparisonRow({
  cmp,
  vars,
  varsByKey,
  onChange,
  onRemove,
  error,
}: ComparisonRowProps) {
  const v = varsByKey[cmp.variable];
  const ops = v ? opsForType(v.type) : SCALAR_OPS;

  const onVarChange = (key: string) => {
    const nv = varsByKey[key];
    const validOps = nv ? opsForType(nv.type) : SCALAR_OPS;
    const op = validOps.some((o) => o.value === cmp.operator)
      ? cmp.operator
      : validOps[0].value;
    onChange({ ...cmp, variable: key, operator: op, value: "", list: [] });
  };

  return (
    <div
      data-testid={`comparison-row-${cmp.id}`}
      style={{
        display: "flex",
        alignItems: "flex-start",
        gap: 8,
        background: "var(--pxl-surface-card)",
        border: `1px solid ${error ? "var(--pxl-border-danger, var(--color-red-red400))" : "var(--pxl-border-default)"}`,
        borderRadius: "var(--pxl-radius-md)",
        padding: 8,
      }}
    >
      <div style={{ width: 168, flexShrink: 0 }}>
        <Select
          placeholder="variable"
          options={vars.map((x) => ({ value: x.key, label: x.key }))}
          value={cmp.variable}
          onChange={onVarChange}
        />
      </div>
      <div style={{ width: 132, flexShrink: 0 }}>
        <Select
          placeholder="op"
          options={ops}
          value={cmp.operator}
          onChange={(op) => onChange({ ...cmp, operator: op })}
        />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <ValueControl cmp={cmp} v={v} onChange={onChange} />
      </div>
      <IconButton ariaLabel="Remove condition" variant="ghost" onClick={onRemove}>
        <Icon name="trash" size={16} />
      </IconButton>
    </div>
  );
}
