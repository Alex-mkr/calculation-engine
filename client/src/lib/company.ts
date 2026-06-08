// Tenancy: until real auth lands the UI persists the active company in
// localStorage and broadcasts changes via a CustomEvent. Every API call reads
// from this module (see api-client.ts) — no component is allowed to fetch the
// company id from a URL or React state and pass it straight to fetch().
//
// Reasoning: a typo in any one component would silently break tenancy; centralising
// the read forces a single audit point.

const STORAGE_KEY = "calc-engine.company_id";
const EVENT_NAME = "calc-engine:company-changed";

// getCompanyId returns the current company id, or null if none is set. The
// stored value is trimmed; an all-whitespace string is treated as unset (we
// learned the hard way that whitespace-only IDs slip past server validation
// when callers stop checking for empties).
export function getCompanyId(): string | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (raw === null) return null;
  const trimmed = raw.trim();
  return trimmed === "" ? null : trimmed;
}

// setCompanyId persists the value and fires a CustomEvent so other React trees
// in the same tab (and pages mounted via window.dispatchEvent-listening code)
// can react. A null value clears the store.
export function setCompanyId(value: string | null): void {
  if (typeof window === "undefined") return;
  if (value === null) {
    window.localStorage.removeItem(STORAGE_KEY);
    dispatch(null);
    return;
  }
  const trimmed = value.trim();
  if (trimmed === "") {
    // Treat whitespace as "clear" instead of accepting a sentinel that would
    // later trip the api-client's "no company set" refusal.
    window.localStorage.removeItem(STORAGE_KEY);
    dispatch(null);
    return;
  }
  window.localStorage.setItem(STORAGE_KEY, trimmed);
  dispatch(trimmed);
}

// onCompanyChange wires a listener and returns a teardown. Useful in
// useEffect: `useEffect(() => onCompanyChange(refetch), [refetch])`.
export function onCompanyChange(handler: (companyId: string | null) => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  const listener = (ev: Event) => {
    const detail = (ev as CustomEvent<string | null>).detail ?? null;
    handler(detail);
  };
  window.addEventListener(EVENT_NAME, listener);
  return () => window.removeEventListener(EVENT_NAME, listener);
}

function dispatch(value: string | null): void {
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: value }));
}

// Exported for tests so the snapshot of localStorage stays predictable.
export const COMPANY_STORAGE_KEY = STORAGE_KEY;
export const COMPANY_EVENT_NAME = EVENT_NAME;
