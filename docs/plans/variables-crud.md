# Plan: Variables CRUD (backend slice)

**Status:** done
**Owner:** engineering-manager (this doc) → backend-engineer (implementation) → qa-engineer (matrix sign-off) → engineering-manager (merge gate)
**Scope:** backend only. Frontend + Playwright land in a follow-up.

---

## Why this first

Per FR-16: "Users must define variables before they can be referenced in any formula or condition. A reference to an undefined variable is rejected at save time." Every other feature (formulas, conditions, definitions, evaluation, the External Integration API's rule-detail payload) depends on the variable registry existing. Variables CRUD is the first vertical slice.

## FRs touched

- **FR-16** Variables defined before reference (this slice creates the registry).
- **FR-17** Variable types: `string` | `integer` | `array_string`.
- **FR-18** Enumeration support: option list of `{key, value}` pairs.
- **FR-19** Operator constraints per type — *defined* at save time; this slice surfaces the type so a later validator slice can enforce.
- **FR-20** Tenancy via `company_id`.
- **FR-14** CRUD over the variable resource is part of the broader CRUD requirement.

## Out of scope (explicitly)

- Definition CRUD, rule trees, the expression engine, evaluation, the External Integration API surface, master-data case types, the Next.js UI, validation of variable references inside rule trees. Each will get its own plan.

## Data model

Already in `server/migrations/0001_init.up.sql`:

- `variable` (id, company_id, key, name, value_type, required, default_value, is_enum, created_at) — UNIQUE on (company_id, key).
- `variable_option` (variable_id, option_key, option_value, sort_order) — PK on (variable_id, option_key).

No migration needed.

## Architecture

Layers (within `server/`):

```
api/config/variables.go        chi route handlers
  └─ tenancy.CompanyIDFrom(ctx)
  └─ service.Variables{}
       ├─ validator/variables.go       request-DTO validation
       └─ db/gen/Queries (sqlc)
```

### Handlers (Configuration API, README §14.1)

| Method | Path | Description |
|---|---|---|
| `POST`   | `/v1/variables` | Create. 201 + body. |
| `GET`    | `/v1/variables` | List the caller's company variables. |
| `GET`    | `/v1/variables/{id}` | Detail incl. options. |
| `PUT`    | `/v1/variables/{id}` | Update name/required/default/options. `key` and `value_type` are immutable. |
| `DELETE` | `/v1/variables/{id}` | Delete. 409 if any referenced by a `definition_variable` row. |

### Tenancy

- Middleware extracts `company_id` from request header `X-Company-Id` for now (auth is a later slice). It is **never** read from a request body.
- DAL helpers refuse to build a query without `company_id` in WHERE.
- Cross-company access returns `404` (not 403 — no existence leak per CLAUDE.md §3 / spec §17).

### Error envelope (CLAUDE.md §6 / backend-engineer agent)

```json
{ "error": { "code": "VALIDATION_FAILED", "message": "...", "errors": [
  { "path": "options[1].value", "code": "INVALID_TYPE", "message": "..." }
]}}
```

### Request/response shapes

`POST /v1/variables` request:
```json
{
  "key": "tier",
  "name": "Customer Tier",
  "type": "string",
  "required": true,
  "default": null,
  "isEnum": true,
  "options": [
    { "key": "Premium tier", "value": "premium" },
    { "key": "Standard tier", "value": "standard" }
  ]
}
```

Validation rules:

| Rule | Code | Notes |
|---|---|---|
| `key` matches `^[a-z][a-z0-9_]{0,62}$` | `INVALID_KEY` | Snake-case, lowercase, ≤63 chars. |
| `name` non-empty, ≤200 chars | `INVALID_NAME` | |
| `type` ∈ {string, integer, array_string} | `INVALID_TYPE` | |
| `isEnum=true` ⇒ ≥1 option | `EMPTY_ENUM` | |
| `isEnum=false` ⇒ `options` empty | `OPTIONS_NOT_ALLOWED` | |
| option `key` non-empty, ≤200 chars; unique within the variable | `INVALID_OPTION_KEY`, `DUPLICATE_OPTION_KEY` | |
| option `value` type matches variable `type` (string → string, integer → int, array_string → array of strings) | `OPTION_VALUE_TYPE` | enum on array_string allowed: each option value is itself a list of strings |
| option `value` unique within the variable | `DUPLICATE_OPTION_VALUE` | |
| `default`, if present, type-matches | `DEFAULT_TYPE` | |
| `(company_id, key)` unique | `DUPLICATE_KEY` | DB constraint surfaces as 409 |

## Test plan (QA gate)

Three layers required. **No DB mocks.**

### Unit (table-driven) — `server/internal/...`
- **Request-DTO validator:** one positive case per `type`; one failing case per rule in the table above; edges: unicode in name, exactly-63-char key, leading-digit key (rejected), trailing-underscore key, very long name (rejected at 201 chars), option list of 1, 500-item option list (accepted), option key collision with another option's value (allowed unless ambiguous resolution downstream — log as warning).
- **Service-layer DTO ⇄ domain mapping:** round-trip preserves field semantics; nil vs empty arrays distinguished.

### Integration (dockertest) — `server/test/integration/`
- Build tag `integration`; runs only via `make test-backend-int`.
- Per-binary container; per-test `TRUNCATE ... RESTART IDENTITY CASCADE`.
- Coverage:
  - **Positive flows:**
    - Create string variable → GET returns it.
    - Create integer variable with default → list contains it.
    - Create array_string variable → GET returns it; options absent.
    - Create enum string → options returned in `sort_order`.
    - Update name only → keeps key/type.
    - Update options (add/remove) → new set returned.
    - Delete unreferenced → 204; GET → 404.
  - **Negative flows (one per error code):**
    - Duplicate (company, key) → 409 `DUPLICATE_KEY`.
    - Update changing `key` or `type` → 422 `IMMUTABLE_FIELD`.
    - Delete referenced by `definition_variable` → 409 `IN_USE`.
    - Invalid type → 422 `INVALID_TYPE`.
    - Enum with empty options → 422 `EMPTY_ENUM`.
    - Non-enum with options → 422 `OPTIONS_NOT_ALLOWED`.
    - Cross-company GET by ID → 404 (not 403).
    - Cross-company UPDATE by ID → 404.
    - Cross-company DELETE by ID → 404.
    - Missing `X-Company-Id` header → 401.
    - Empty `X-Company-Id` value → 401.
    - `company_id` in body ignored (must use header only).
  - **Edge flows:**
    - Unicode in name + option keys.
    - Option value containing leading/trailing whitespace preserved verbatim.
    - 500-option enum list creates, reads back identically.
    - Concurrent create with same (company, key): one wins, one gets 409.
    - List with no variables returns `[]` (not null).
    - Default = explicit JSON `null` distinct from default omitted.
    - DELETE then re-CREATE with the same key works (no soft-delete).

### Matrix update

Update `docs/TEST_MATRIX.md` rows: FR-14 (CRUD), FR-16, FR-17, FR-18, FR-19 (declared types only — operator constraints will turn green when the validator slice lands), FR-20 (tenancy).

## Sequence

1. **backend-engineer:** add deps (`go mod tidy`), wire request-ID middleware, write tenancy package + middleware, write sqlc queries, run `make sqlc`, write domain types, write validator package for variables, write handlers, register routes in `main.go`, write unit tests, write integration tests with dockertest, run `make test-backend && make test-backend-int` until green.
2. **engineering-manager (this agent on return):** review against the merge-gate checklist; if green, commit.
3. **qa-engineer (next PR):** add a contract-test fixture pinning the JSON envelope shape (deferred to the slice that introduces the second resource).

## Risk / rollback

- The DB schema is unchanged. Rollback = revert the implementation commit; data already written to `variable`/`variable_option` remains valid.
- No production traffic yet (beta); no compatibility shim needed.

## Definition of done

- All unit + integration tests green via `make test-backend` and `make test-backend-int`.
- `golangci-lint` and `go vet` clean.
- Tenancy: every query carries `company_id`, asserted by tests (one integration test specifically attempts a cross-company access path and gets 404).
- README §14.1 spec text unchanged (no API drift); endpoint paths exact.
- `docs/TEST_MATRIX.md` updated for the listed FRs.
- This plan moved to `Status: done`.
