// Tenancy: single fixed company for the SPA. Until real auth lands, every
// request goes out under the same company id — set via the
// NEXT_PUBLIC_COMPANY_ID env var (defaults to "default"). No localStorage,
// no switching UI, no SSR/CSR snapshot mismatch.
//
// Real auth would replace this module: derive the company id from the
// authenticated principal (cookie, token claim, etc.) and return it here.

const DEFAULT_COMPANY_ID = "default";

function envCompanyId(): string {
  const v = process.env.NEXT_PUBLIC_COMPANY_ID;
  if (typeof v === "string") {
    const trimmed = v.trim();
    if (trimmed !== "") return trimmed;
  }
  return DEFAULT_COMPANY_ID;
}

// getCompanyId always returns a non-empty company id. SSR-safe (no window
// access) so it produces identical output server-side and client-side —
// eliminates the hydration mismatch the previous localStorage-backed
// implementation suffered from.
export function getCompanyId(): string {
  return envCompanyId();
}

// Legacy no-op: kept so tests / callers still compile during the cleanup.
// All "switch company" functionality was removed; the SPA is single-tenant.
export function setCompanyId(_value: string | null): void {
  // intentional no-op
}

// Legacy no-op subscription: returns a teardown that does nothing.
export function onCompanyChange(_handler: (companyId: string | null) => void): () => void {
  return () => {};
}

// Exported for tests; the underlying storage is gone but the constant is kept
// so older test files that referenced it still compile.
export const COMPANY_STORAGE_KEY = "calc-engine.company_id";
export const COMPANY_EVENT_NAME = "calc-engine:company-changed";
