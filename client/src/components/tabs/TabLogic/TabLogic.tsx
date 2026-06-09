"use client";

// TabLogic — Logic setup tab. Delegates to RootNode for the tree UI and
// owns the useLogic hook. The user must click Save explicitly — no save on
// change — so a half-typed formula can never be sent to the backend.

import { Banner, Button } from "@/ds";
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

  const { tree, status, dirty, errorByNodeId, rawErrors, setTree, save, validate } =
    useLogic({
      definitionId: rule.id,
      initialRuleTree: ruleTree,
      variables: vars,
    });

  const noVars = vars.length === 0;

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

        {/* Status indicator + Save/Validate actions */}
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
          {status === "saved" && !dirty && (
            <span
              className="pxl-label-sm-semibold"
              style={{ color: "var(--pxl-text-success)" }}
              data-testid="logic-save-status"
            >
              Saved
            </span>
          )}
          {status === "error" && (
            <span
              className="pxl-label-sm-semibold"
              style={{ color: "var(--pxl-text-danger)" }}
              data-testid="logic-save-status"
            >
              Save failed
            </span>
          )}
          {dirty && status !== "saving" && (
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
            disabled={!dirty || status === "saving"}
            data-testid="logic-save-btn"
          >
            Save
          </Button>
        </div>
      </div>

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
    </div>
  );
}
