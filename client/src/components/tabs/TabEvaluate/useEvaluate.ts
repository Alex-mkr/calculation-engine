"use client";

// useEvaluate — owns the inputs map + last evaluation result for the Evaluate tab.
// Posts to POST /v1/definitions/{id}/evaluate-preview.

import { useState, useCallback, useEffect } from "react";
import { api } from "@/lib/api";
import type { Trace } from "@/lib/api";
import type { UIVariable } from "@/components/tabs/TabVariables/varTypeBridge";
import { initInputs, sampleInputs } from "./sampleInputs";
import type { InputsMap } from "./sampleInputs";

export interface EvaluateSuccess {
  ok: true;
  value: string;
  trace: Trace | undefined;
}

export interface EvaluateFailure {
  ok: false;
  error: string;
  trace: Trace | undefined;
}

export type EvaluateResult = EvaluateSuccess | EvaluateFailure;

export interface UseEvaluateReturn {
  inputs: InputsMap;
  result: EvaluateResult | null;
  running: boolean;
  setInput: (key: string, value: unknown) => void;
  run: () => Promise<void>;
  fillSample: () => void;
  clear: () => void;
}

export function useEvaluate(
  definitionId: string,
  vars: UIVariable[],
): UseEvaluateReturn {
  const [inputs, setInputs] = useState<InputsMap>(() => initInputs(vars));
  const [result, setResult] = useState<EvaluateResult | null>(null);
  const [running, setRunning] = useState(false);

  // Reset inputs and result when the rule changes.
  // Justification: synchronous reset on definitionId change is intentional —
  // the component lifecycle requires clearing stale state before new vars load.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setInputs(initInputs(vars));
    setResult(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [definitionId]);

  const setInput = useCallback((key: string, value: unknown) => {
    setInputs((prev) => ({ ...prev, [key]: value }));
  }, []);

  const run = useCallback(async () => {
    setRunning(true);
    // Build the variables map. The shape the backend expects per type:
    //   float / enum_float → JSON number
    //   string / enum_string → string
    //   array_string → string[]
    //   record_list → Array<Record<string, string|number>>
    //                 (numeric fields are converted to JS numbers; string fields
    //                 stay as strings; empty cells are omitted from the record)
    const variables: Record<string, unknown> = {};
    for (const v of vars) {
      const raw = inputs[v.key];
      if (v.type === "float" || v.type === "enum_float") {
        const s = typeof raw === "string" ? raw.trim() : "";
        if (s !== "") {
          variables[v.key] = Number(s);
        }
        continue;
      }
      if (v.type === "record_list") {
        if (!Array.isArray(raw)) continue;
        const rows = (raw as Array<Record<string, unknown>>).map((row) => {
          const out: Record<string, unknown> = {};
          for (const f of v.fields) {
            const cell = row[f.key];
            const s = typeof cell === "string" ? cell.trim() : cell;
            if (s === "" || s === null || s === undefined) continue;
            if (f.type === "float") {
              const n = Number(s as string);
              out[f.key] = Number.isFinite(n) ? n : s;
            } else {
              out[f.key] = s;
            }
          }
          return out;
        });
        variables[v.key] = rows;
        continue;
      }
      if (raw !== "" && raw !== null && raw !== undefined) {
        variables[v.key] = raw;
      }
    }

    const resp = await api.definitions.evaluatePreview(definitionId, {
      variables,
      trace: true,
    });

    if (resp.error) {
      setResult({
        ok: false,
        error: `${resp.error.code}: ${resp.error.message}`,
        trace: undefined,
      });
    } else {
      setResult({
        ok: true,
        value: resp.data.value,
        trace: resp.data.trace,
      });
    }
    setRunning(false);
  }, [definitionId, inputs, vars]);

  const fillSample = useCallback(() => {
    setInputs(sampleInputs(vars));
    setResult(null);
  }, [vars]);

  const clear = useCallback(() => {
    setInputs(initInputs(vars));
    setResult(null);
  }, [vars]);

  return { inputs, result, running, setInput, run, fillSample, clear };
}
