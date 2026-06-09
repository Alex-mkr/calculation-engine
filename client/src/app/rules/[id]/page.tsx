"use client";

// Rule detail page — placeholder for R5.
// Navigation from the Rules list already lands here; R5 will build the
// four-tab detail UI (Rule Info, Variables, Logic, Evaluate).

import { use } from "react";

interface RuleDetailPageProps {
  params: Promise<{ id: string }>;
}

export default function RuleDetailPage({ params }: RuleDetailPageProps) {
  // params is a Promise in Next.js 16 — unwrap with React.use() per AGENTS.md.
  const { id } = use(params);

  return (
    <div
      data-testid="rule-detail-placeholder"
      style={{
        maxWidth: 1100,
        margin: "0 auto",
        padding: "40px 32px",
      }}
    >
      <span
        className="pxl-body"
        style={{ color: "var(--pxl-text-secondary)" }}
      >
        Rule detail for <code>{id}</code> — coming in R5.
      </span>
    </div>
  );
}
