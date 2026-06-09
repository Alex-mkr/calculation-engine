"use client";

// useRuleDetail — owns local rule state + debounced PUT to /v1/definitions/{id}.
//
// Debounce: multiple rapid field blurs within 400ms collapse into one PUT.
// Transitions:  idle → saving → saved (1.5s) → idle
//               idle → saving → error (stays until next save succeeds)

import { useState, useRef, useCallback } from "react";
import { api } from "@/lib/api";
import type { RuleDetailData, RuleDetailPatch, FieldErrors, SaveStatus } from "./types";

const DEBOUNCE_MS = 400;
const SAVED_FLASH_MS = 1500;

export interface UseRuleDetailReturn {
  rule: RuleDetailData;
  status: SaveStatus;
  fieldErrors: FieldErrors;
  /** Merge a patch into local state and queue a debounced PUT. */
  save: (patch: RuleDetailPatch) => void;
  /** Immediately retry the last failed save. */
  retry: () => void;
}

export function useRuleDetail(initial: RuleDetailData): UseRuleDetailReturn {
  const [rule, setRule] = useState<RuleDetailData>(initial);
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  // Accumulate patches between debounce ticks so we never lose a field edit.
  const pendingPatch = useRef<RuleDetailPatch>({});
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(
    async (patch: RuleDetailPatch) => {
      setStatus("saving");
      setFieldErrors({});
      pendingPatch.current = {};

      const result = await api.definitions.update(initial.id, patch);

      if (result.error) {
        setStatus("error");
        if (result.error.errors?.length) {
          const errs: FieldErrors = {};
          for (const fe of result.error.errors) {
            const key = fe.path as keyof RuleDetailPatch;
            errs[key] = fe.message;
          }
          setFieldErrors(errs);
        }
        return;
      }

      setRule((prev) => ({ ...prev, ...result.data }));
      setStatus("saved");

      if (flashTimer.current) clearTimeout(flashTimer.current);
      flashTimer.current = setTimeout(() => {
        setStatus("idle");
      }, SAVED_FLASH_MS);
    },
    [initial.id],
  );

  const save = useCallback(
    (patch: RuleDetailPatch) => {
      // Optimistically apply the patch to local state immediately.
      setRule((prev) => ({ ...prev, ...patch }));

      // Merge into the pending patch for the next flush.
      pendingPatch.current = { ...pendingPatch.current, ...patch };

      if (debounceTimer.current) clearTimeout(debounceTimer.current);
      debounceTimer.current = setTimeout(() => {
        void flush(pendingPatch.current);
      }, DEBOUNCE_MS);
    },
    [flush],
  );

  const retry = useCallback(() => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    void flush(pendingPatch.current);
  }, [flush]);

  return { rule, status, fieldErrors, save, retry };
}
