"use client";

// TabLogic — Logic setup tab. Delegates to RootNode for the tree UI and
// owns the useLogic hook. The user must click Save explicitly — no save on
// change — so a half-typed formula can never be sent to the backend.

import { Banner, Button } from "@/ds";
import { ConfirmDialog } from "@/components/common";
import { useLogic } from "./useLogic";
import { RootNode } from "./RootNode";
import type { RuleDetailData } from "@/components/rules/RuleDetail/types";
import type { DefinitionVariable } from "@/lib/api/definitions";
import { api } from "@/lib/api";
import { useEffect, useMemo, useState } from "react";

interface TabLogicProps {
  rule: RuleDetailData;
}

export function TabLogic({ rule }: TabLogicProps) {
  // The rule-detail GET does not return variables; load them on mount so the
  // builder dropdowns + the formula chip toolbar are populated.
  const [vars, setVars] = useState<DefinitionVariable[]>(
    () => (rule.variables ?? []) as DefinitionVariable[],
  );
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch on mount
    void (async () => {
      const result = await api.variables.list(rule.id);
      if (!result.error) {
        setVars(result.data.variables as DefinitionVariable[]);
      }
    })();
  }, [rule.id]);

  const varsByKey = useMemo(() => {
    const m: Record<string, DefinitionVariable> = {};
    vars.forEach((v) => {
      m[v.key] = v;
    });
    return m;
  }, [vars]);

  const ruleTree = useMemo(() => {
    return rule.ruleTree ?? null;
  }, [rule]);

  const {
    tree,
    status,
    dirty,
    errorByNodeId,
    rawErrors,
    published,
    hasDraft,
    setTree,
    save,
    validate,
    publish,
  } = useLogic({
    definitionId: rule.id,
    initialRuleTree: ruleTree,
    variables: vars,
    initialPublished: rule.publishedVersion ?? null,
    initialHasDraft: rule.hasDraft ?? false,
  });

  const noVars = vars.length === 0;
  const [confirmPublish, setConfirmPublish] = useState(false);

  // Publish is allowed when there's an open draft (just saved or pre-existing)
  // and there are no unsaved changes — force the user through Save first so
  // they always know what's being snapshotted.
  const canPublish = hasDraft && !dirty && status !== "saving" && status !== "publishing";

  return (
    <div
      data-testid="tab-logic"
      className="ce-fadein"
      style={{ display: "flex", flexDirection: "column", gap: 16 }}
    >
      {/* Header row */}
      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span className="pxl-h3" data-testid="tab-logic-heading">
            Logic setup
          </span>
          <span
            className="pxl-body-sm"
            style={{ color: "var(--pxl-text-secondary)" }}
          >
            Build the rule tree: nested conditions choose which leaf formula
            produces the result.
          </span>
        </div>

        {/* Status indicator + Save/Validate/Publish actions */}
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
          {status === "saving" && (
            <span
              className="pxl-label-sm-semibold"
              style={{ color: "var(--pxl-text-secondary)" }}
              data-testid="logic-save-status"
            >
              Saving…
            </span>
          )}
          {status === "publishing" && (
            <span
              className="pxl-label-sm-semibold"
              style={{ color: "var(--pxl-text-secondary)" }}
              data-testid="logic-save-status"
            >
              Publishing…
            </span>
          )}
          {status === "saved" && !dirty && (
            <span
              className="pxl-label-sm-semibold"
              style={{ color: "var(--pxl-text-success)" }}
              data-testid="logic-save-status"
            >
              Saved
            </span>
          )}
          {status === "published" && (
            <span
              className="pxl-label-sm-semibold"
              style={{ color: "var(--pxl-text-success)" }}
              data-testid="logic-save-status"
            >
              Published v{published?.version}
            </span>
          )}
          {status === "error" && (
            <span
              className="pxl-label-sm-semibold"
              style={{ color: "var(--pxl-text-danger)" }}
              data-testid="logic-save-status"
            >
              Failed
            </span>
          )}
          {dirty && status !== "saving" && status !== "publishing" && (
            <span
              className="pxl-label-sm-semibold"
              style={{ color: "var(--pxl-text-warning, var(--pxl-text-secondary))" }}
              data-testid="logic-dirty-indicator"
            >
              Unsaved changes
            </span>
          )}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void validate()}
            data-testid="logic-validate-btn"
          >
            Validate
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => void save()}
            disabled={!dirty || status === "saving" || status === "publishing"}
            data-testid="logic-save-btn"
          >
            Save
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => setConfirmPublish(true)}
            disabled={!canPublish}
            data-testid="logic-publish-btn"
          >
            Publish
          </Button>
        </div>
      </div>

      {/* Status banner: what version the integration API will serve */}
      <PublishStatusBanner published={published} hasDraft={hasDraft} dirty={dirty} ruleKey={rule.key} />

      {/* Error banner: fallback when errors can't be mapped to nodes */}
      {status === "error" && rawErrors.length > 0 && errorByNodeId.size === 0 && (
        <Banner variant="danger" title="Validation errors">
          <ul style={{ margin: 0, paddingLeft: 16 }}>
            {rawErrors.map((e, i) => (
              <li key={i} className="pxl-label-sm">
                <code>{e.path}</code>: {e.message}
              </li>
            ))}
          </ul>
        </Banner>
      )}

      {!noVars && (
        <Banner variant="info" title="How it reads">
          Each <b>IF</b> tests a condition group; if true the <b>THEN</b>{" "}
          result is used, otherwise the <b>ELSE</b> result. An ELSE can hold a
          final formula or another nested IF (an ELSE&nbsp;IF).
        </Banner>
      )}

      <RootNode
        node={tree}
        vars={vars}
        varsByKey={varsByKey}
        onChange={setTree}
        errorByNodeId={errorByNodeId}
      />

      {confirmPublish && (
        <ConfirmDialog
          title="Publish this rule?"
          message={
            published
              ? `This creates version ${published.version + 1} and replaces v${published.version} as the version the Integration API serves. Published versions are immutable.`
              : `This creates version 1 and makes the rule available via the Integration API (GET /v1/integration/rules and POST /v1/integration/rules/${rule.key}/evaluate). Published versions are immutable.`
          }
          confirmLabel="Publish"
          destructive={false}
          onConfirm={() => {
            setConfirmPublish(false);
            void publish();
          }}
          onClose={() => setConfirmPublish(false)}
        />
      )}
    </div>
  );
}

