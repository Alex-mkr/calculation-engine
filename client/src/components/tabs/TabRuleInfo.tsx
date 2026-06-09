"use client";

// Tab: Rule Info — edit companyId, name, description.
// Ports mockup/tabRuleInfo.jsx.
// Each field calls save(patch) on blur; errors from 422 are shown inline.

import { useState } from "react";
import { Card, Input } from "@/ds";
import { Field } from "@/components/common";
import type { RuleDetailData, RuleDetailPatch, FieldErrors, SaveStatus } from "@/components/rules/RuleDetail/types";

interface TabRuleInfoProps {
  rule: RuleDetailData;
  save: (patch: RuleDetailPatch) => void;
  status: SaveStatus;
  fieldErrors: FieldErrors;
}

export function TabRuleInfo({ rule, save, fieldErrors }: TabRuleInfoProps) {
  // Local field state tracks keystrokes; blur commits.
  const [companyId, setCompanyId] = useState(rule.companyId ?? "");
  const [name, setName] = useState(rule.name ?? "");
  const [description, setDescription] = useState(rule.description ?? "");
  const [descFocused, setDescFocused] = useState(false);

  function handleBlur(field: keyof RuleDetailPatch, value: string) {
    save({ [field]: value });
  }

  return (
    <div
      data-testid="tab-rule-info"
      className="ce-fadein"
      style={{ maxWidth: 620, display: "flex", flexDirection: "column", gap: 20 }}
    >
      <Card
        padding="lg"
        elevation="xs"
        style={{ display: "flex", flexDirection: "column", gap: 18 }}
      >
        {/* Header */}
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span className="pxl-h3">Rule details</span>
          <span
            className="pxl-body-sm"
            style={{ color: "var(--pxl-text-secondary)" }}
          >
            Identifying information for this calculation rule.
          </span>
        </div>

        {/* Company ID */}
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <Input
            label="Company ID"
            required
            placeholder="e.g. CMP-1001"
            caption="Scopes the rule to a tenant / company."
            value={companyId}
            onChange={(e) => setCompanyId(e.target.value)}
            onBlur={() => handleBlur("companyId", companyId)}
            data-testid="input-company-id"
          />
          {fieldErrors.companyId && (
            <span
              className="pxl-label-sm"
              style={{ color: "var(--pxl-text-danger)" }}
              data-testid="error-company-id"
            >
              {fieldErrors.companyId}
            </span>
          )}
        </div>

        {/* Rule name */}
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <Input
            label="Rule name"
            required
            placeholder="e.g. Vehicle Insurance Premium"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => handleBlur("name", name)}
            data-testid="input-name"
          />
          {fieldErrors.name && (
            <span
              className="pxl-label-sm"
              style={{ color: "var(--pxl-text-danger)" }}
              data-testid="error-name"
            >
              {fieldErrors.name}
            </span>
          )}
        </div>

        {/* Description */}
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <Field
            label="Description"
            caption="What this rule computes and when it applies."
          >
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              onFocus={() => setDescFocused(true)}
              onBlur={() => {
                setDescFocused(false);
                handleBlur("description", description);
              }}
              placeholder="Describe the calculation…"
              data-testid="input-description"
              style={{
                width: "100%",
                resize: "vertical",
                padding: "10px 12px",
                borderStyle: "solid",
                borderColor: descFocused
                  ? "var(--pxl-border-focused)"
                  : "var(--pxl-border-default)",
                borderTopWidth: 1,
                borderLeftWidth: 1,
                borderRightWidth: 1,
                borderBottomWidth: 1.5,
                borderRadius: "var(--pxl-radius-sm)",
                fontFamily: "var(--pxl-font-family)",
                fontSize: 14,
                lineHeight: "20px",
                color: "var(--pxl-text-default)",
                outline: "none",
                background: "var(--pxl-surface-card)",
                boxSizing: "border-box",
                boxShadow: descFocused ? "var(--pxl-shadow-focus)" : "none",
              }}
            />
          </Field>
          {fieldErrors.description && (
            <span
              className="pxl-label-sm"
              style={{ color: "var(--pxl-text-danger)" }}
              data-testid="error-description"
            >
              {fieldErrors.description}
            </span>
          )}
        </div>
      </Card>
    </div>
  );
}
