"use client";

// ResultPanel — displays evaluation result or empty/error state.

import { Card, Icon, Badge, Banner } from "@/ds";
import { Overline } from "@/components/common";
import { TraceRowBranch, TraceRowFormula } from "./TraceRow";
import type { EvaluateResult } from "./useEvaluate";

interface ResultPanelProps {
  out: EvaluateResult | null;
}

export function ResultPanel({ out }: ResultPanelProps) {
  if (!out) {
    return (
      <Card
        padding="lg"
        elevation="xs"
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 8,
          textAlign: "center",
          padding: "40px 24px",
        }}
      >
        <div
          style={{
            width: 48,
            height: 48,
            borderRadius: "var(--pxl-radius-xl)",
            background: "var(--pxl-surface-subtle)",
            display: "grid",
            placeItems: "center",
            color: "var(--pxl-icon-default)",
          }}
        >
          <Icon name="barChart" size={22} />
        </div>
        <span className="pxl-label-semibold">No result yet</span>
        <span
          className="pxl-body-sm"
          style={{ color: "var(--pxl-text-secondary)", maxWidth: 240 }}
        >
          Fill the inputs and press Calculate to run the rule.
        </span>
      </Card>
    );
  }

  return (
    <div
      data-testid="result-panel"
      className="ce-pop"
      style={{ display: "flex", flexDirection: "column", gap: 14 }}
    >
      {out.ok ? (
        <Card
          padding="lg"
          elevation="sm"
          style={{
            background: "var(--color-background-success)",
            border: "1px solid var(--color-green-green300)",
            display: "flex",
            flexDirection: "column",
            gap: 4,
          }}
        >
          <div
            style={{ display: "flex", alignItems: "center", gap: 8 }}
          >
            <Icon name="checkCircle" size={18} color="var(--pxl-icon-success)" />
            <Overline style={{ color: "var(--pxl-text-success)" }}>
              Result
            </Overline>
          </div>
          {/* Decimal value — displayed verbatim from backend, never re-parsed */}
          <span
            data-testid="result-value"
            style={{
              fontFamily: "var(--pxl-font-family)",
              fontSize: 38,
              lineHeight: "44px",
              fontWeight: 700,
              color: "var(--pxl-text-default)",
              letterSpacing: "-0.01em",
            }}
          >
            {out.value}
          </span>
        </Card>
      ) : (
        <Banner
          variant="danger"
          title={`422 · ${out.error}`}
          data-testid="result-error"
        >
          The engine stopped before producing a result. Fix the input or rule and
          run again.
        </Banner>
      )}

      {out.trace && (
        <Card
          padding="md"
          elevation="xs"
          style={{ display: "flex", flexDirection: "column", gap: 10 }}
        >
          <Overline>Evaluation trace</Overline>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {(out.trace.branches ?? []).map((b, i) => (
              <TraceRowBranch key={i} branch={b} depth={0} />
            ))}
            {out.trace.formula !== undefined && (
              <TraceRowFormula
                formula={out.trace.formula}
                value={out.trace.value}
                depth={0}
              />
            )}
            {!out.ok && (
              <div
                style={{
                  paddingLeft: 4,
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  color: "var(--pxl-text-danger)",
                }}
              >
                <Icon name="alertCircle" size={15} />
                <span
                  className="pxl-label-sm-semibold"
                  style={{ color: "var(--pxl-text-danger)" }}
                >
                  halted: {out.error}
                </span>
              </div>
            )}
          </div>
          {out.ok && out.trace.value && (
            <div
              className="pxl-overline"
              style={{ color: "var(--pxl-text-secondary)", marginTop: 4 }}
            >
              Final value: {out.trace.value}
            </div>
          )}
        </Card>
      )}

      {/* Badge for missing trace */}
      {out.ok && !out.trace && (
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <Badge variant="neutral">trace not available</Badge>
        </div>
      )}
    </div>
  );
}
