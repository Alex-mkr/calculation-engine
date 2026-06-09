"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { Icon, Select } from "@/ds";
import { Input } from "@/ds";
import { Token } from "@/components/common";
import { Field } from "@/components/common";
import { feParseFn, feBuildFn, FN_IS_IFS } from "./tokens";
import type { FnToken } from "./tokens";
import type { DefinitionVariable } from "@/lib/api/definitions";

const SCALAR_OPS = [
  { value: "==", label: "==" },
  { value: "!=", label: "!=" },
  { value: ">", label: ">" },
  { value: ">=", label: ">=" },
  { value: "<", label: "<" },
  { value: "<=", label: "<=" },
];

interface MenuState {
  idx: number;
  kind: "var" | "fn";
  rect: DOMRect;
}

interface FnConfigMenuProps {
  menu: MenuState;
  token: FnToken;
  vars: DefinitionVariable[];
  onChangeArgs: (newArgs: string) => void;
  onRemove: () => void;
  onClose: () => void;
}

/**
 * Fixed-position popover to configure an aggregate function's arguments
 * (collection variable, value field, optional criteria).
 */
export function FnConfigMenu({
  menu,
  token,
  vars,
  onChangeArgs,
  onRemove,
  onClose,
}: FnConfigMenuProps) {
  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (
        !(e.target as Element).closest("[data-chipmenu]") &&
        !(e.target as Element).closest('[role="listbox"]')
      )
        onClose();
    };
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", h, true);
    document.addEventListener("keydown", k);
    return () => {
      document.removeEventListener("mousedown", h, true);
      document.removeEventListener("keydown", k);
    };
  }, [onClose]);

  const name = token.name;
  const isIfs = FN_IS_IFS(name);
  const c = feParseFn(name, token.args);
  const recordVars = vars.filter((v) => v.type === "record_list");
  const collVar = recordVars.find((v) => v.key === c.coll);
  const fields = collVar?.fields ?? [];
  const fieldOpts = fields.map((f) => ({ value: f.key, label: `${f.key} · ${f.type}` }));

  const set = (patch: Partial<typeof c>) =>
    onChangeArgs(feBuildFn(name, { ...c, ...patch }));

  const left = Math.min(menu.rect.left, window.innerWidth - 320);
  const top = Math.min(menu.rect.bottom + 4, window.innerHeight - 360);

  return createPortal(
    <div
      data-chipmenu
      style={{
        position: "fixed",
        top,
        left,
        zIndex: 300,
        width: 300,
        background: "var(--pxl-surface-card)",
        border: "1px solid var(--pxl-border-default)",
        borderRadius: "var(--pxl-radius-md)",
        boxShadow: "var(--pxl-shadow-md)",
        padding: 12,
        display: "flex",
        flexDirection: "column",
        gap: 12,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <Token tone="green">{name}</Token>
        <span
          className="pxl-label-sm"
          style={{ color: "var(--pxl-text-secondary)" }}
        >
          {isIfs ? "conditional aggregate" : "aggregate"}
        </span>
      </div>

      {recordVars.length === 0 && (
        <span
          className="pxl-label-sm"
          style={{ color: "var(--pxl-text-danger)" }}
        >
          No record-list variables yet. Add one on the Variables tab to
          aggregate over.
        </span>
      )}

      <Field label="Collection">
        <Select
          placeholder="record list…"
          options={recordVars.map((v) => ({ value: v.key, label: v.key }))}
          value={c.coll}
          onChange={(val) =>
            set({ coll: val, field: "", valueField: "", critField: "" })
          }
        />
      </Field>

      {!isIfs ? (
        <Field label="Field to aggregate">
          <Select
            placeholder="field…"
            options={fieldOpts}
            value={c.field}
            onChange={(val) => set({ field: val })}
          />
        </Field>
      ) : (
        <>
          <Field label="Value field (summed/averaged)">
            <Select
              placeholder="field…"
              options={fieldOpts}
              value={c.valueField}
              onChange={(val) => set({ valueField: val })}
            />
          </Field>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span className="pxl-label-semibold">Criteria</span>
            <div style={{ display: "flex", gap: 6 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <Select
                  placeholder="field"
                  options={fieldOpts}
                  value={c.critField}
                  onChange={(val) => set({ critField: val })}
                />
              </div>
              <div style={{ width: 78, flexShrink: 0 }}>
                <Select
                  options={SCALAR_OPS}
                  value={c.critOp}
                  onChange={(val) => set({ critOp: val })}
                />
              </div>
            </div>
            <Input
              placeholder='value (e.g. approved or 100)'
              value={c.critVal}
              onChange={(e) => set({ critVal: e.target.value })}
            />
          </div>
        </>
      )}

      <div
        style={{ height: 1, background: "var(--pxl-border-subtle)" }}
      />
      <button
        type="button"
        className="ce-row-hover"
        onClick={onRemove}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "6px 6px",
          border: "none",
          background: "transparent",
          borderRadius: "var(--pxl-radius-sm)",
          cursor: "pointer",
          color: "var(--pxl-text-danger)",
        }}
      >
        <Icon name="trash" size={15} />
        <span
          className="pxl-label-sm-semibold"
          style={{ color: "var(--pxl-text-danger)" }}
        >
          Remove function
        </span>
      </button>
    </div>,
    document.body,
  );
}
