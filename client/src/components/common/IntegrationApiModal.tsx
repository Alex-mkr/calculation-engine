"use client";

// IntegrationApiModal — opened from the top navbar. Documents the External
// Integration API surface (SPEC §14.2 / FR-21):
//
//   GET  /v1/integration/rules                       list published rules
//   GET  /v1/integration/rules/{key}                 get rule detail
//   POST /v1/integration/rules/{key}/evaluate        evaluate a rule
//
// Each endpoint renders runnable cURL / JSON / JS snippets inside a Monaco
// editor for syntax highlighting + a one-shot copy button. The Monaco bundle
// loads lazily from a CDN — see `MonacoCode.tsx` — so the page weight stays
// the same when this modal isn't open.

import { useState, useMemo } from "react";
import { Button, Icon, Banner, Select } from "@/ds";
import { Modal } from "./Modal";
import { MonacoCode, type MonacoLanguage } from "./MonacoCode";
import { api } from "@/lib/api";
import { useEffect } from "react";

interface IntegrationApiModalProps {
  onClose: () => void;
}

export function IntegrationApiModal({ onClose }: IntegrationApiModalProps) {
  // Base URL: use the env override at build time, fall back to the current
  // origin so cURL samples copy something the user can actually run.
  const baseUrl = useMemo(() => {
    const envBase = process.env.NEXT_PUBLIC_INTEGRATION_BASE;
    if (envBase) return envBase.replace(/\/+$/, "");
    if (typeof window !== "undefined") {
      return window.location.origin;
    }
    return "https://your-host";
  }, []);

  // Pull the list of published rule keys so the user can pick a real one
  // instead of editing RULE_KEY by hand. Empty list when nothing is published —
  // the snippets keep the RULE_KEY placeholder in that case.
  const [ruleKeys, setRuleKeys] = useState<string[]>([]);
  const [selectedKey, setSelectedKey] = useState<string>("RULE_KEY");
  useEffect(() => {
    void (async () => {
      const result = await api.definitions.listIntegration();
      if (!result.error) {
        const keys = result.data.rules.map((r) => r.key);
        setRuleKeys(keys);
        if (keys[0]) setSelectedKey(keys[0]);
      }
    })();
  }, []);

  const key = selectedKey || "RULE_KEY";
  const listCurl = `curl -sS '${baseUrl}/v1/integration/rules'`;
  const detailCurl = `curl -sS '${baseUrl}/v1/integration/rules/${key}'`;
  const evaluateCurl = `curl -sS -X POST '${baseUrl}/v1/integration/rules/${key}/evaluate' \\
  -H 'Content-Type: application/json' \\
  -d '{
    "variables": {
      "sum_insured": 200000,
      "vehicle_age": 3,
      "claims_count": 0,
      "coverage_type": "comprehensive",
      "region": 130,
      "addons": ["flood"]
    },
    "trace": true
  }'`;

  const evaluateFetch = `const resp = await fetch(
  '${baseUrl}/v1/integration/rules/${key}/evaluate',
  {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      variables: {
        sum_insured: 200000,
        coverage_type: 'comprehensive',
        region: 130,
        // ... the rest of the rule's required variables
      },
      trace: true,
    }),
  },
);
const result = await resp.json();
// → { value: "8125.00", ruleVersion: 7, trace?: { ... } }`;

  const listResponseSample = `{
  "rules": [
    {
      "key": "vehicle_premium",
      "name": "Vehicle Insurance Premium",
      "version": 3,
      "description": "Annual motor premium",
      "companyId": "CMP-1001"
    },
    {
      "key": "expense_reimburse",
      "name": "Expense Reimbursement",
      "version": 1,
      "description": "Approved expenses with a cap",
      "companyId": "CMP-1001"
    }
  ]
}`;

  const detailResponseSample = `{
  "key": "vehicle_premium",
  "name": "Vehicle Insurance Premium",
  "description": "Annual motor premium",
  "companyId": "CMP-1001",
  "version": 3,
  "ruleTree": {
    "kind": "conditional",
    "conditional": { "branches": [], "else": {} }
  },
  "variables": [
    { "key": "sum_insured", "name": "Sum Insured", "type": "float",
      "required": true, "isEnum": false },
    { "key": "coverage_type", "name": "Coverage Type", "type": "string",
      "required": true, "isEnum": true,
      "options": [
        { "key": "Comprehensive",    "value": "comprehensive" },
        { "key": "Third Party Only", "value": "third_party"   }
      ]
    },
    { "key": "region", "name": "Region", "type": "float",
      "required": true, "isEnum": true,
      "options": [
        { "key": "Metro / High Risk", "value": 130 },
        { "key": "Urban",             "value": 110 },
        { "key": "Rural / Low Risk",  "value": 100 }
      ]
    },
    { "key": "addons", "name": "Addons", "type": "array_string",
      "required": false, "isEnum": false,
      "elements": ["flood", "roadside", "windscreen"]
    }
  ]
}`;

  const evaluateResponseSample = `{
  "value": "8125.00",
  "ruleVersion": 3,
  "trace": {
    "branches": [
      { "path": "root", "matchedBranch": -1 },
      { "path": "root.else", "matchedBranch": 0 }
    ],
    "formula": "{sum_insured} * 0.025 * ({region} / 100) * 1.25",
    "value": "8125.00"
  }
}`;

  return (
    <Modal
      title="Integration API"
      subtitle="Three endpoints for consuming systems. Pick a rule key below to fill the snippets."
      onClose={onClose}
      width={820}
      footer={
        <Button variant="primary" onClick={onClose} data-testid="api-modal-close">
          Close
        </Button>
      }
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 20,
          paddingBottom: 8,
        }}
      >
        <Banner variant="info" title="Authoritative reference">
          See <code>SPEC.md §14.2</code> for the full contract. All requests are
          JSON over HTTPS; <code>value</code> is returned as a decimal string so
          JS clients don&apos;t lose precision.
        </Banner>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            padding: "8px 12px",
            background: "var(--pxl-surface-subtle)",
            borderRadius: "var(--pxl-radius-md)",
          }}
        >
          <span
            className="pxl-label-sm-semibold"
            style={{ color: "var(--pxl-text-secondary)", flexShrink: 0 }}
          >
            Rule key
          </span>
          <div style={{ flex: 1, maxWidth: 320 }}>
            {ruleKeys.length === 0 ? (
              <span
                className="pxl-label-sm"
                style={{ color: "var(--pxl-text-placeholder)" }}
              >
                No published rules yet — snippets use the <code>RULE_KEY</code> placeholder.
              </span>
            ) : (
              <Select
                value={selectedKey}
                onChange={(val: string) => setSelectedKey(val)}
                options={ruleKeys.map((k) => ({ value: k, label: k }))}
                data-testid="rule-key-select"
              />
            )}
          </div>
        </div>

        <EndpointSection
          method="GET"
          path="/v1/integration/rules"
          summary="List published rules"
          description="Returns every rule that has at least one published version."
          requestSnippet={listCurl}
          responseSnippet={listResponseSample}
        />

        <EndpointSection
          method="GET"
          path={`/v1/integration/rules/${key}`}
          summary="Get a rule's detail"
          description="The full schema for one rule: the rule tree plus every variable the caller must supply, with enum options and array_string elements for typed input rendering."
          requestSnippet={detailCurl}
          responseSnippet={detailResponseSample}
        />

        <EndpointSection
          method="POST"
          path={`/v1/integration/rules/${key}/evaluate`}
          summary="Evaluate the rule"
          description="Runs the latest published version against the supplied variables. Pass trace:true to get the per-branch decision log."
          requestSnippet={evaluateCurl}
          responseSnippet={evaluateResponseSample}
          extraSnippet={{
            label: "JavaScript (fetch)",
            language: "javascript",
            code: evaluateFetch,
          }}
        />
      </div>
    </Modal>
  );
}

