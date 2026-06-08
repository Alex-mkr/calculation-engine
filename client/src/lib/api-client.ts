// Typed wrappers around the Configuration API (server §14.1). All requests go
// through `apiFetch<T>` so:
//
//   - the `X-Company-Id` header is added centrally — never trust callers,
//   - 4xx/5xx do not throw — they become `{ error }` discriminated returns,
//   - network failures are normalised into a single NETWORK error,
//   - a missing/empty company id refuses to issue the request rather than
//     letting the server return a generic 400 we'd then have to map.
//
// The base URL comes from NEXT_PUBLIC_API_BASE and defaults to
// http://localhost:8080 for dev. Tests stub global.fetch directly.

import { getCompanyId } from "./company";
import type {
  APIError,
  CreateRequest,
  ListResponse,
  Result,
  UpdateRequest,
  Variable,
} from "./domain-types";
import { ERROR_CODES } from "./domain-types";

// Reading env at module load is fine — Next.js inlines NEXT_PUBLIC_* at build
// time. Allowing override at runtime via window.__API_BASE__ would let an
// attacker rebind to their own host; we don't.
//
// An empty base ⇒ relative URLs (same-origin). The dev stack uses the
// rewrite in next.config.ts to proxy /v1/* to the Go backend; production
// deployments may either keep the proxy or set NEXT_PUBLIC_API_BASE to a
// reachable absolute URL. Defaulting to empty keeps the local-dev story
// CORS-free.
function apiBase(): string {
  const fromEnv = process.env.NEXT_PUBLIC_API_BASE;
  if (typeof fromEnv === "string" && fromEnv.trim() !== "") {
    return fromEnv.replace(/\/+$/, "");
  }
  return "";
}

interface FetchOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  // companyId override — only used by tests / future "switch tenant for a call" flows.
  // In production the value is read from getCompanyId().
  companyIdOverride?: string;
}

// apiFetch is the one-and-only network entry point. Each public helper below
// is a thin typed wrapper around it.
export async function apiFetch<T>(path: string, opts: FetchOptions = {}): Promise<Result<T>> {
  const companyId = opts.companyIdOverride ?? getCompanyId();
  if (!companyId) {
    // Hard refusal: never let a request go out without tenancy. Matches the
    // plan's "Pick a company first" UX requirement.
    return {
      error: {
        code: ERROR_CODES.NO_COMPANY,
        message: "no company selected — pick one in the banner before making API calls",
        errors: [],
      },
    };
  }

  const url = `${apiBase()}${path}`;
  const headers: Record<string, string> = {
    Accept: "application/json",
    "X-Company-Id": companyId,
  };
  let body: BodyInit | undefined;
  if (opts.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(opts.body);
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: opts.method ?? "GET",
      headers,
      body,
      // Authoring API is intentionally not browser-cached; the React render
      // already debounces enough.
      cache: "no-store",
    });
  } catch (err) {
    // fetch rejects only on network failures (DNS, offline, CORS pre-flight).
    return {
      error: {
        code: ERROR_CODES.NETWORK,
        message: networkErrorMessage(err),
        errors: [],
      },
    };
  }

  // 204 No Content: typical for DELETE; T is `void`/`null` at call-sites.
  if (response.status === 204) {
    return { data: undefined as unknown as T };
  }

  // Try to parse JSON regardless of status; the envelope is JSON on every
  // non-2xx path. Empty bodies are tolerated for 2xx (the API doesn't emit
  // them today but we don't want to crash if one slips through).
  const text = await response.text();
  let parsed: unknown = null;
  if (text.length > 0) {
    try {
      parsed = JSON.parse(text);
    } catch {
      // The server is supposed to always return JSON. If it doesn't, the
      // safest treatment is "INTERNAL" so the UI shows a recoverable error.
      return {
        error: {
          code: ERROR_CODES.INTERNAL,
          message: `server returned non-JSON body (HTTP ${response.status})`,
          errors: [],
        },
      };
    }
  }

  if (response.ok) {
    return { data: (parsed ?? null) as T };
  }

  // Non-2xx: try to peel the canonical envelope. If the body doesn't match it
  // (e.g. nginx returning HTML), synthesise something sensible.
  const apiError = extractEnvelope(parsed, response.status);
  return { error: apiError };
}

function extractEnvelope(parsed: unknown, status: number): APIError {
  if (
    parsed &&
    typeof parsed === "object" &&
    "error" in parsed &&
    (parsed as { error: unknown }).error &&
    typeof (parsed as { error: unknown }).error === "object"
  ) {
    const inner = (parsed as { error: Record<string, unknown> }).error;
    const code = typeof inner.code === "string" && inner.code !== "" ? inner.code : fallbackCode(status);
    const message = typeof inner.message === "string" ? inner.message : defaultMessage(status);
    const errors = Array.isArray(inner.errors)
      ? inner.errors.filter(isFieldErrorShape)
      : [];
    return { code, message, errors };
  }
  return {
    code: fallbackCode(status),
    message: defaultMessage(status),
    errors: [],
  };
}

function isFieldErrorShape(v: unknown): v is { path: string; code: string; message: string } {
  return (
    typeof v === "object" &&
    v !== null &&
    typeof (v as { path?: unknown }).path === "string" &&
    typeof (v as { code?: unknown }).code === "string" &&
    typeof (v as { message?: unknown }).message === "string"
  );
}

function fallbackCode(status: number): string {
  if (status >= 500) return ERROR_CODES.INTERNAL;
  if (status === 404) return ERROR_CODES.NOT_FOUND;
  if (status === 409) return ERROR_CODES.CONFLICT;
  if (status === 422) return ERROR_CODES.VALIDATION_FAILED;
  if (status === 401 || status === 403) return ERROR_CODES.UNAUTHENTICATED;
  return ERROR_CODES.INTERNAL;
}

function defaultMessage(status: number): string {
  return `request failed with HTTP ${status}`;
}

function networkErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  return "network request failed";
}

// ─── variables namespace ──────────────────────────────────────────────────

export const variables = {
  list(): Promise<Result<ListResponse>> {
    return apiFetch<ListResponse>("/v1/variables");
  },
  get(id: string): Promise<Result<Variable>> {
    return apiFetch<Variable>(`/v1/variables/${encodeURIComponent(id)}`);
  },
  create(req: CreateRequest): Promise<Result<Variable>> {
    return apiFetch<Variable>("/v1/variables", { method: "POST", body: req });
  },
  update(id: string, req: UpdateRequest): Promise<Result<Variable>> {
    return apiFetch<Variable>(`/v1/variables/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: req,
    });
  },
  delete(id: string): Promise<Result<void>> {
    return apiFetch<void>(`/v1/variables/${encodeURIComponent(id)}`, { method: "DELETE" });
  },
};

// Re-export the discriminated helpers so route files only need to import this module.
export { isOk } from "./domain-types";
export type { APIError, Result };
