# Calculation Engine — Claude Code Guide

> **Status: BETA.** Functional correctness is a hard gate. Architecture is intentionally a monolith (one client, one backend, one database). Resist scope creep — both feature scope and architectural scope.

This document is loaded into every Claude Code session in this repo. Read it before doing anything.

---

## 1. What this project is

> **Hard compliance gate:** every change MUST comply with `BUSINESS_CASE.md` at repo root. It is the highest-priority document — read it before anything else. If a requirement, design, or implementation conflicts with the business case, the business case wins; stop and reconcile before proceeding.

A configuration-driven service that lets non-developers define **arithmetic formulas** and **nested conditional rules** through a UI, and lets other systems compute results by sending a payload of variables over an API.

**Authoritative spec:** `SPEC.md` at repo root. It defines functional requirements (FR-1..FR-22), non-functional requirements, the domain model, expression-language semantics, persistence schema, API surfaces, and open questions. If anything in this CLAUDE.md contradicts `SPEC.md`, the SPEC wins — fix this file.

**Two API surfaces in one process:**
- **Configuration API** (`/v1/...`) — internal, used by the Next.js authoring client. CRUD, validate, publish.
- **External Integration API** (`/v1/integration/...`) — public, used by other Mekari systems. Three endpoints: list rules, get rule detail, evaluate.

**Multi-tenancy:** every row carries `company_id` as a plain string (no FK). Tenancy filtering is centralized at the data-access layer.

---

## 2. Architecture (locked for beta)

```
┌──────────────────────┐  HTTP  ┌────────────────────────────┐  pgx  ┌──────────────┐
│  client (Next.js 16) │ ─────► │  server (Go monolith)      │ ────► │  PostgreSQL  │
│  React 19, Tailwind4 │        │  Config API + Eval API     │       │  16+         │
└──────────────────────┘        │  + in-process compile cache│       └──────────────┘
                                └────────────────────────────┘
```

- **One** Next.js client at `client/` (already scaffolded).
- **One** Go backend at `server/` (chi + pgx + sqlc + golang-migrate).
- **One** Postgres database.
- Dev + prod orchestrated by `docker-compose.dev.yml` and `docker-compose.prod.yml`.

**Do not** propose: microservices, message queues, Redis, sidecars, a second datastore, gRPC alongside HTTP, separate auth services, or splitting Configuration/Eval into separate binaries. Those are post-beta conversations. If a feature seems to require any of these, push back on the requirement first.

---

## 3. Stack

### Backend (`server/`)
| Concern | Pick |
|---|---|
| HTTP router | `github.com/go-chi/chi/v5` |
| DB driver | `github.com/jackc/pgx/v5` + `pgxpool` |
| Typed queries | `sqlc` (generated from `server/internal/db/queries/*.sql`) |
| Migrations | `golang-migrate/migrate/v4` (files in `server/migrations/`) |
| Decimal arithmetic | `github.com/shopspring/decimal` |
| Expression engine | `github.com/expr-lang/expr` |
| Config | env vars, validated at boot |
| Logging | `log/slog` (stdlib, JSON handler in prod, text in dev) |
| Unit tests | stdlib `testing` + `github.com/stretchr/testify` |
| Integration tests | `github.com/ory/dockertest/v3` against real Postgres |

### Client (`client/`)
| Concern | Pick |
|---|---|
| Framework | Next.js **16.2.7** (App Router) |
| Rendering | **Pure client-side.** Every page/component is `"use client"`. No server components, no server actions. Next.js is used as a SPA framework. |
| UI | React **19.2.4** |
| Styling | Tailwind CSS **v4** |
| Lint | ESLint **9** |
| TypeScript | **5.x** |
| Unit/component tests | Vitest + React Testing Library |
| E2E tests | Playwright |

> **Next.js 16 warning:** `client/AGENTS.md` notes this version has breaking changes from common training-data knowledge. Always consult `client/node_modules/next/dist/docs/` before writing Next.js-specific code (routing, caching, server actions, middleware, etc.).

---

## 4. Repository layout

