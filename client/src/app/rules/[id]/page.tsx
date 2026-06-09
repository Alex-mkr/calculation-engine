"use client";

// Rule detail page — R5.
// params is a Promise in Next.js 16; unwrap with React.use() per AGENTS.md.
// Loads the rule once on mount; delegates all UI to <RuleDetail>.

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { usePixelReady } from "@/ds";
import { EmptyState } from "@/components/common";
import { Button } from "@/ds";
import { RuleDetail } from "@/components/rules/RuleDetail";
import { api } from "@/lib/api";
import type { RuleDetailData } from "@/components/rules/RuleDetail/types";

interface RuleDetailPageProps {
  params: Promise<{ id: string }>;
}

type LoadState = "loading" | "not_found" | "error" | "ready";

export default function RuleDetailPage({ params }: RuleDetailPageProps) {
  // params is a Promise in Next.js 16 — unwrap with React.use() per AGENTS.md.
  const { id } = use(params);
  const pixelReady = usePixelReady();
  const router = useRouter();

  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [rule, setRule] = useState<RuleDetailData | null>(null);

  useEffect(() => {
    void (async () => {
      const result = await api.definitions.get(id);
      if (result.error) {
        if (result.error.code === "NOT_FOUND") {
          setLoadState("not_found");
        } else {
          setLoadState("error");
        }
        return;
      }
      const d = result.data;
      // The rule tree lives on the draft version when one exists, otherwise on
      // the latest published version. Falling back to `d.ruleTree` keeps
      // backwards compat with the older flat shape the list endpoint uses.
      const latestPublished = (d.versions ?? [])
        .filter((v) => v.status === "published")
        .sort((a, b) => b.version - a.version)[0];
      const ruleTree =
        d.draft?.ruleTree ??
        latestPublished?.ruleTree ??
        d.ruleTree ??
        null;
      setRule({
        id: d.id,
        key: d.key,
        name: d.name,
        description: d.description ?? "",
        companyId: d.companyId ?? "",
        createdAt: d.createdAt,
        variables: d.variables ?? [],
        status: d.status,
        ruleTree,
        hasDraft: Boolean(d.draft?.ruleTree),
        publishedVersion: latestPublished
          ? {
              version: latestPublished.version,
              createdAt: latestPublished.createdAt,
            }
          : null,
      });
      setLoadState("ready");
    })();
  }, [id]);

  // Skeleton: DS not ready or rule still loading.
  if (!pixelReady || loadState === "loading") {
    return (
      <div
        data-testid="rule-detail-loading"
        style={{
          minHeight: 200,
          background: "var(--pxl-surface-subtle, #f8fafc)",
        }}
      />
    );
  }

  if (loadState === "not_found") {
    return (
      <div
        style={{
          maxWidth: 1100,
          margin: "0 auto",
          padding: "40px 32px",
        }}
      >
        <EmptyState
          icon="alertCircle"
          title="Rule not found"
          message="This rule may have been deleted or the URL is incorrect."
          action={
            <Button
              variant="secondary"
              onClick={() => router.push("/")}
            >
              Back to all rules
            </Button>
          }
        />
      </div>
    );
  }

  if (loadState === "error" || !rule) {
    return (
      <div
        style={{
          maxWidth: 1100,
          margin: "0 auto",
          padding: "40px 32px",
        }}
      >
        <EmptyState
          icon="alertTriangle"
          title="Failed to load rule"
          message="There was an error loading this rule. Please try again."
          action={
            <Button
              variant="secondary"
              onClick={() => router.push("/")}
            >
              Back to all rules
            </Button>
          }
        />
      </div>
    );
  }

  return <RuleDetail initial={rule} />;
}
