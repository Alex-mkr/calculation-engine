"use client";

import { Input, Select } from "@/ds";
import { ChipPicker } from "@/components/common";
import type { UIComparison } from "./uiTypes";
import type { DefinitionVariable } from "@/lib/api/definitions";

interface ValueControlProps {
  cmp: UIComparison;
  v: DefinitionVariable | undefined;
  onChange: (updated: UIComparison) => void;
}

/**
 * Picks the appropriate RHS input based on the LHS variable's type and
 * the selected operator.
 */
export function ValueControl({ cmp, v, onChange }: ValueControlProps) {
  // No variable selected yet
  if (!v) {
    return <Input disabled placeholder="select a variable first" />;
  }

  // IN / IS → chip picker over array_string elements
  if (cmp.operator === "IN" || cmp.operator === "IS") {
    const toggle = (e: string) => {
      const has = cmp.list.includes(e);
      onChange({
        ...cmp,
        list: has ? cmp.list.filter((x) => x !== e) : [...cmp.list, e],
      });
    };
    return (
      <div
        style={{ minHeight: 36, display: "flex", alignItems: "center", padding: "4px 0" }}
      >
        <ChipPicker
          options={v.elements ?? []}
          selected={cmp.list}
          onToggle={toggle}
          emptyHint="no element values defined"
        />
      </div>
    );
  }

  // Enum variable → dropdown of option values
  if (v.type === "enum_string" || v.type === "enum_float") {
    return (
      <Select
        placeholder="value"
        options={(v.options ?? []).map((o) => ({
          value: String(o.value),
          label: `${o.key}  ·  ${o.value}`,
        }))}
        value={String(cmp.value)}
        onChange={(val) => onChange({ ...cmp, value: val })}
      />
    );
  }

  // Float variable → numeric input
  if (v.type === "float") {
    return (
      <Input
        type="number"
        placeholder="number"
        value={cmp.value}
        onChange={(e) => onChange({ ...cmp, value: e.target.value })}
      />
    );
  }

  // array_string / record_list without IN/IS → disabled hint
  if (v.type === "array_string" || v.type === "record_list") {
    return (
      <Input
        disabled
        placeholder={`use IN / IS with ${v.type === "array_string" ? "array" : "record_list"}`}
      />
    );
  }

  // string / fallback → plain text input
  return (
    <Input
      placeholder="text"
      value={cmp.value}
      onChange={(e) => onChange({ ...cmp, value: e.target.value })}
    />
  );
}
