"use client";

import { Badge } from "@/ds";
import { typeMeta } from "@/domain/variableTypes";
import type { BadgeVariant } from "@/ds";

interface TypeBadgeProps {
  type: string;
}

const VARIANT_MAP: Record<string, BadgeVariant> = {
  string: "neutral",
  float: "info",
  array_string: "neutral",
  enum_string: "highlight",
  enum_float: "highlight",
  record_list: "warning",
};

export function TypeBadge({ type }: TypeBadgeProps) {
  const meta = typeMeta(type);
  const variant: BadgeVariant = VARIANT_MAP[type] ?? "neutral";
  return <Badge variant={variant}>{meta.short}</Badge>;
}
