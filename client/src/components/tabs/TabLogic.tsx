"use client";

// Placeholder for R7 — Logic setup tab.
// Accepts the same { rule } prop shape so R7 can replace this file with no
// wiring changes in the parent.

import { EmptyState } from "@/components/common";
import type { RuleDetailData } from "@/components/rules/RuleDetail/types";

interface TabLogicProps {
  rule: RuleDetailData;
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function TabLogic(_props: TabLogicProps) {
  return (
    <div data-testid="tab-logic">
      <EmptyState
        icon="gitBranch"
        title="Logic setup — coming in R7"
        message="Build IF/THEN/ELSE branches and nested conditions for your rule. The logic builder will be available in R7."
      />
    </div>
  );
}
