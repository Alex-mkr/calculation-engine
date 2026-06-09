// Block-based formula tokenizer/serializer.
// Ported verbatim from mockup/tabLogic.jsx lines 244–334 with TypeScript types.
// Pure functions — no React dependency.

import { FUNCTION_NAMES } from "./functions";

// ─── Token types ─────────────────────────────────────────────────────────────

export interface VarToken {
  t: "var";
  key: string;
}

export interface FnToken {
  t: "fn";
  name: string;
  args?: string;
}

export interface TextToken {
  t: "text";
  value: string;
}

export type Token = VarToken | FnToken | TextToken;

// ─── Predicate ───────────────────────────────────────────────────────────────

export const feIsChip = (t: Token): t is VarToken | FnToken =>
  t.t === "var" || t.t === "fn";

// ─── Tokenizer ───────────────────────────────────────────────────────────────

/**
 * Convert a formula string into an array of typed tokens.
 * Variables:  {key}      → { t: 'var', key }
 * Functions:  NAME(...)  → { t: 'fn', name, args }
 * Everything else        → { t: 'text', value }
 */
export function feTokenize(str: string): Token[] {
  str = str || "";
  const fnRe = new RegExp("^(" + FUNCTION_NAMES.join("|") + ")(?![A-Za-z0-9_])");
  const out: Token[] = [];
  let i = 0;

  while (i < str.length) {
    // Variable token: {key}
    if (str[i] === "{") {
      const end = str.indexOf("}", i);
      if (end !== -1) {
        out.push({ t: "var", key: str.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    // Function token: NAME(...)
    const m = str.slice(i).match(fnRe);
    if (m) {
      let p = i + m[1].length;
      while (str[p] === " ") p++;
      if (str[p] === "(") {
        let depth = 0;
        let q = p;
        for (; q < str.length; q++) {
          if (str[q] === "(") depth++;
          else if (str[q] === ")") {
            depth--;
            if (depth === 0) {
              q++;
              break;
            }
          }
        }
        out.push({
          t: "fn",
          name: m[1],
          args: str.slice(p + 1, Math.max(p + 1, q - 1)),
        });
        i = q;
        continue;
      }
      out.push({ t: "text", value: m[1] });
      i += m[1].length;
      continue;
    }

    // Text token: everything up to the next { or function name
    let j = i;
    let buf = "";
    while (j < str.length) {
      if (str[j] === "{") break;
      if (str.slice(j).match(fnRe)) break;
      buf += str[j];
      j++;
    }
    if (j === i) {
      buf = str[i];
      j = i + 1;
    }
    out.push({ t: "text", value: buf });
    i = j;
  }

  return out;
}

// ─── Serializer ──────────────────────────────────────────────────────────────

export function feSerialize(toks: Token[]): string {
  return toks
    .map((t) => {
      if (t.t === "var") return `{${t.key}}`;
      if (t.t === "fn") return `${t.name}(${t.args ?? ""})`;
      return t.value;
    })
    .join("");
}

// ─── Function argument helpers ───────────────────────────────────────────────

export const FN_IS_IFS = (name: string): boolean => /IFS$/.test(name);

/** Split a top-level comma-separated string (ignoring commas inside parens). */
export function feSplitTop(s: string): string[] {
  const res: string[] = [];
  let d = 0;
  let cur = "";
  for (const ch of s || "") {
    if (ch === "(") d++;
    if (ch === ")") d--;
    if (ch === "," && d === 0) {
      res.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  res.push(cur);
  return res.map((x) => x.trim());
}

export interface ParsedFn {
  coll: string;
  field: string;
  valueField: string;
  critField: string;
  critOp: string;
  critVal: string;
}

/** Parse a function's raw args string into structured fields. */
export function feParseFn(name: string, args: string | undefined): ParsedFn {
  const parts = feSplitTop(args ?? "");
  const coll = ((parts[0] ?? "").match(/\{([A-Za-z0-9_]+)\}/) ?? [])[1] ?? "";
  const c: ParsedFn = {
    coll,
    field: "",
    valueField: "",
    critField: "",
    critOp: "==",
    critVal: "",
  };

  if (FN_IS_IFS(name)) {
    c.valueField =
      ((parts[1] ?? "").match(/#\.([A-Za-z0-9_]+)/) ?? [])[1] ?? "";
    const cm = (parts[2] ?? "").match(
      /#\.([A-Za-z0-9_]+)\s*(==|!=|>=|<=|>|<)\s*(.+)/,
    );
    if (cm) {
      c.critField = cm[1];
      c.critOp = cm[2];
      c.critVal = cm[3].trim().replace(/^["']|["']$/g, "");
    }
  } else {
    c.field = ((parts[1] ?? "").match(/#\.([A-Za-z0-9_]+)/) ?? [])[1] ?? "";
  }
  return c;
}

/** Serialize structured function config back to an args string. */
export function feBuildFn(name: string, c: ParsedFn): string {
  const coll = c.coll ? `{${c.coll}}` : "{}";
  if (!FN_IS_IFS(name)) {
    return `${coll}, #.${c.field || "field"}`;
  }
  const cv =
    c.critVal !== "" && !isNaN(Number(c.critVal))
      ? c.critVal
      : `"${c.critVal}"`;
  return `${coll}, #.${c.valueField || "field"}, #.${c.critField || "field"} ${c.critOp} ${cv}`;
}

// ─── Padding helpers ─────────────────────────────────────────────────────────

/**
 * Ensure there is always a text token between / around chips so the user has
 * a place to type. Returns a new array with text sentinels inserted.
 */
export function fePad(toks: Token[]): Token[] {
  if (toks.length === 0) return [{ t: "text", value: "" }];
  const out: Token[] = [];
  if (feIsChip(toks[0])) out.push({ t: "text", value: "" });
  toks.forEach((tk, idx) => {
    out.push(tk);
    const next = toks[idx + 1];
    if (feIsChip(tk) && (!next || feIsChip(next))) {
      out.push({ t: "text", value: "" });
    }
  });
  if (feIsChip(out[out.length - 1])) out.push({ t: "text", value: "" });
  return out;
}

/** Compute the absolute character offset of a given token + caret position. */
export function feAbsOffset(toks: Token[], idx: number, caret: number): number {
  let off = 0;
  for (let k = 0; k < idx; k++) off += feSerialize([toks[k]]).length;
  return off + caret;
}

/** Given an absolute offset into the serialized string, find the token index
 *  and caret offset within that token. */
export function feLocate(
  toks: Token[],
  target: number,
): { idx: number; caret: number } {
  let off = 0;
  for (let k = 0; k < toks.length; k++) {
    const len = feSerialize([toks[k]]).length;
    if (toks[k].t === "text" && target <= off + len) {
      return { idx: k, caret: target - off };
    }
    off += len;
  }
  for (let k = toks.length - 1; k >= 0; k--) {
    if (toks[k].t === "text") {
      return { idx: k, caret: (toks[k] as TextToken).value.length };
    }
  }
  return { idx: 0, caret: 0 };
}
