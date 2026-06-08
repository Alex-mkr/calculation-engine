// Tests for the central api-client. We stub global.fetch to capture both the
// outbound request shape (URL, method, headers, body) and to script the
// response. The discriminated `Result` contract is the part we care most about.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { COMPANY_STORAGE_KEY, setCompanyId } from "./company";
import { ERROR_CODES } from "./domain-types";
import { apiFetch, variables } from "./api-client";

interface FetchCall {
  url: string;
  init: RequestInit;
}

function mockFetchOnce(response: {
  status: number;
  body?: string;
  bodyJSON?: unknown;
  throwError?: Error;
}): { calls: FetchCall[] } {
  const calls: FetchCall[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init: init ?? {} });
    if (response.throwError) throw response.throwError;
    const text =
      response.bodyJSON !== undefined ? JSON.stringify(response.bodyJSON) : (response.body ?? "");
    // The Response constructor in jsdom forbids a body on null-body statuses
    // (204, 205, 304). Pass `null` explicitly so the call mirrors what the
    // real browser does.
    const nullBody = response.status === 204 || response.status === 205 || response.status === 304;
    return new Response(nullBody ? null : text, {
      status: response.status,
      headers: { "Content-Type": "application/json" },
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  return { calls };
}

describe("apiFetch — tenancy guard", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });
  afterEach(() => {
    window.localStorage.clear();
    vi.unstubAllGlobals();
  });

  it("refuses to issue a request when no company is set", async () => {
    const { calls } = mockFetchOnce({ status: 200, bodyJSON: { variables: [] } });
    const r = await variables.list();
    expect(r.error?.code).toBe(ERROR_CODES.NO_COMPANY);
    expect(calls).toHaveLength(0);
  });

  it("refuses to issue a request when the company is whitespace-only", async () => {
    window.localStorage.setItem(COMPANY_STORAGE_KEY, "   ");
    const { calls } = mockFetchOnce({ status: 200, bodyJSON: { variables: [] } });
    const r = await variables.list();
    expect(r.error?.code).toBe(ERROR_CODES.NO_COMPANY);
    expect(calls).toHaveLength(0);
  });

  it("adds X-Company-Id on every request", async () => {
    setCompanyId("acme-co");
    const { calls } = mockFetchOnce({ status: 200, bodyJSON: { variables: [] } });
    await variables.list();
    expect(calls[0].init.headers).toMatchObject({
      "X-Company-Id": "acme-co",
      Accept: "application/json",
    });
  });

  it("honours an override company id for tests/multi-tenant flows", async () => {
    setCompanyId("acme-co");
    const { calls } = mockFetchOnce({ status: 200, bodyJSON: null });
    await apiFetch("/v1/variables", { companyIdOverride: "other-co" });
    expect(calls[0].init.headers).toMatchObject({ "X-Company-Id": "other-co" });
  });
});

describe("apiFetch — happy path", () => {
  beforeEach(() => setCompanyId("acme-co"));
  afterEach(() => {
    window.localStorage.clear();
    vi.unstubAllGlobals();
  });

  it("parses a successful list", async () => {
    const body = {
      variables: [
        {
          id: "u1",
          key: "var_a",
          name: "Var A",
          type: "string",
          required: true,
          default: null,
          isEnum: false,
          options: [],
          createdAt: "2026-01-01T00:00:00.000000Z",
        },
      ],
    };
    mockFetchOnce({ status: 200, bodyJSON: body });
    const r = await variables.list();
    expect(r.error).toBeUndefined();
    expect(r.data?.variables).toHaveLength(1);
    expect(r.data?.variables[0].key).toBe("var_a");
  });

  it("returns undefined data on 204 No Content (delete)", async () => {
    const { calls } = mockFetchOnce({ status: 204 });
    const r = await variables.delete("00000000-0000-0000-0000-000000000001");
    expect(r.error).toBeUndefined();
    expect(r.data).toBeUndefined();
    expect(calls[0].init.method).toBe("DELETE");
  });

  it("JSON-encodes the request body on POST/PUT", async () => {
    const { calls } = mockFetchOnce({
      status: 201,
      bodyJSON: {
        id: "u1",
        key: "var_a",
        name: "Var A",
        type: "string",
        required: true,
        default: null,
        isEnum: false,
        options: [],
        createdAt: "",
      },
    });
    await variables.create({
      key: "var_a",
      name: "Var A",
      type: "string",
      required: true,
      isEnum: false,
      options: [],
    });
    expect(calls[0].init.body).toBe(
      JSON.stringify({
        key: "var_a",
        name: "Var A",
        type: "string",
        required: true,
        isEnum: false,
        options: [],
      }),
    );
    expect(calls[0].init.headers).toMatchObject({
      "Content-Type": "application/json",
    });
  });

  it("encodes ids in the URL safely", async () => {
    const { calls } = mockFetchOnce({ status: 204 });
    await variables.delete("weird/id with spaces");
    expect(calls[0].url).toMatch(/\/v1\/variables\/weird%2Fid%20with%20spaces$/);
  });
});

