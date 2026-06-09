# Calculation Engine

A configuration-driven service that lets non-developers define **arithmetic formulas** and **nested conditional rules** through a UI, and lets other systems compute results by sending a payload of variables over an API.

## Overview

The system has two API surfaces in one Go process:

- **Configuration API** (`/v1/...`) — internal, used by the Next.js authoring client. CRUD for variables and definitions; validate, publish, and evaluate-preview.
- **External Integration API** (`/v1/integration/...`) — public, used by other Mekari systems. Three endpoints: list rules, get rule detail, evaluate.

**The authoring UI** (`client/`) is a pure client-side Next.js 16 app. It provides four tabs per rule:

| Tab | Purpose |
|---|---|
| Rule info | Edit name, description, and company label |
| Variables | Define per-rule variables (string, float, array_string, enum_string, enum_float, record_list) with enum options and element sets |
| Logic setup | Author the rule tree — nested IF/THEN/ELSE-IF/ELSE with AND/OR condition groups and a chip-based formula editor |
| Evaluate | Supply typed inputs per variable, run the engine against the current draft, and inspect the step-by-step trace |

Detailed fixture data and expected outcomes are in [`BUSINESS_CASE.md`](BUSINESS_CASE.md). The authoritative technical spec is [`SPEC.md`](SPEC.md). Development workflow and agent charters are in [`CLAUDE.md`](CLAUDE.md) and [`RELEASE_PLAN.md`](RELEASE_PLAN.md).

---

## Run

Two equivalent entry points: the `run.sh` script and the `Makefile`. Both delegate to `docker-compose`. Docker with a running daemon is required.

```
./run.sh dev          # start client + server + postgres with hot reload
./run.sh down         # stop the dev stack
make dev              # equivalent
make down
```

Dev ports:

- Client: `http://localhost:3000`
- Backend: `http://localhost:8080` (`/healthz`, `/readyz`)
- Postgres: `localhost:5432` — user `calc`, password `calc`, db `calculation_engine_dev`

For the production-like build:

```
cp .env.example .env   # then edit DATABASE_URL and APP_ENV=prod
./run.sh prod
```

---

## Test

```
make test              # full suite: backend unit + integration + frontend unit + Playwright E2E
make test-backend      # Go unit tests
make test-backend-int  # Go integration tests (real Postgres via dockertest)
make test-frontend     # Vitest component tests
make test-e2e          # Playwright E2E (requires dev stack running)
make lint              # go vet + golangci-lint + eslint + tsc --noEmit
```

E2E tests run against the live dev stack (real backend + real Postgres). Start the dev stack before running `make test-e2e` or `./run.sh test`.
