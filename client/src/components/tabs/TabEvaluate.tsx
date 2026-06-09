"use client";

// Placeholder for R8 — Evaluate tab.
// Accepts the same { rule } prop shape so R8 can replace this file with no
// wiring changes in the parent.

import { EmptyState } from "@/components/common";
import type { RuleDetailData } from "@/components/rules/RuleDetail/types";

interface TabEvaluateProps {
  rule: RuleDetailData;
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function TabEvaluate(_props: TabEvaluateProps) {
  return (
    <div data-testid="tab-evaluate">
      <EmptyState
        icon="playCircle"
        title="Evaluate — coming in R8"
        message="Test your rule with sample input values and inspect the step-by-step trace. The evaluate tab will be available in R8."
      />
    </div>
  );
}
