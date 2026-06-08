"use client";

// Rule detail page — 2-tab layout (Variables, Rule Config).
//
// Next.js 16: `params` is a Promise<{id:string}>. We unwrap with React.use()
// per AGENTS.md. All real logic lives in RuleDetailInner (exported for tests)
// so unit tests can render it directly with a plain string id without needing
// to navigate the Suspense/use() dance.

import { use } from "react";

import { RuleDetailInner } from "./RuleDetailInner";

interface Props {
  params: Promise<{ id: string }>;
}

export default function RuleDetailPage({ params }: Props) {
  // React.use() unwraps the Promise and suspends until it resolves.
  const { id } = use(params);
  return <RuleDetailInner id={id} />;
}
