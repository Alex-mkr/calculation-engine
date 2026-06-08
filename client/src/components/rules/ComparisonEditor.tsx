"use client";

// ComparisonEditor — left operand, operator, right operand for one comparison.
// Operator list is filtered by the type of the variable on the left side (§11).

import type { Comparison, ComparisonOp, Operand, RuleVariable } from "@/lib/rules-types";
import { OperandEditor } from "./OperandEditor";

const ALL_OPS: ComparisonOp[] = ["==", "!=", "<", "<=", ">", ">=", "IN", "IS"];

const OPS_FLOAT: ComparisonOp[] = ["==", "!=", "<", "<=", ">", ">="];
const OPS_STRING: ComparisonOp[] = ["==", "!="];
const OPS_ARRAY_STRING: ComparisonOp[] = ["IN", "IS"];

function opsForType(type: RuleVariable["type"] | undefined): {
  ops: ComparisonOp[];
  hint: string | null;
} {
  if (type === "float") return { ops: OPS_FLOAT, hint: null };
  if (type === "string") return { ops: OPS_STRING, hint: null };
  if (type === "array_string") return { ops: OPS_ARRAY_STRING, hint: null };
  if (type === "record_list") return { ops: [], hint: "record_list variables are not directly comparable — use aggregate functions." };
  return { ops: ALL_OPS, hint: "Left operand type unknown — all operators shown." };
}

interface Props {
  comparison: Comparison;
  variables: RuleVariable[];
  onChange: (next: Comparison) => void;
}

function resolveVar(op: Operand, variables: RuleVariable[]): RuleVariable | undefined {
  if (op.var !== undefined && op.var !== "") {
    return variables.find((v) => v.key === op.var);
  }
  return undefined;
}

export function ComparisonEditor({ comparison, variables, onChange }: Props) {
  const leftVar = resolveVar(comparison.left, variables);
  const rightVar = resolveVar(comparison.right, variables);

  const { ops: allowedOps, hint } = opsForType(leftVar?.type);

  // If current op is not in allowed list, keep it — don't silently mutate.
  const opIsAllowed = allowedOps.includes(comparison.op);

  function setLeft(next: Operand) {
    onChange({ ...comparison, left: next });
  }

  function setOp(next: ComparisonOp) {
    onChange({ ...comparison, op: next });
  }

  function setRight(next: Operand) {
    onChange({ ...comparison, right: next });
  }

  // Show a hint when neither side has a meaningful value selected.
  function operandIsEmpty(op: Operand): boolean {
    if (op.var !== undefined) return op.var === "";
    if (op.lits !== undefined) return false; // any lits list counts as set
    // lit: empty string = no meaningful value
    return op.lit === undefined || op.lit === "";
  }
  const noLeftAndRight = operandIsEmpty(comparison.left) && operandIsEmpty(comparison.right);

  return (
    <div data-testid="comparison-editor" className="flex flex-wrap items-start gap-3">
      <div className="flex flex-col gap-1">
        <span className="text-xs font-medium text-zinc-500">Left</span>
        <OperandEditor
          operand={comparison.left}
          variables={variables}
          companionVar={rightVar}
          onChange={setLeft}
          testIdPrefix="left-operand"
        />
      </div>

      <div className="flex flex-col gap-1">
        <span className="text-xs font-medium text-zinc-500">Op</span>
        <div>
          <select
            data-testid="comparison-op-select"
            value={comparison.op}
            onChange={(e) => setOp(e.target.value as ComparisonOp)}
            className={
              "rounded border px-2 py-1 text-sm focus:border-blue-400 focus:outline-none " +
              (!opIsAllowed ? "border-amber-400 bg-amber-50" : "border-zinc-300 bg-white")
            }
            aria-label="Comparison operator"
          >
            {allowedOps.map((op) => (
              <option key={op} value={op}>
                {op}
              </option>
            ))}
            {/* Show current op even if not in allowed list so we don't silently discard it */}
            {!opIsAllowed ? (
              <option key={comparison.op} value={comparison.op}>
                {comparison.op} (invalid for type)
              </option>
            ) : null}
          </select>
          {!opIsAllowed ? (
            <p className="mt-0.5 text-xs text-amber-700" data-testid="comparison-op-type-warning">
              Operator not valid for this variable type.
            </p>
          ) : null}
        </div>
        {hint ? (
          <p className="mt-0.5 text-xs text-zinc-500" data-testid="comparison-op-hint">
            {hint}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-1">
        <span className="text-xs font-medium text-zinc-500">Right</span>
        <OperandEditor
          operand={comparison.right}
          variables={variables}
          companionVar={leftVar}
          onChange={setRight}
          testIdPrefix="right-operand"
        />
      </div>

      {noLeftAndRight ? (
        <p className="w-full text-xs text-zinc-500" data-testid="comparison-no-operands-hint">
          Select operands on both sides.
        </p>
      ) : null}
    </div>
  );
}
