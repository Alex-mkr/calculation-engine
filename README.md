# Calculation Engine

A configuration-driven service that lets non-developers define **arithmetic formulas** and **nested conditional rules** through a UI, and lets other systems compute results by sending a payload of variables over an API.

The backend is a single Go process exposing **two API surfaces**:

- **Configuration API** (`/v1/...`) — internal, used by the Next.js authoring client. CRUD for variables, definitions, and case-types; validate and publish.
- **External Integration API** (`/v1/integration/...`) — public, used by other systems. List published rules, get rule detail, evaluate.

---

## Running the project

Two equivalent entry points: the `run.sh` script and the `Makefile`. Both delegate to `docker-compose`. Docker (with the daemon running) is required; Go is required for the test suite.

### `run.sh` commands

| Command | What it does |
|---|---|
| `./run.sh dev` | Start the dev stack (client + server + postgres) with hot reload. `Ctrl+C` to stop. |
| `./run.sh prod` | Build and start the prod-like stack, detached. Requires a `.env` file. |
| `./run.sh down` | Stop the dev stack. |
| `./run.sh test` | Run the full suite: backend unit (`go vet` + `go test -race`), backend integration (real Postgres via dockertest), frontend unit (if present), Playwright E2E (if a `client/playwright.config.*` exists). |
| `./run.sh help` | Show usage. |

The `test` command boots the dev stack and waits for `http://localhost:8080/readyz` and `http://localhost:3000/` to return 200 before running Playwright, then tears the stack down.

### Makefile commands

| Command | What it does |
|---|---|
| `make dev` | Start the dev stack (hot reload). |
| `make dev-detached` | Start the dev stack detached. |
| `make down` | Stop the dev stack. |
| `make nuke` | Stop the dev stack **and remove volumes** (drops the local dev DB). |
| `make prod` / `make prod-down` | Build/start (detached) / stop the prod-like stack. Uses `.env`. |
| `make migrate-up` / `make migrate-down` | Apply / roll back one migration on the dev DB. |
| `make migrate-new name=add_foo` | Create a new `.up.sql`/`.down.sql` migration pair. |
| `make sqlc` | Regenerate Go from `server/internal/db/queries/*.sql`. |
| `make psql` | Open `psql` against the dev DB. |
| `make test` | Full merge gate: backend unit + integration + frontend unit + E2E. |
| `make test-backend` / `make test-backend-int` / `make test-frontend` / `make test-e2e` | Targeted test slices. |
| `make lint` | `go vet` + `golangci-lint` + `eslint` + `tsc --noEmit`. |
| `make fmt` | `gofmt` + `prettier`. |
| `make env` | Copy `.env.example` to `.env` if missing. |
| `make tidy` | `go mod tidy`. |

### Dev ports

- Client: `http://localhost:3000`
- Backend: `http://localhost:8080` (`/healthz`, `/readyz`)
- Postgres: `localhost:5432` — user `calc`, password `calc`, db `calculation_engine_dev`

### Configuration (env vars)

`make dev` uses sensible defaults from `docker-compose.dev.yml`. For `make prod` / `./run.sh prod`, copy `.env.example` to `.env` and edit it. The server validates config at boot and fails fast on anything missing or malformed.

| Var | Default | Notes |
|---|---|---|
| `APP_ENV` | `dev` | `dev` \| `test` \| `prod` |
| `LOG_LEVEL` | `info` | `debug` \| `info` \| `warn` \| `error` |
| `HTTP_PORT` | `8080` | |
| `HTTP_REQUEST_TIMEOUT` | `30s` | Go duration string |
| `DATABASE_URL` | _(required)_ | pgx connection string |
| `MAX_RULE_TREE_DEPTH` | `32` | Positive integer; guards against pathological trees |
| `MAX_RULE_TREE_NODES` | `1000` | Positive integer |

---

## API reference

### Conventions

