// sampleInputs — heuristic sample values for the Evaluate tab.
// Ported from mockup/tabEvaluate.jsx sampleInputs().

import type { UIVariable } from "@/components/tabs/TabVariables/varTypeBridge";

export type InputsMap = Record<string, unknown>;

/** Returns an initial empty inputs map — array types start as [], others as "". */
export function initInputs(vars: UIVariable[]): InputsMap {
  const o: InputsMap = {};
  for (const v of vars) {
    o[v.key] =
      v.type === "array_string" || v.type === "record_list" ? [] : "";
  }
  return o;
}

/** Returns a heuristic-filled inputs map for quick smoke-testing. */
export function sampleInputs(vars: UIVariable[]): InputsMap {
  const o: InputsMap = {};
  for (const v of vars) {
    if (v.type === "enum_string" || v.type === "enum_float") {
      o[v.key] = v.options.length > 0 ? String(v.options[0].value) : "";
    } else if (v.type === "array_string") {
      o[v.key] = [];
    } else if (v.type === "record_list") {
      o[v.key] = [];
    } else if (v.type === "float") {
      const k = v.key.toLowerCase();
      if (/(sum|price|value|amount|spend|assured|insured|purchase|list)/.test(k)) {
        o[v.key] = "200000";
      } else if (/age/.test(k)) {
        o[v.key] = "3";
      } else if (/(claim|count|month|qty|quantity|active)/.test(k)) {
        o[v.key] = "0";
      } else {
        o[v.key] = "100";
      }
    } else {
      o[v.key] = "";
    }
  }
  return o;
}