```
calculation-engine/
├── CLAUDE.md                    ← you are here
├── SPEC.md                      ← authoritative product/technical spec
├── Makefile                     ← top-level command surface
├── .env.example                 ← copy to .env for local dev
├── docker-compose.dev.yml       ← dev orchestration (hot reload, exposed ports)
├── docker-compose.prod.yml      ← prod orchestration (built images, healthchecks)
├── docs/
│   └── WORKFLOWS.md             ← detailed lifecycle: branching, testing, agent handoffs
├── .claude/
│   └── agents/
│       ├── backend-engineer.md     ← Go domain agent
│       ├── frontend-engineer.md    ← Next.js/React agent
│       ├── qa-engineer.md          ← automation/E2E agent
│       └── engineering-manager.md  ← planning/review agent
├── server/                      ← Go monolith (Config API + Eval API)
│   ├── Dockerfile
│   ├── go.mod
│   ├── cmd/server/main.go       ← entrypoint
│   ├── internal/
│   │   ├── config/              ← env loading
│   │   ├── db/                  ← pgx pool + sqlc-generated code
│   │   │   └── queries/         ← .sql sources for sqlc
│   │   ├── domain/              ← RuleNode, Condition, VariableDef types (§7 of spec)
│   │   ├── engine/              ← compile + evaluate (expr-lang wrapper + decimal ops)
│   │   ├── validator/           ← save-time validation (§9 of spec)
│   │   ├── api/
│   │   │   ├── config/          ← /v1/* internal endpoints
│   │   │   └── integration/     ← /v1/integration/* external endpoints
│   │   ├── tenancy/             ← company_id filter middleware + DAL guards
│   │   └── observability/       ← slog, request IDs, basic metrics
│   ├── migrations/              ← golang-migrate .up.sql / .down.sql files
│   ├── sqlc.yaml
│   └── test/                    ← integration test harness (dockertest)
└── client/                      ← Next.js 16 app (already scaffolded)
    ├── Dockerfile
    ├── package.json
    └── src/
```

---

## 5. The four agents

Subagents live in `.claude/agents/` and are invoked via the Agent tool. Each has a clear charter; respect the boundaries.

| Agent | Charter | When to invoke |
|---|---|---|
| **backend-engineer** | Implements & tests Go code in `server/`. Owns the domain model, validation, expression engine, persistence, both API surfaces. | Any change under `server/` — schema, handlers, validator, engine, queries. |
| **frontend-engineer** | Implements & tests Next.js/React code in `client/`. Owns the rule-builder UI, validation feedback, master-data screens. | Any change under `client/`. |
| **qa-engineer** | Owns the test strategy: integration coverage, E2E flows, edge-case matrices, regression suites, CI gating. | When designing a test plan, building Playwright flows, expanding edge-case tables, gating a release. |
| **engineering-manager** | Plans work, breaks features into agent-sized tasks, reviews diffs, enforces the testing mandate, decides on architectural pushbacks. | At the start of any non-trivial feature, and as the reviewer before any merge. |

Workflow detail: see `docs/WORKFLOWS.md`.

---

## 6. Testing mandate (non-negotiable during beta)

The user's directive: "everything must be fully tested 200% coverage of all possible positive, negative, edge cases."

Interpreted as a hard rule:

1. **Every code change ships with tests.** No exceptions. PRs without tests don't merge.
2. **Each behavior gets at least three classes of test:**
   - **Positive** — the happy path with realistic inputs.
   - **Negative** — every documented error path (parse error, type mismatch, unknown variable, missing required field, cycle, division by zero, enum-value-not-in-options, company isolation breach, …).
   - **Edge** — empty inputs, single-element collections, max-depth nesting, very large numbers, very small decimals, boundary comparisons (`<` vs `<=`), unicode in strings, duplicates, ordering sensitivity.
3. **Backend tests are real:** unit tests with table-driven matrices; integration tests against a real Postgres started via `dockertest`. **No DB mocks.** A mock that lies costs us a prod bug.
4. **Frontend tests:** component tests for stateful UI, Playwright E2E for any user-visible flow (rule builder, validation feedback, master-data CRUD, evaluation preview).
5. **The QA agent's test matrix is the source of truth** for which edge cases must be covered. Backend/frontend agents extend it as new behavior lands.
6. **Determinism is required.** Tests must not depend on wall-clock time, network, or random seeds without explicit control. Eval traces are byte-identical across runs given identical inputs.
7. **`make test` runs everything** and is the merge gate.

If you cannot test a change (e.g. external dependency, infra), say so explicitly in the PR and propose a follow-up.

---

## 7. Workflow rules (apply in every session)

### Before changing code
- Re-read the relevant section of `SPEC.md`. The spec is detailed and authoritative.
- Re-read the relevant agent file under `.claude/agents/`.
- If the change spans backend + frontend, plan with the **engineering-manager** agent first.

