"use client";

interface ConnectorProps {
  op: "AND" | "OR";
}

/** Renders the AND/OR line connector between sibling condition rows. */
export function Connector({ op }: ConnectorProps) {
  return (
    <div
      style={{ display: "flex", alignItems: "center", gap: 8, paddingLeft: 2 }}
    >
      <span
        className="pxl-label-sm-semibold"
        style={{
          color:
            op === "AND"
              ? "var(--pxl-text-brand)"
              : "var(--pxl-text-highlight)",
          fontSize: 11,
          letterSpacing: "0.04em",
        }}
      >
        {op}
      </span>
      <span
        style={{
          flex: 1,
          height: 1,
          background: "var(--pxl-border-subtle)",
        }}
      />
    </div>
  );
}
