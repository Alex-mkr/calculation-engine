"use client";

// TabEvaluate — Evaluate tab: per-variable typed inputs, Calculate / Clear /
// Fill sample buttons, and a sticky result + trace panel.
//
// Layout: grid 1.1fr / 0.9fr  (inputs left, result right) matching mockup.
// The Calculate button calls POST /v1/definitions/{id}/evaluate-preview.

import { useEffect, useState, useCallback } from "react";
import { Card, Button, Icon } from "@/ds";
import { EmptyState } from "@/components/common";
import { api } from "@/lib/api";
import { toUI } from "@/components/tabs/TabVariables/varTypeBridge";
import type { UIVariable } from "@/components/tabs/TabVariables/varTypeBridge";
import type { RuleDetailData } from "@/components/rules/RuleDetail/types";
import { InputControl } from "./InputControl";
import { ResultPanel } from "./ResultPanel";
import { useEvaluate } from "./useEvaluate";

interface TabEvaluateProps {
  rule: RuleDetailData;
}

export function TabEvaluate({ rule }: TabEvaluateProps) {
  const [vars, setVars] = useState<UIVariable[]>([]);
  const [loadingVars, setLoadingVars] = useState(true);

  // Load variables on mount and when the rule changes.
  const loadVars = useCallback(async () => {
    setLoadingVars(true);
    const result = await api.variables.list(rule.id);
    if (!result.error) {
      setVars((result.data.variables ?? []).map(toUI));
    }
    setLoadingVars(false);
  }, [rule.id]);

  useEffect(() => {
    // Intentional async fetch on mount — setState is inside the async callback
    // (not the effect body itself), matching client/AGENTS.md guidance.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadVars();
  }, [loadVars]);

  const { inputs, result, running, setInput, run, fillSample, clear } =
    useEvaluate(rule.id, vars);

  const noVars = !loadingVars && vars.length === 0;

  return (
    <div
      data-testid="tab-evaluate"
      className="ce-fadein"
      style={{
        display: "grid",
        gridTemplateColumns: "minmax(0, 1.1fr) minmax(0, 0.9fr)",
        gap: 20,
        alignItems: "start",
      }}
    >
      {/* Left: Inputs card */}
      <Card
        padding="lg"
        elevation="xs"
        style={{ display: "flex", flexDirection: "column", gap: 16 }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <div
            style={{ display: "flex", flexDirection: "column", gap: 2 }}
          >
            <span className="pxl-h3">Inputs</span>
            <span
              className="pxl-body-sm"
              style={{ color: "var(--pxl-text-secondary)" }}
            >
              Supply a value for each variable, then calculate.
            </span>
          </div>
          {!noVars && (
            <Button variant="tertiary" size="sm" onClick={fillSample}>
              Fill sample
            </Button>
          )}
        </div>

        {loadingVars ? (
          <span
            className="pxl-body-sm"
            style={{ color: "var(--pxl-text-secondary)" }}
          >
            Loading variables…
          </span>
        ) : noVars ? (
          <EmptyState
            icon="settings"
            title="No variables to evaluate"
            message="Add variables on the Variables tab — they appear here as input fields."
          />
        ) : (
          <>
            <div
              style={{ display: "flex", flexDirection: "column", gap: 14 }}
            >
              {vars.map((v) => (
                <InputControl
                  key={v.id ?? v.key}
                  v={v}
                  value={inputs[v.key]}
                  onChange={(val) => setInput(v.key, val)}
                />
              ))}
            </div>
            <div style={{ display: "flex", gap: 8, paddingTop: 4 }}>
              <Button
                variant="primary"
                leftIcon={<Icon name="barChart" size={16} />}
                onClick={() => void run()}
                disabled={running}
                data-testid="calculate-btn"
              >
                {running ? "Calculating…" : "Calculate"}
              </Button>
              <Button variant="secondary" onClick={clear} disabled={running}>
                Clear
              </Button>
            </div>
          </>
        )}
      </Card>

      {/* Right: Result panel (sticky) */}
      <div
        style={{
          position: "sticky",
          top: 16,
          display: "flex",
          flexDirection: "column",
          gap: 16,
        }}
      >
        <ResultPanel out={result} />
      </div>
    </div>
  );
}
