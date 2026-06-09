"use client";

import { useRef, useState, useLayoutEffect } from "react";
import { Icon } from "@/ds";
import { Token } from "@/components/common";
import { Chip } from "./Chip";
import { ChipMenu } from "./ChipMenu";
import { FnConfigMenu } from "./FnConfigMenu";
import { FUNCTIONS } from "./functions";
import {
  feTokenize,
  feSerialize,
  fePad,
  feParseFn,
  feBuildFn,
  feAbsOffset,
  feLocate,
  FN_IS_IFS,
} from "./tokens";
import type { Token as FormulaToken } from "./tokens";
import type { DefinitionVariable } from "@/lib/api/definitions";

interface MenuState {
  idx: number;
  kind: "var" | "fn";
  rect: DOMRect;
}

interface FormulaEditorProps {
  formula: string;
  vars: DefinitionVariable[];
  onChange: (formula: string) => void;
  /** Optional: show a red outline + message if the formula has a server error. */
  error?: string;
}

/** Block-based formula editor. Variables and aggregate functions render as
 *  interactive chips; everything else (numbers, operators, parens) is a plain
 *  monospace input between them. */
export function FormulaEditor({
  formula,
  vars,
  onChange,
  error,
}: FormulaEditorProps) {
  const tokens = fePad(feTokenize(formula));
  const inputRefs = useRef<Record<number, HTMLInputElement | null>>({});
  const focusRef = useRef<{ idx: number; caret: number }>({ idx: 0, caret: 0 });
  const pendingFocus = useRef<{ idx: number; caret: number } | null>(null);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [showFns, setShowFns] = useState(false);

  useLayoutEffect(() => {
    if (pendingFocus.current != null) {
      const { idx, caret } = pendingFocus.current;
      const el = inputRefs.current[idx];
      if (el) {
        el.focus();
        const p = caret == null ? el.value.length : caret;
        try {
          el.setSelectionRange(p, p);
        } catch {
          // ignore — some browsers throw on hidden inputs
        }
      }
      pendingFocus.current = null;
    }
  });

  const onTextChange = (idx: number, value: string) => {
    const toks = tokens.map((t) => ({ ...t })) as FormulaToken[];
    (toks[idx] as { t: "text"; value: string }).value = value;
    onChange(feSerialize(toks));
  };

  const onTextKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    const el = e.currentTarget;
    if (
      e.key === "Backspace" &&
      el.selectionStart === 0 &&
      el.selectionEnd === 0 &&
      idx > 0
    ) {
      e.preventDefault();
      const toks = tokens.map((t) => ({ ...t })) as FormulaToken[];
      const off = feAbsOffset(tokens, idx - 1, 0);
      toks.splice(idx - 1, 1);
      const str = feSerialize(toks);
      pendingFocus.current = feLocate(fePad(feTokenize(str)), off);
      onChange(str);
    }
  };

  const removeAt = (idx: number) => {
    const toks = tokens.map((t) => ({ ...t })) as FormulaToken[];
    const off = feAbsOffset(tokens, idx, 0);
    toks.splice(idx, 1);
    const str = feSerialize(toks);
    pendingFocus.current = feLocate(fePad(feTokenize(str)), off);
    setMenu(null);
    onChange(str);
  };

  const pickChip = (idx: number, kind: "var" | "fn", value: string) => {
    const toks = tokens.map((t) => ({ ...t })) as FormulaToken[];
    toks[idx] =
      kind === "var"
        ? { t: "var", key: value }
        : { t: "fn", name: value, args: "" };
    setMenu(null);
    onChange(feSerialize(toks));
  };

  const updateFnArgs = (idx: number, newArgs: string) => {
    const toks = tokens.map((t) => ({ ...t })) as FormulaToken[];
    const tok = toks[idx];
    if (tok.t === "fn") {
      toks[idx] = { t: "fn", name: tok.name, args: newArgs };
    }
    onChange(feSerialize(toks));
  };

  const insert = (str: string) => {
    const cur = formula || "";
    const f = focusRef.current;
    let off: number;
    if (
      f?.idx != null &&
      tokens[f.idx] &&
      tokens[f.idx].t === "text"
    ) {
      const maxCaret = (tokens[f.idx] as { value: string }).value.length;
      off = feAbsOffset(
        tokens,
        f.idx,
        f.caret != null ? Math.min(f.caret, maxCaret) : maxCaret,
      );
    } else {
      off = cur.length;
    }
    const next = cur.slice(0, off) + str + cur.slice(off);
    pendingFocus.current = feLocate(fePad(feTokenize(next)), off + str.length);
    onChange(next);
  };

  const insertFn = (name: string) => {
    const rl = vars.find((v) => v.type === "record_list");
    const f0 = rl?.fields?.[0]?.key ?? "";
    const c = {
      coll: rl?.key ?? "",
      field: f0,
      valueField: f0,
      critField: f0,
      critOp: "==",
      critVal: "",
    };
    insert(`${name}(${feBuildFn(name, c)})`);
  };

  const lastTextIdx = () => {
    for (let k = tokens.length - 1; k >= 0; k--) {
      if (tokens[k].t === "text") return k;
    }
    return 0;
  };

  const empty =
    tokens.length === 1 &&
    tokens[0].t === "text" &&
    (tokens[0] as { value: string }).value === "";

  const typeMeta = (type: string) => {
    const map: Record<string, string> = {
      float: "float",
      string: "string",
      array_string: "array",
      enum_string: "enum·str",
      enum_float: "enum·float",
      record_list: "record_list",
    };
    return map[type] ?? type;
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {/* The chip + text editor box */}
      <div
        className="ce-formula-box"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) {
            const i = lastTextIdx();
            const el = inputRefs.current[i];
            if (el) {
              e.preventDefault();
              el.focus();
              el.setSelectionRange(el.value.length, el.value.length);
            }
          }
        }}
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 4,
          minHeight: 44,
          padding: "8px 10px",
          borderStyle: "solid",
          borderColor: error
            ? "var(--pxl-border-danger, var(--color-red-red400))"
            : "var(--pxl-border-default)",
          borderTopWidth: 1,
          borderLeftWidth: 1,
          borderRightWidth: 1,
          borderBottomWidth: 1.5,
          borderRadius: "var(--pxl-radius-sm)",
          background: "var(--pxl-surface-card)",
          cursor: "text",
        }}
      >
        {tokens.map((tk, idx) => {
          if (tk.t === "var") {
            const known = vars.some((v) => v.key === tk.key);
            return (
              <Chip
                key={idx}
                kind="var"
                label={tk.key || "?"}
                known={known}
                onOpen={(rect) => setMenu({ idx, kind: "var", rect })}
                onRemove={() => removeAt(idx)}
              />
            );
          }
          if (tk.t === "fn") {
            const cfg = feParseFn(tk.name, tk.args);
            const sub = FN_IS_IFS(tk.name)
              ? `${cfg.coll || "?"} · ${cfg.valueField || "?"}`
              : `${cfg.coll || "?"} · ${cfg.field || "?"}`;
            return (
              <Chip
                key={idx}
                kind="fn"
                label={tk.name}
                sub={sub}
                known
                onOpen={(rect) => setMenu({ idx, kind: "fn", rect })}
                onRemove={() => removeAt(idx)}
              />
            );
          }
          // text token
          return (
            <input
              key={idx}
              ref={(el) => {
                inputRefs.current[idx] = el;
              }}
              value={tk.value}
              placeholder={
                empty ? "Type numbers & operators · insert variables below" : ""
              }
              onChange={(e) => onTextChange(idx, e.target.value)}
              onKeyDown={(e) => onTextKeyDown(idx, e)}
              onFocus={(e) => {
                focusRef.current = { idx, caret: e.target.selectionStart ?? 0 };
              }}
              onClick={(e) => {
                focusRef.current = {
                  idx,
                  caret: (e.target as HTMLInputElement).selectionStart ?? 0,
                };
              }}
              onKeyUp={(e) => {
                focusRef.current = {
                  idx,
                  caret: (e.target as HTMLInputElement).selectionStart ?? 0,
                };
              }}
              className="ce-mono"
              spellCheck={false}
              size={Math.max(tk.value.length, 1)}
              style={{
                border: "none",
                outline: "none",
                background: "transparent",
                fontSize: 13.5,
                lineHeight: "24px",
                color: "var(--pxl-text-default)",
                padding: 0,
                minWidth: empty ? "70%" : "6px",
                fontFamily: "inherit",
              }}
            />
          );
        })}
      </div>

      {/* Error caption */}
      {error && (
        <span
          className="pxl-label-sm"
          style={{ color: "var(--pxl-text-danger)" }}
        >
          {error}
        </span>
      )}

      {/* Chip menus (portalled) */}
      {menu && menu.kind === "var" && (
        <ChipMenu
          menu={menu}
          vars={vars}
          onPick={(value) => pickChip(menu.idx, menu.kind, value)}
          onRemove={() => removeAt(menu.idx)}
          onClose={() => setMenu(null)}
        />
      )}
      {menu &&
        menu.kind === "fn" &&
        tokens[menu.idx] &&
        tokens[menu.idx].t === "fn" && (
          <FnConfigMenu
            menu={menu}
            token={tokens[menu.idx] as import("./tokens").FnToken}
            vars={vars}
            onChangeArgs={(args) => updateFnArgs(menu.idx, args)}
            onRemove={() => removeAt(menu.idx)}
            onClose={() => setMenu(null)}
          />
        )}

      {/* Insert toolbar */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 6,
          alignItems: "center",
        }}
      >
        <span
          className="pxl-label-sm"
          style={{ color: "var(--pxl-text-placeholder)", marginRight: 2 }}
        >
          Insert:
        </span>
        {vars.map((v) => {
          const numeric = v.type === "float" || v.type === "enum_float";
          return (
            <Token
              key={v.id ?? v.key}
              tone={numeric ? "brand" : "neutral"}
              onClick={() => insert(`{${v.key}}`)}
              title={`${typeMeta(v.type)} · click to insert as a block`}
            >
              {v.key}
            </Token>
          );
        })}
        <span
          style={{
            width: 1,
            height: 18,
            background: "var(--pxl-border-default)",
            margin: "0 2px",
          }}
        />
        {(["+", "−", "×", "÷", "^", "(", ")"] as const).map((s) => {
          const map: Record<string, string> = {
            "−": " - ",
            "×": " * ",
            "÷": " / ",
            "+": " + ",
          };
          return (
            <Token key={s} onClick={() => insert(map[s] ?? s)}>
              {s}
            </Token>
          );
        })}
        <button
          type="button"
          onClick={() => setShowFns((v) => !v)}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
            background: "transparent",
            border: "none",
            cursor: "pointer",
            color: "var(--pxl-text-link)",
            fontFamily: "var(--pxl-font-family)",
            fontSize: 12,
            fontWeight: 600,
          }}
        >
          <Icon name="pieChart" size={13} /> Functions{" "}
          <Icon name={showFns ? "chevronUp" : "chevronDown"} size={13} />
        </button>
      </div>

      {/* Functions palette */}
      {showFns && (
        <div
          className="ce-fadein"
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 6,
            padding: 10,
            background: "var(--pxl-surface-subtle)",
            borderRadius: "var(--pxl-radius-md)",
            border: "1px solid var(--pxl-border-subtle)",
          }}
        >
          {FUNCTIONS.map((f) => (
            <div
              key={f.name}
              className="ce-row-hover"
              onClick={() => insertFn(f.name)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "4px 6px",
                borderRadius: "var(--pxl-radius-sm)",
                cursor: "pointer",
              }}
            >
              <Token tone="green">{f.name}</Token>
              <span
                className="ce-mono"
                style={{ fontSize: 12, color: "var(--pxl-text-secondary)" }}
              >
                {f.sig}
              </span>
              <span
                className="pxl-label-sm"
                style={{
                  color: "var(--pxl-text-placeholder)",
                  marginLeft: "auto",
                }}
              >
                {f.desc}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