### While changing code
- **Tenancy first.** Every new query, every new handler, every new index: confirm `company_id` is applied. Default-deny.
- **Never trust untyped JSON.** All inbound JSON goes through a typed DTO with explicit validation; the domain model is constructed from the DTO, not unmarshalled directly.
- **Versions are immutable.** Published `definition_version` rows are read-only. Editing produces a new draft. No `UPDATE` on published rows, ever.
- **Decimal precision is sacred.** No `float64` in any arithmetic touching a user-facing value. Use `shopspring/decimal` end-to-end.
- **Expression sandbox stays sealed.** Don't add custom expr-lang functions with side effects (no filesystem, no network, no time-dependent calls). Termination must remain guaranteed.
- **Cycle detection runs on every publish.** If you touch `formulaRef` resolution, prove cycle detection still works with a test.
- **Code must stay modular (backend + frontend, mandatory).** A single source file should hold one cohesive responsibility. When a file grows too long or accumulates more than one concern, split it into a folder of smaller files, each focused on one piece, with a single entry-point file that re-exports/wires the rest:
  - **Go (`server/`):** make the unit a package folder; the entry file is `index.go` (package-level wiring and the exported surface), with siblings holding the implementation. Keep the package's public API on the entry file.
  - **Next.js/React (`client/`):** make the unit a folder; the entry file is `index.ts`/`index.tsx` that re-exports the public pieces, with implementation split into sibling files (component, hooks, types, helpers).
  - Imports should target the folder (the entry file), not the internal siblings. This rule is enforced in review — an overlong, multi-concern file is a blocker, not a follow-up.

### Before reporting "done"
- `make test` is green locally.
- New behavior has positive + negative + edge tests.
- If frontend: tested in a real browser via `docker-compose.dev.yml`, not just `npm run dev`.
- Linter and type-checker clean: `make lint`.
- Diff reviewed by engineering-manager agent before merge.

### What "done" never means
- "Tests pass" without new tests for new behavior.
- "Compiles and runs" without exercising the negative paths.
- "Looks good in the UI" without checking the API contract.
- "Will fix in a follow-up" — fix it now.

---

## 8. Running the project

| Command | What it does |
|---|---|
| `make dev` | `docker-compose -f docker-compose.dev.yml up --build` — full dev env with hot reload |
| `make prod` | `docker-compose -f docker-compose.prod.yml up --build -d` — prod-like images, detached |
| `make down` | Stop dev stack |
| `make migrate-up` / `make migrate-down` | Apply / roll back migrations in dev DB |
| `make migrate-new name=add_foo` | Create a new migration pair |
| `make sqlc` | Regenerate Go from `server/internal/db/queries/*.sql` |
| `make test` | Backend unit + integration + frontend unit + Playwright E2E |
| `make test-backend` / `make test-frontend` / `make test-e2e` | Targeted slices |
| `make lint` | golangci-lint + eslint + tsc --noEmit |
| `make fmt` | gofmt + prettier |

Ports (dev):
- Client: `http://localhost:3000`
- Backend: `http://localhost:8080`
- Postgres: `localhost:5432` (user `calc`, db `calculation_engine_dev`)

---

## 9. Things to refuse politely

- Adding a second datastore (Redis, ES, Mongo, …) during beta.
- Splitting the backend into Configuration/Eval as separate services.
- Skipping tests "for now."
- Bypassing tenancy filters because "this query is internal."
- Adding `float64` to evaluation arithmetic.
- Adding user-authored loops, recursion, I/O, or time-dependent functions to the expression engine.
- Editing a published `definition_version` row instead of creating a new draft.
- Generating Next.js code without consulting the local Next.js 16 docs (see warning in §3).

---

## 10. Spec gaps to track

`SPEC.md` §18 lists open questions. Until product confirms, default behavior:

- `IN` = contains-any-of; `IS` = contains-all-of (single value → exact contains).
- Enum input on evaluate: prefer **value** match; fall back to **key** resolution; if a string is ambiguously both, prefer value and emit a warning in the trace.
- Cross-definition references: pin to specific published version (reproducibility wins over auto-upgrade).
- Free-text rule authoring: out of scope for beta; structured UI only.

Surface any product decision that changes these as a CLAUDE.md update.

---

## 11. Where to look

- **Spec:** `SPEC.md`
- **Workflows:** `docs/WORKFLOWS.md`
- **Agent charters:** `.claude/agents/*.md`
- **Client-specific rules:** `client/CLAUDE.md` → `client/AGENTS.md` (Next.js 16 warning)
- **Migrations:** `server/migrations/`
- **SQL sources for sqlc:** `server/internal/db/queries/`
