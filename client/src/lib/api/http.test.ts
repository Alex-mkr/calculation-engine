// Tests for the fetch wrapper in lib/api/http.ts.
// Stubs global.fetch directly — no real network calls.

import { describe, it, expect, vi, beforeEach } from "vitest";
import { apiFetch } from "./http";

// ─── Helpers ─────────────────────────────────────────────────────────────────

function makeResponse(status: number, body: unknown): Response {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  return new Response(text, {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// ─── Happy paths ──────────────────────────────────────────────────────────────

describe("apiFetch — 2xx responses", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  it("returns { data } for a 200 JSON response", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      makeResponse(200, { definitions: [] }),
    );
    const result = await apiFetch<{ definitions: unknown[] }>("/v1/definitions");
    expect(result.error).toBeUndefined();
    expect(result.data).toEqual({ definitions: [] });
  });

  it("returns { data: undefined } for 204 No Content", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 204 }));
    const result = await apiFetch<void>("/v1/definitions/id", {
      method: "DELETE",
    });
    expect(result.error).toBeUndefined();
    // data is undefined for 204
    expect(result.data).toBeUndefined();
  });

  it("includes Content-Type header when body is provided", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(makeResponse(200, { id: "1" }));
    await apiFetch("/v1/definitions", {
      method: "POST",
      body: { name: "test" },
    });
    const [, init] = vi.mocked(fetch).mock.calls[0];
    const headers = init?.headers as Record<string, string>;
    expect(headers["Content-Type"]).toBe("application/json");
  });

  it("does not include Content-Type header for bodyless GET", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(makeResponse(200, {}));
    await apiFetch("/v1/definitions");
    const [, init] = vi.mocked(fetch).mock.calls[0];
    const headers = init?.headers as Record<string, string>;
    expect(headers["Content-Type"]).toBeUndefined();
  });
});

// ─── Error handling ───────────────────────────────────────────────────────────

describe("apiFetch — 4xx/5xx responses", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  it("returns { error } with VALIDATION_FAILED code for 422", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      makeResponse(422, {
        error: {
          code: "VALIDATION_FAILED",
          message: "field errors",
          errors: [{ path: "name", code: "INVALID_NAME", message: "bad" }],
        },
      }),
    );
    const result = await apiFetch("/v1/definitions");
    expect(result.data).toBeUndefined();
    expect(result.error?.code).toBe("VALIDATION_FAILED");
    expect(result.error?.errors).toHaveLength(1);
    expect(result.error?.errors[0].path).toBe("name");
  });

  it("returns { error } with NOT_FOUND code for 404", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      makeResponse(404, {
        error: { code: "NOT_FOUND", message: "not found", errors: [] },
      }),
    );
    const result = await apiFetch("/v1/definitions/missing");
    expect(result.error?.code).toBe("NOT_FOUND");
  });

  it("synthesises INTERNAL_ERROR code for 500 with non-JSON body", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response("<html>error</html>", { status: 500 }),
    );
    const result = await apiFetch("/v1/definitions");
    expect(result.error?.code).toBe("INTERNAL_ERROR");
  });

  it("synthesises CONFLICT code for 409 with well-formed envelope", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      makeResponse(409, {
        error: { code: "CONFLICT", message: "duplicate key", errors: [] },
      }),
    );
    const result = await apiFetch("/v1/definitions");
    expect(result.error?.code).toBe("CONFLICT");
  });

  it("uses fallback code when envelope is missing code field", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      makeResponse(422, { error: { message: "no code" } }),
    );
    const result = await apiFetch("/v1/definitions");
    expect(result.error?.code).toBe("VALIDATION_FAILED");
  });
});

// ─── Network errors ───────────────────────────────────────────────────────────

describe("apiFetch — network failures", () => {
  it("returns { error: { code: NETWORK } } when fetch throws", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValueOnce(new Error("net::ERR_CONNECTION_REFUSED")),
    );
    const result = await apiFetch("/v1/definitions");
    expect(result.error?.code).toBe("NETWORK");
    expect(result.error?.message).toBe("net::ERR_CONNECTION_REFUSED");
  });

  it("handles non-Error thrown values gracefully", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValueOnce("string error"));
    const result = await apiFetch("/v1/definitions");
    expect(result.error?.code).toBe("NETWORK");
    expect(result.error?.message).toBe("network request failed");
  });
});

// ─── Edge cases ───────────────────────────────────────────────────────────────

describe("apiFetch — edge cases", () => {
  it("handles an empty 200 body without crashing", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(new Response("", { status: 200 })),
    );
    const result = await apiFetch("/v1/definitions");
    expect(result.error).toBeUndefined();
    expect(result.data).toBeNull();
  });

  it("strips trailing slash from NEXT_PUBLIC_API_BASE before building URL", async () => {
    const original = process.env.NEXT_PUBLIC_API_BASE;
    process.env.NEXT_PUBLIC_API_BASE = "http://backend:8080/";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(makeResponse(200, {})));
    await apiFetch("/v1/definitions");
    const [url] = vi.mocked(fetch).mock.calls[0];
    expect(url).toBe("http://backend:8080/v1/definitions");
    process.env.NEXT_PUBLIC_API_BASE = original;
  });
});
