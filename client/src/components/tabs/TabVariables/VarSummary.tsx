"use client";

// VarSummary.tsx — small fixed-width summary text for enum options / array
// elements / record fields count, matching the mockup helper.

import type { UIVariable } from "./varTypeBridge";

interface VarSummaryProps {
  v: UIVariable;
}

export function VarSummary({ v }: VarSummaryProps) {
  let text: string | null = null;

  if (v.type === "enum_string" || v.type === "enum_float") {
    text = `${v.options.length} options`;
  } else if (v.type === "array_string") {
    text = `${v.elements.length} values`;
  } else if (v.type === "record_list") {
    text = `${v.fields.length} fields`;
  }

  if (!text) {
    return <span style={{ width: 72, flexShrink: 0 }} />;
  }

  return (
    <span
      className="pxl-label-sm"
      data-testid="var-summary"
      style={{
        width: 72,
        flexShrink: 0,
        color: "var(--pxl-text-placeholder)",
        textAlign: "right",
      }}
    >
      {text}
    </span>
  );
}
