"use client";

// FormulaEditor — plain textarea for a leaf formula expression.
// Parses {var_name} references from the expr and warns when any aren't declared
// in the rule's variable registry.

import type { RuleVariable } from "@/lib/rules-types";

// VAR_REF_RE matches {var_name} per spec §8.1: [A-Za-z_][A-Za-z0-9_]* inside braces.
const VAR_REF_RE = /\{([A-Za-z_][A-Za-z0-9_]*)\}/g;

interface Props {
  expr: string;
  variables: RuleVariable[];
  onChange: (expr: string) => void;
}

function extractVarRefs(expr: string): string[] {
  const refs: string[] = [];
  let m: RegExpExecArray | null;
  const re = new RegExp(VAR_REF_RE.source, "g");
  while ((m = re.exec(expr)) !== null) {
    refs.push(m[1]);
  }
  return refs;
}

export function FormulaEditor({ expr, variables, onChange }: Props) {
  const declaredKeys = new Set(variables.map((v) => v.key));
  const referencedVars = extractVarRefs(expr);
  const undeclared = [...new Set(referencedVars.filter((ref) => !declaredKeys.has(ref)))];

  return (
    <div data-testid="formula-editor">
      <textarea
        data-testid="formula-expr-input"
        value={expr}
        onChange={(e) => onChange(e.target.value)}
        rows={3}
        placeholder="e.g. {base_salary} * {tax_rate} + 1000"
        className="w-full rounded border border-zinc-300 bg-white px-3 py-2 font-mono text-sm focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-400"
        aria-label="Formula expression"
      />
      {undeclared.length > 0 ? (
        <p
          data-testid="formula-undeclared-vars"
          role="alert"
          className="mt-1 text-xs text-amber-700"
        >
          Undeclared variable(s): {undeclared.map((v) => `{${v}}`).join(", ")}
          {" — define them in the Variables tab."}
        </p>
      ) : null}
    </div>
  );
}

// Exported so tests can assert on the regex logic directly.
export { extractVarRefs };
