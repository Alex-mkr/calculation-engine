// Central fetch wrapper. Handles JSON decode, envelope unwrap, and error
// normalisation. All API calls go through apiFetch — never fetch() directly.
//
// NEXT_PUBLIC_API_BASE: when empty (default for dev), relative URLs are used
// and the Next.js rewrite in next.config.ts proxies /v1/* to the backend.

import type { APIError, Result } from "./types";
import { ERROR_CODES } from "./types";

function apiBase(): string {
  const fromEnv = process.env.NEXT_PUBLIC_API_BASE;
  if (typeof fromEnv === "string" && fromEnv.trim() !== "") {
    return fromEnv.replace(/\/+$/, "");
  }
  return "";
}

interface FetchOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
}

export async function apiFetch<T>(
  path: string,
  opts: FetchOptions = {},
): Promise<Result<T>> {
  const url = `${apiBase()}${path}`;
  const headers: Record<string, string> = { Accept: "application/json" };
  let bodyInit: BodyInit | undefined;

  if (opts.body !== undefined) {
    headers["Content-Type"] = "application/json";
    bodyInit = JSON.stringify(opts.body);
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: opts.method ?? "GET",
      headers,
      body: bodyInit,
      cache: "no-store",
    });
  } catch (err) {
    return {
      error: {
        code: ERROR_CODES.NETWORK,
        message: networkMessage(err),
        errors: [],
      },
    };
  }

  if (response.status === 204) {
    return { data: undefined as unknown as T };
  }

  const text = await response.text();
  let parsed: unknown = null;
  if (text.length > 0) {
    try {
      parsed = JSON.parse(text);
    } catch {
      return {
        error: {
          code: ERROR_CODES.INTERNAL,
          message: `server returned non-JSON (HTTP ${response.status})`,
          errors: [],
        },
      };
    }
  }

  if (response.ok) {
    return { data: (parsed ?? null) as T };
  }

  return { error: extractError(parsed, response.status) };
}

function extractError(parsed: unknown, status: number): APIError {
  if (
    parsed &&
    typeof parsed === "object" &&
    "error" in parsed &&
    typeof (parsed as { error: unknown }).error === "object" &&
    (parsed as { error: unknown }).error !== null
  ) {
    const inner = (parsed as { error: Record<string, unknown> }).error;
    return {
      code:
        typeof inner.code === "string" && inner.code
          ? inner.code
          : fallbackCode(status),
      message:
        typeof inner.message === "string"
          ? inner.message
          : defaultMessage(status),
      errors: Array.isArray(inner.errors)
        ? inner.errors.filter(isFieldErrorShape)
        : [],
    };
  }
  return {
    code: fallbackCode(status),
    message: defaultMessage(status),
    errors: [],
  };
}

function isFieldErrorShape(
  v: unknown,
): v is { path: string; code: string; message: string } {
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

function networkMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  return "network request failed";
}