- **Base URL (dev):** `http://localhost:8080`
- **Content type:** `application/json; charset=utf-8` on every request and response body.
- **Tenancy (required on all `/v1/*` routes):** send an `X-Company-Id` header. A missing or whitespace-only header → `401 UNAUTHENTICATED`; a value longer than 256 characters is rejected. Cross-tenant access to an existing row returns `404` (not `403`) to avoid leaking existence.

### Health

| Method | Path | Description |
|---|---|---|
| `GET` | `/healthz` | Liveness. Always `200 {"status":"ok"}` while the process is up (does not check the DB). |
| `GET` | `/readyz` | Readiness. Pings Postgres; `200 {"status":"ready"}` or `503 {"status":"not-ready", ...}`. |

### Error envelope

Every non-2xx response uses one shape:

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "request failed validation",
    "errors": [
      { "path": "options[0].value", "code": "OPTION_VALUE_TYPE", "message": "..." }
    ]
  }
}
```

`errors` is omitted when there is no field-level breakdown (e.g. a plain `404`).

| Outer code | HTTP | Meaning |
|---|---|---|
| `VALIDATION_FAILED` | 422 | Request failed field-level validation. |
| `INVALID_JSON` | 400 | Body could not be decoded as JSON. |
| `UNAUTHENTICATED` | 401 | Missing/invalid `X-Company-Id`. |
| `NOT_FOUND` | 404 | No such row, or cross-tenant access. |
| `CONFLICT` / `DUPLICATE_KEY` / `IN_USE` | 409 | Conflict (e.g. duplicate key, row still referenced). |
| `INTERNAL_ERROR` | 500 | Unexpected server error. |

---

## Configuration API (`/v1`, internal)

### Variables — `/v1/variables`

A variable has a `key` (immutable, `^[a-z][a-z0-9_]{0,62}$`), a `name`, a `type`, and optional enum `options` or record `fields`.

**Types:** `string`, `float`, `array_string`, `record_list`.

| Method | Path | Description |
|---|---|---|
| `POST` | `/v1/variables` | Create a variable. |
| `GET` | `/v1/variables` | List variables (`{ "variables": [...] }`). |
| `GET` | `/v1/variables/{id}` | Get one variable. |
| `PUT` | `/v1/variables/{id}` | Update. `key` and `type` are immutable — changing them returns `IMMUTABLE_FIELD`. |
| `DELETE` | `/v1/variables/{id}` | Delete (returns `IN_USE` conflict if referenced). |

**Create/update request body:**

```json
{
  "key": "salary",
  "name": "Monthly salary",
  "type": "float",
  "required": true,
  "default": 0,
  "isEnum": false,
  "options": [],
  "fields": []
}
```

- `options` (`[{ "key", "value" }]`) is only valid when `isEnum` is true; option `value` types must match the variable `type`.
- `fields` (`[{ "key", "type" }]` with `type` `string`|`float`) is only valid for `record_list`; aggregates reference them as `#.field_key`.

**Response body:**

```json
{
  "id": "uuid",
  "key": "salary",
  "name": "Monthly salary",
  "type": "float",
  "required": true,
  "default": 0,
  "isEnum": false,
  "options": [],
  "createdAt": "2026-06-09T..."
}
```

### Definitions (rules) — `/v1/definitions`

A definition holds a draft and an append-only list of published versions. **Published versions are immutable** — edits create a new draft.

| Method | Path | Description |
|---|---|---|
| `POST` | `/v1/definitions` | Create a definition (`{ "key", "name" }`). |
| `GET` | `/v1/definitions` | List definitions (`{ "definitions": [...] }`). |
| `GET` | `/v1/definitions/{id}` | Get a definition with its draft and versions. |
| `PUT` | `/v1/definitions/{id}/draft` | Update the draft's rule tree and referenced variables. |
| `POST` | `/v1/definitions/{id}/validate` | Validate a rule tree without saving. |
| `POST` | `/v1/definitions/{id}/publish` | Publish the current draft as a new immutable version (runs cycle detection). |

