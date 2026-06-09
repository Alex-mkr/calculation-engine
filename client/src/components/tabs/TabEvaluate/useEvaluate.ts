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
    // Build the variables map: convert numeric strings to numbers for float types,
    // keep arrays as-is, pass strings verbatim.
    const variables: Record<string, unknown> = {};
    for (const v of vars) {
      const raw = inputs[v.key];
      if (v.type === "float") {
        // Send as a number (or skip if empty so backend can flag missing required).
        const s = typeof raw === "string" ? raw.trim() : "";
        if (s !== "") {
          variables[v.key] = Number(s);
        }
      } else if (v.type === "enum_float") {
        const s = typeof raw === "string" ? raw.trim() : "";
        if (s !== "") {
          variables[v.key] = Number(s);
        }
      } else {
        if (raw !== "" && raw !== null && raw !== undefined) {
          variables[v.key] = raw;
        }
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