// ─── EndpointSection ──────────────────────────────────────────────────────────

interface EndpointSectionProps {
  method: "GET" | "POST";
  path: string;
  summary: string;
  description: string;
  requestSnippet: string;
  responseSnippet: string;
  extraSnippet?: { label: string; language: MonacoLanguage; code: string };
}

function EndpointSection({
  method,
  path,
  summary,
  description,
  requestSnippet,
  responseSnippet,
  extraSnippet,
}: EndpointSectionProps) {
  const methodPalette =
    method === "GET"
      ? { bg: "var(--color-background-success)", fg: "var(--pxl-text-success)" }
      : { bg: "var(--color-background-brand)", fg: "var(--pxl-text-brand)" };

  return (
    <section
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 10,
        borderTop: "1px solid var(--pxl-border-subtle)",
        paddingTop: 16,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          flexWrap: "wrap",
        }}
      >
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            height: 22,
            padding: "0 8px",
            borderRadius: "var(--pxl-radius-sm)",
            background: methodPalette.bg,
            color: methodPalette.fg,
            fontFamily: "ui-monospace, SFMono-Regular, monospace",
            fontSize: 11.5,
            fontWeight: 700,
            letterSpacing: "0.04em",
          }}
        >
          {method}
        </span>
        <code
          className="ce-mono"
          style={{
            fontSize: 13,
            color: "var(--pxl-text-default)",
            background: "var(--pxl-surface-subtle)",
            padding: "2px 8px",
            borderRadius: "var(--pxl-radius-sm)",
          }}
        >
          {path}
        </code>
      </div>
      <span className="pxl-label-semibold">{summary}</span>
      <span
        className="pxl-body-sm"
        style={{ color: "var(--pxl-text-secondary)" }}
      >
        {description}
      </span>

      <CodeBlock label="Request (cURL)" language="shell" code={requestSnippet} />
      {extraSnippet && (
        <CodeBlock
          label={extraSnippet.label}
          language={extraSnippet.language}
          code={extraSnippet.code}
        />
      )}
      <CodeBlock
        label="Response (200)"
        language="json"
        code={responseSnippet}
      />
    </section>
  );
}

// ─── CodeBlock — Monaco viewer + Copy ─────────────────────────────────────────

interface CodeBlockProps {
  label: string;
  language: MonacoLanguage;
  code: string;
}

function CodeBlock({ label, language, code }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Insecure context fallback.
      const ta = document.createElement("textarea");
      ta.value = code;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      } finally {
        document.body.removeChild(ta);
      }
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <span
          className="pxl-overline"
          style={{ color: "var(--pxl-text-secondary)" }}
        >
          {label}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          data-testid="copy-snippet"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
            background: "transparent",
            border: "none",
            cursor: "pointer",
            color: copied
              ? "var(--pxl-text-success)"
              : "var(--pxl-text-link)",
            fontFamily: "var(--pxl-font-family)",
            fontSize: 12,
            fontWeight: 600,
            padding: "2px 6px",
            borderRadius: "var(--pxl-radius-sm)",
          }}
        >
          <Icon name={copied ? "check" : "copy"} size={13} />
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <MonacoCode value={code} language={language} testId="monaco-snippet" />
    </div>
  );
}
