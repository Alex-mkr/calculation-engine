// localStorage-backed stub implementation of RulesClient. Satisfies the same
// interface the future fetch-backed client will implement — swap it in by
// changing the import at the call site.
//
// This stub is the only place that touches localStorage for rules; components
// never access the store directly.

import type {
  CreateRuleRequest,
  EvaluateRequest,
  EvaluateResponse,
  Rule,
  RulesClient,
  UpdateRuleRequest,
  ValidateResponse,
} from "./rules-types";
import type { APIError, Result } from "./domain-types";

export const RULES_STORAGE_KEY = "calc-engine.rules.v1";

const MAX_NAME_LENGTH = 200;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function now(): string {
  return new Date().toISOString();
}

// Tiny RFC4122 v4 UUID polyfill for environments where crypto.randomUUID is
// absent (some jsdom configurations). Not cryptographically strong — only used
// as a fallback when the native API is unavailable.
function generateId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  // Fallback: manually build a v4 UUID.
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    // Last resort: Math.random (test environments only).
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant bits
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}

function err(code: string, message: string): Result<never> {
  const apiError: APIError = { code, message, errors: [] };
  return { error: apiError };
}

function ok<T>(data: T): Result<T> {
  return { data };
}

// ─── RulesStubClient ──────────────────────────────────────────────────────────

export class RulesStubClient implements RulesClient {
  private readonly storageKey: string;

  constructor(storageKey: string = RULES_STORAGE_KEY) {
    this.storageKey = storageKey;
  }

  // ── private store helpers ──────────────────────────────────────────────────

  private read(): Rule[] {
    if (typeof window === "undefined") return [];
    const raw = window.localStorage.getItem(this.storageKey);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw) as { rules?: unknown };
      return Array.isArray(parsed.rules) ? (parsed.rules as Rule[]) : [];
    } catch {
      return [];
    }
  }

  private write(rules: Rule[]): void {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(this.storageKey, JSON.stringify({ rules }));
  }

  // ── RulesClient implementation ─────────────────────────────────────────────

  // list returns ALL rules across all companies, newest first.
  // Intentionally does NOT filter by company — this is the cross-company admin
  // view. It also does NOT route through apiFetch (which requires a company
  // to be set in the banner).
  async list(): Promise<Result<{ rules: Rule[] }>> {
    if (typeof window === "undefined") {
      return ok({ rules: [] });
    }
    const rules = this.read().sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    return ok({ rules });
  }

  async get(id: string): Promise<Result<Rule>> {
    if (typeof window === "undefined") {
      return err("NOT_FOUND", "rule not found");
    }
    const rule = this.read().find((r) => r.id === id);
    if (!rule) return err("NOT_FOUND", "rule not found");
    return ok(rule);
  }

  async create(req: CreateRuleRequest): Promise<Result<Rule>> {
    if (typeof window === "undefined") {
      return err("NOT_FOUND", "localStorage unavailable");
    }

    // The SPA is single-tenant; the modal sends companyId="" and the real
    // backend reads it from the request header. The stub falls back to a
    // fixed "default" so localStorage-backed tests still get a usable value.
    const companyId = req.companyId.trim() || "default";

    const name = req.name.trim();
    if (!name) return err("rule_name_required", "name is required");
    if (name.length > MAX_NAME_LENGTH)
      return err("rule_name_too_long", `name must be at most ${MAX_NAME_LENGTH} characters`);

    const rules = this.read();
    const duplicate = rules.some((r) => r.companyId === companyId && r.name === name);
    if (duplicate) return err("rule_duplicate_name", "a rule with this name already exists for this company");

    const key = req.key?.trim() || name.toLowerCase().replace(/[^a-z0-9_]/g, "_");
    const timestamp = now();
    const rule: Rule = {
      id: generateId(),
      key,
      companyId,
      name,
      status: "draft",
      version: 0,
      variables: [],
      ruleTree: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    this.write([...rules, rule]);
    return ok(rule);
  }

  async update(id: string, req: UpdateRuleRequest): Promise<Result<Rule>> {
    if (typeof window === "undefined") {
      return err("NOT_FOUND", "localStorage unavailable");
    }

    const rules = this.read();
    const index = rules.findIndex((r) => r.id === id);
    if (index === -1) return err("NOT_FOUND", "rule not found");

    // Validate fields present in the request before mutating.
    if (req.name !== undefined) {
      const name = req.name.trim();
      if (!name) return err("rule_name_required", "name is required");
      if (name.length > MAX_NAME_LENGTH)
        return err("rule_name_too_long", `name must be at most ${MAX_NAME_LENGTH} characters`);
    }

    const existing = rules[index];
    const updated: Rule = {
      ...existing,
      ...(req.name !== undefined ? { name: req.name.trim() } : {}),
      ...(req.variables !== undefined ? { variables: req.variables } : {}),
      ...(req.ruleTree !== undefined ? { ruleTree: req.ruleTree } : {}),
      updatedAt: now(),
    };

    const next = [...rules];
    next[index] = updated;
    this.write(next);
    return ok(updated);
  }

  // validate is a no-op stub — always returns valid. The real client calls
  // POST /v1/definitions/{id}/validate; tests override this method.
  async validate(_id: string, _body: UpdateRuleRequest): Promise<Result<ValidateResponse>> {
    return ok({ valid: true, errors: [] });
  }

  // publish marks the rule as published in the stub (no real versioning).
  async publish(id: string): Promise<Result<Rule>> {
    if (typeof window === "undefined") {
      return err("NOT_FOUND", "localStorage unavailable");
    }
    const rules = this.read();
    const index = rules.findIndex((r) => r.id === id);
    if (index === -1) return err("NOT_FOUND", "rule not found");

    const existing = rules[index];
    const updated: Rule = {
      ...existing,
      status: "published",
      version: (existing.version ?? 0) + 1,
      updatedAt: now(),
    };
    const next = [...rules];
    next[index] = updated;
    this.write(next);
    return ok(updated);
  }

  // evaluate is a stub — returns a placeholder value. The real client calls
  // POST /v1/integration/rules/{key}/evaluate.
  async evaluate(_key: string, _body: EvaluateRequest): Promise<Result<EvaluateResponse>> {
    return ok({ value: "0", ruleVersion: 0 });
  }
}

// Singleton for production use. Components import this directly.
// Tests instantiate RulesStubClient with a unique storage key for isolation.
export const rulesStub: RulesClient = new RulesStubClient();
