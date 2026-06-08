"use client";

// TypeBadge renders a small coloured chip for one of the three VarType values.
// Used in the list view and the detail header. Keeps the colour mapping in one
// place so the rest of the UI doesn't need a per-type switch.

import type { VarType } from "@/lib/domain-types";

const LABEL: Record<VarType, string> = {
  string: "string",
  integer: "integer",
  array_string: "array_string",
};

const CLASS: Record<VarType, string> = {
  // Picked from Tailwind's stock palette — no theming to manage.
  string: "bg-blue-100 text-blue-800 border-blue-200",
  integer: "bg-emerald-100 text-emerald-800 border-emerald-200",
  array_string: "bg-purple-100 text-purple-800 border-purple-200",
};

interface Props {
  type: VarType;
  // testid helps Playwright + unit tests target without relying on text.
  testId?: string;
}

export function TypeBadge({ type, testId }: Props) {
  return (
    <span
      data-testid={testId ?? "type-badge"}
      data-type={type}
      className={
        "inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-mono " + CLASS[type]
      }
    >
      {LABEL[type]}
    </span>
  );
}