// ─── PublishStatusBanner ─────────────────────────────────────────────────────
// One-line summary of what the Integration API will see right now.

interface PublishStatusBannerProps {
  published: { version: number; createdAt: string } | null;
  hasDraft: boolean;
  dirty: boolean;
  ruleKey: string;
}

function PublishStatusBanner({
  published,
  hasDraft,
  dirty,
  ruleKey,
}: PublishStatusBannerProps) {
  let variant: "info" | "warning" | "success" = "info";
  let title: string;
  let body: React.ReactNode;

  if (!published && !hasDraft && !dirty) {
    variant = "info";
    title = "No version yet";
    body = (
      <>
        Start authoring the logic below. Click <b>Save</b> to persist a draft,
        then <b>Publish</b> to make it visible to the Integration API.
      </>
    );
  } else if (!published) {
    variant = "warning";
    title = "Draft only — not visible to the Integration API";
    body = (
      <>
        <code>GET /v1/integration/rules</code> will not return this rule until
        you publish a version. Click <b>Publish</b> when the draft is ready.
      </>
    );
  } else if (dirty || hasDraft) {
    variant = "warning";
    title = `Published v${published.version} · newer changes pending`;
    body = (
      <>
        The Integration API still serves <b>v{published.version}</b>. Save your
        latest edits, then click <b>Publish</b> to roll out v{published.version + 1}
        for rule <code>{ruleKey}</code>.
      </>
    );
  } else {
    variant = "success";
    title = `Published v${published.version}`;
    body = (
      <>
        Live on the Integration API: <code>GET /v1/integration/rules/{ruleKey}</code>{" "}
        and <code>POST /v1/integration/rules/{ruleKey}/evaluate</code>.
      </>
    );
  }

  return (
    <Banner variant={variant} title={title}>
      {body}
    </Banner>
  );
}
