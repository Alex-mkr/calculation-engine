// Local types for the RuleDetail shell and its sub-components.
// These sit on top of the API's Definition shape so we can extend them for UI
// state (e.g. optimistic edits) without polluting the API layer.

import type { Definition } from "@/lib/api";

/** The subset of a Definition that the RuleDetail shell and tabs consume. */
export type RuleDetailData = Pick<
  Definition,
  | "id"
  | "key"
  | "name"
  | "description"
  | "companyId"
  | "createdAt"
  | "variables"
  | "status"
  | "ruleTree"
>;

/** Patch shape accepted by useRuleDetail.save(). */
export type RuleDetailPatch = Partial<
  Pick<RuleDetailData, "name" | "description" | "companyId">
>;

/** Per-field validation errors keyed by field name. */
export type FieldErrors = Partial<Record<keyof RuleDetailPatch, string>>;

/** Save status for the status pill. */
export type SaveStatus = "idle" | "saving" | "saved" | "error";