**Draft / validate request body:**

```json
{ "ruleTree": { /* RuleNode */ }, "variableIds": ["uuid", "..."] }
```

**Validate response:** `{ "valid": true }` or `{ "valid": false, "errors": [ {path, code, message} ] }`.

**Definition response:**

```json
{
  "id": "uuid",
  "key": "payroll_tax",
  "name": "Payroll tax",
  "createdAt": "...",
  "draft":    { "id", "version", "status", "ruleTree", "referencedVars": [], "createdAt" },
  "versions": [ { "...VersionResponse..." } ]
}
```

### Case types — `/v1/case-types`

A case type bundles default variable values that an evaluate request can apply by key.

| Method | Path | Description |
|---|---|---|
| `POST` | `/v1/case-types` | Create a case type with values. |
| `GET` | `/v1/case-types` | List case types. |
| `GET` | `/v1/case-types/{id}` | Get one case type. |
| `PUT` | `/v1/case-types/{id}` | Update. |
| `DELETE` | `/v1/case-types/{id}` | Delete. |

---

## External Integration API (`/v1/integration`, public)

Three endpoints, all scoped to `X-Company-Id`, all operating on the **latest published version** of a rule.

### `GET /v1/integration/rules`

List published rules for the calling company.

```json
{ "rules": [ { "key": "payroll_tax", "name": "Payroll tax", "version": 3 } ] }
```

### `GET /v1/integration/rules/{key}`

Get the latest published version's rule tree and its variable metadata. `404` if no published rule with that key exists for the company.

```json
{
  "key": "payroll_tax",
  "name": "Payroll tax",
  "version": 3,
  "ruleTree": { /* RuleNode */ },
  "variables": [
    {
      "key": "salary",
      "name": "Monthly salary",
      "type": "float",
      "required": true,
      "isEnum": false,
      "options": [ { "key": "...", "value": "..." } ],
      "fields":  [ { "key": "...", "type": "float" } ]
    }
  ]
}
```

`options` is present only for enum variables; `fields` only for `record_list` variables.

### `POST /v1/integration/rules/{key}/evaluate`

Evaluate the latest published version against a payload.

**Request:**

```json
{
  "caseType": "full_time",
  "variables": { "salary": 5000, "region": "EU" },
  "trace": false
}
```

- `caseType` (optional): applies that case type's default values. **Precedence:** variable defaults → case-type values → explicit `variables` (last wins). An unknown case type returns `422 UNKNOWN_CASE_TYPE`.
- `variables`: the payload, coerced and type-checked against the rule's variable registry.
- `trace` (optional): when `true`, the response includes a deterministic evaluation trace.

**Response:**

```json
{
  "value": "1234.56",
  "ruleVersion": 3,
  "trace": { }
}
```

`value` is a decimal string fixed to 2 places (`shopspring/decimal`; no `float64` in evaluation arithmetic). `trace` is present only when `trace=true` in the request. Coercion or evaluation failures (type mismatch, unknown variable, missing required field, division by zero, …) return `422` with an engine error code.

---

## Project layout

```
server/
├── cmd/server/main.go            entrypoint: config → pgxpool → router
├── internal/
│   ├── config/                   env loading + validation
│   ├── db/                        pgx pool + sqlc-generated code (queries/, gen/)
│   ├── domain/                    RuleNode, Condition, VariableDef
│   ├── engine/                    compile + evaluate (expr-lang + decimal)
│   ├── validator/                 save-time validation
│   ├── api/
│   │   ├── config/                /v1/* internal endpoints
│   │   └── integration/           /v1/integration/* external endpoints
│   ├── tenancy/                   X-Company-Id middleware + DAL guards
│   └── observability/             slog, request IDs
├── migrations/                    golang-migrate .up.sql / .down.sql
├── sqlc.yaml
└── test/integration/             dockertest harness (real Postgres)
```

See [`docs/WORKFLOWS.md`](docs/WORKFLOWS.md) for the development lifecycle.
