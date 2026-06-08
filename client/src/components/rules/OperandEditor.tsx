"use client";

// OperandEditor — renders one Operand (var | lit | lits).
// companionVar: the RuleVariable bound to the *other* side of the comparison,
// used to infer type constraints and render enum dropdowns.

import type { Operand, RuleVariable } from "@/lib/rules-types";

type OperandKind = "var" | "lit" | "lits";

interface Props {
  operand: Operand;
  variables: RuleVariable[];
  // The variable declared on the other side of the comparison (may be undefined).
  companionVar?: RuleVariable;
  onChange: (next: Operand) => void;
  testIdPrefix?: string;
}

function kindOf(op: Operand): OperandKind {
  if (op.var !== undefined) return "var";
  if (op.lits !== undefined) return "lits";
  return "lit";
}

function parseIntValue(raw: string): unknown {
  if (raw === "") return "";
  const n = Number(raw);
  return Number.isFinite(n) && Number.isInteger(n) ? n : raw;
}

export function OperandEditor({ operand, variables, companionVar, onChange, testIdPrefix = "operand" }: Props) {
  const currentKind = kindOf(operand);

  function switchKind(next: OperandKind) {
    if (next === "var") onChange({ var: "" });
    else if (next === "lits") onChange({ lits: [] });
    else onChange({ lit: "" });
  }

  // Determine if enum applies: companion var is enum and has options.
  const isEnum = companionVar?.isEnum && (companionVar.options?.length ?? 0) > 0;
  const isInteger = companionVar?.type === "integer";

  function handleLitChange(raw: string) {
    if (isEnum) {
      // enum: store the raw string value as-is (user picks from dropdown)
      onChange({ lit: raw });
    } else if (isInteger) {
      onChange({ lit: parseIntValue(raw) });
    } else {
      onChange({ lit: raw });
    }
  }

  function handleLitsItemChange(idx: number, raw: string) {
    const prev = operand.lits ?? [];
    const next = [...prev];
    if (isEnum) {
      next[idx] = raw;
    } else if (isInteger) {
      next[idx] = parseIntValue(raw);
    } else {
      next[idx] = raw;
    }
    onChange({ lits: next });
  }

  function addLitsItem() {
    const prev = operand.lits ?? [];
    onChange({ lits: [...prev, ""] });
  }

  function removeLitsItem(idx: number) {
    const prev = operand.lits ?? [];
    onChange({ lits: prev.filter((_, i) => i !== idx) });
  }

  const noVars = variables.length === 0;

  return (
    <div data-testid={testIdPrefix} className="flex flex-col gap-1">
      {/* Kind switcher */}
      <div className="flex gap-1">
        {(["var", "lit", "lits"] as OperandKind[]).map((k) => (
          <button
            key={k}
            type="button"
            data-testid={`${testIdPrefix}-kind-${k}`}
            onClick={() => switchKind(k)}
            className={
              "rounded px-2 py-0.5 text-xs font-medium " +
              (currentKind === k
                ? "bg-blue-100 text-blue-700"
                : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200")
            }
          >
            {k}
          </button>
        ))}
      </div>

      {/* var picker */}
      {currentKind === "var" ? (
        noVars ? (
          <p className="text-xs text-amber-700" data-testid={`${testIdPrefix}-no-vars-hint`}>
            Define variables in the Variables tab first.
          </p>
        ) : (
          <select
            data-testid={`${testIdPrefix}-var-select`}
            value={operand.var ?? ""}
            onChange={(e) => onChange({ var: e.target.value })}
            className="rounded border border-zinc-300 bg-white px-2 py-1 text-sm focus:border-blue-400 focus:outline-none"
            aria-label="Variable reference"
          >
            <option value="">— pick variable —</option>
            {variables.map((v) => (
              <option key={v.key} value={v.key}>
                {v.key} — {v.name} ({v.type})
              </option>
            ))}
          </select>
        )
      ) : null}

      {/* lit input */}
      {currentKind === "lit" ? (
        isEnum ? (
          <select
            data-testid={`${testIdPrefix}-lit-enum-select`}
            value={String(operand.lit ?? "")}
            onChange={(e) => onChange({ lit: e.target.value })}
            className="rounded border border-zinc-300 bg-white px-2 py-1 text-sm focus:border-blue-400 focus:outline-none"
            aria-label="Enum literal value"
          >
            <option value="">— pick value —</option>
            {companionVar!.options.map((opt) => (
              <option key={String(opt.value)} value={String(opt.value)}>
                {opt.key}
              </option>
            ))}
          </select>
        ) : (
          <div>
            <input
              data-testid={`${testIdPrefix}-lit-input`}
              type="text"
              value={String(operand.lit ?? "")}
              onChange={(e) => handleLitChange(e.target.value)}
              placeholder={isInteger ? "integer" : "string"}
              className="rounded border border-zinc-300 bg-white px-2 py-1 text-sm focus:border-blue-400 focus:outline-none"
              aria-label="Literal value"
            />
            {isInteger && typeof operand.lit === "string" && operand.lit !== "" && !Number.isInteger(Number(operand.lit)) ? (
              <p className="mt-0.5 text-xs text-red-600" data-testid={`${testIdPrefix}-lit-int-error`}>
                Must be a whole number.
              </p>
            ) : null}
          </div>
        )
      ) : null}

      {/* lits list editor */}
      {currentKind === "lits" ? (
        <div data-testid={`${testIdPrefix}-lits-editor`} className="flex flex-col gap-1">
          {(operand.lits ?? []).map((item, idx) => (
            <div key={idx} className="flex items-center gap-1">
              {isEnum ? (
                <select
                  data-testid={`${testIdPrefix}-lits-item-${idx}-enum`}
                  value={String(item ?? "")}
                  onChange={(e) => handleLitsItemChange(idx, e.target.value)}
                  className="rounded border border-zinc-300 bg-white px-2 py-1 text-sm focus:border-blue-400 focus:outline-none"
                  aria-label={`List item ${idx}`}
                >
                  <option value="">— pick value —</option>
                  {companionVar!.options.map((opt) => (
                    <option key={String(opt.value)} value={String(opt.value)}>
                      {opt.key}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  data-testid={`${testIdPrefix}-lits-item-${idx}`}
                  type="text"
                  value={String(item ?? "")}
                  onChange={(e) => handleLitsItemChange(idx, e.target.value)}
                  placeholder={isInteger ? "integer" : "string"}
                  className="rounded border border-zinc-300 bg-white px-2 py-1 text-sm focus:border-blue-400 focus:outline-none"
                  aria-label={`List item ${idx}`}
                />
              )}
              <button
                type="button"
                data-testid={`${testIdPrefix}-lits-remove-${idx}`}
                onClick={() => removeLitsItem(idx)}
                className="rounded border border-red-300 px-2 py-0.5 text-xs text-red-700 hover:bg-red-50"
              >
                ×
              </button>
            </div>
          ))}
          <button
            type="button"
            data-testid={`${testIdPrefix}-lits-add`}
            onClick={addLitsItem}
            className="self-start rounded border border-zinc-300 px-2 py-0.5 text-xs hover:bg-zinc-50"
          >
            + Add item
          </button>
        </div>
      ) : null}
    </div>
  );
}
