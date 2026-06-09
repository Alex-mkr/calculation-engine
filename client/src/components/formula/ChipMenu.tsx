"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/ds";
import { FUNCTIONS } from "./functions";
import type { DefinitionVariable } from "@/lib/api/definitions";

interface MenuState {
  idx: number;
  kind: "var" | "fn";
  rect: DOMRect;
}

interface ChipMenuProps {
  menu: MenuState;
  vars: DefinitionVariable[];
  onPick: (value: string) => void;
  onRemove: () => void;
  onClose: () => void;
}

/**
 * Fixed-position popover to switch a variable or function chip to a different
 * value. Portalled to document.body so it escapes overflow:hidden containers.
 */
export function ChipMenu({
  menu,
  vars,
  onPick,
  onRemove,
  onClose,
}: ChipMenuProps) {
  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (!(e.target as Element).closest("[data-chipmenu]")) onClose();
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

  const items =
    menu.kind === "var"
      ? vars.map((v) => ({ value: v.key, label: v.key, sub: v.type }))
      : FUNCTIONS.map((f) => ({ value: f.name, label: f.name, sub: f.sig }));

  const left = Math.min(menu.rect.left, window.innerWidth - 280);
  const top = Math.min(menu.rect.bottom + 4, window.innerHeight - 320);

  return createPortal(
    <div
      data-chipmenu
      style={{
        position: "fixed",
        top,
        left,
        zIndex: 300,
        width: 264,
        maxHeight: 300,
        overflowY: "auto",
        background: "var(--pxl-surface-card)",
        border: "1px solid var(--pxl-border-default)",
        borderRadius: "var(--pxl-radius-md)",
        boxShadow: "var(--pxl-shadow-md)",
        padding: 4,
      }}
    >
      <div
        className="pxl-overline"
        style={{ padding: "6px 8px 4px" }}
      >
        {menu.kind === "var" ? "Switch variable" : "Switch function"}
      </div>
      {items.length === 0 && (
        <div
          className="pxl-label-sm"
          style={{ padding: "6px 8px", color: "var(--pxl-text-placeholder)" }}
        >
          None defined
        </div>
      )}
      {items.map((it) => (
        <button
          key={it.value}
          type="button"
          className="ce-row-hover"
          onClick={() => onPick(it.value)}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
            width: "100%",
            padding: "7px 8px",
            border: "none",
            background: "transparent",
            borderRadius: "var(--pxl-radius-sm)",
            cursor: "pointer",
            textAlign: "left",
          }}
        >
          <span
            className="ce-mono"
            style={{
              fontSize: 12.5,
              color: "var(--pxl-text-default)",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {it.label}
          </span>
          <span
            className="pxl-label-sm"
            style={{ color: "var(--pxl-text-placeholder)", flexShrink: 0 }}
          >
            {it.sub}
          </span>
        </button>
      ))}
      <div
        style={{
          height: 1,
          background: "var(--pxl-border-subtle)",
          margin: "4px 0",
        }}
      />
      <button
        type="button"
        className="ce-row-hover"
        onClick={onRemove}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          width: "100%",
          padding: "7px 8px",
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
          Remove block
        </span>
      </button>
    </div>,
    document.body,
  );
}
