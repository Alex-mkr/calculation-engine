"use client";

// Placeholder for R6 — Variables tab.
// Accepts the same { rule } prop shape so R6 can replace this file with no
// wiring changes in the parent.

import { EmptyState } from "@/components/common";
import type { RuleDetailData } from "@/components/rules/RuleDetail/types";

interface TabVariablesProps {
  rule: RuleDetailData;
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function TabVariables(_props: TabVariablesProps) {
  return (
    <div data-testid="tab-variables">
      <EmptyState
        icon="variable"
        title="Variables — coming in R6"
        message="Define the inputs for your rule. Per-rule variable management will be available in R6."
      />
    </div>
  );
}