describe("apiFetch — error envelopes", () => {
  beforeEach(() => setCompanyId("acme-co"));
  afterEach(() => {
    window.localStorage.clear();
    vi.unstubAllGlobals();
  });

  it("returns the envelope on 422 VALIDATION_FAILED", async () => {
    mockFetchOnce({
      status: 422,
      bodyJSON: {
        error: {
          code: "VALIDATION_FAILED",
          message: "request failed validation",
          errors: [{ path: "key", code: "INVALID_KEY", message: "bad" }],
        },
      },
    });
    const r = await variables.create({
      key: "1abc",
      name: "Var",
      type: "string",
      required: true,
      isEnum: false,
      options: [],
    });
    expect(r.data).toBeUndefined();
    expect(r.error?.code).toBe("VALIDATION_FAILED");
    expect(r.error?.errors[0].path).toBe("key");
  });

  it("returns NOT_FOUND on 404 even when the body is missing", async () => {
    mockFetchOnce({ status: 404, body: "" });
    const r = await variables.get("missing-id");
    expect(r.error?.code).toBe(ERROR_CODES.NOT_FOUND);
  });

  it("returns CONFLICT on 409 DUPLICATE_KEY", async () => {
    mockFetchOnce({
      status: 409,
      bodyJSON: {
        error: { code: "DUPLICATE_KEY", message: "variable with this key already exists" },
      },
    });
    const r = await variables.create({
      key: "var_a",
      name: "Var A",
      type: "string",
      required: true,
      isEnum: false,
      options: [],
    });
    expect(r.error?.code).toBe("DUPLICATE_KEY");
    expect(r.error?.errors).toEqual([]);
  });

  it("returns INTERNAL on 5xx with non-JSON body", async () => {
    mockFetchOnce({ status: 500, body: "<html>nginx</html>" });
    const r = await variables.list();
    expect(r.error?.code).toBe(ERROR_CODES.INTERNAL);
  });

  it("returns NETWORK when fetch itself throws", async () => {
    mockFetchOnce({ status: 0, throwError: new TypeError("Failed to fetch") });
    const r = await variables.list();
    expect(r.error?.code).toBe(ERROR_CODES.NETWORK);
    expect(r.error?.message).toBe("Failed to fetch");
  });

  it("never throws on any handled error path", async () => {
    // Composite: hit a 500 + thrown error + 422 sequentially; none should bubble.
    setCompanyId("acme-co");
    mockFetchOnce({ status: 500 });
    await expect(variables.list()).resolves.toBeTruthy();
    vi.unstubAllGlobals();
    mockFetchOnce({ status: 422, bodyJSON: { error: { code: "VALIDATION_FAILED", message: "x" } } });
    await expect(variables.list()).resolves.toBeTruthy();
    vi.unstubAllGlobals();
    mockFetchOnce({ status: 0, throwError: new Error("boom") });
    await expect(variables.list()).resolves.toBeTruthy();
  });
});

describe("apiFetch — list shape edge cases", () => {
  beforeEach(() => setCompanyId("acme-co"));
  afterEach(() => {
    window.localStorage.clear();
    vi.unstubAllGlobals();
  });

  it("handles { variables: [] } correctly", async () => {
    mockFetchOnce({ status: 200, bodyJSON: { variables: [] } });
    const r = await variables.list();
    expect(r.data?.variables).toEqual([]);
  });

  it("rejects a non-JSON 200 body as INTERNAL", async () => {
    mockFetchOnce({ status: 200, body: "this is not json" });
    const r = await variables.list();
    expect(r.error?.code).toBe(ERROR_CODES.INTERNAL);
  });
});
