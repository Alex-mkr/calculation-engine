# Workflows

How work flows through the Calculation Engine repo. This document is referenced from `CLAUDE.md` and `.claude/agents/*.md`. Read it before contributing — every contributor (human or agent) follows it.

> **Status: BETA.** Functional correctness is a hard gate. The workflow exists to make "perfectly functional, monolithically simple" achievable on a small team.

---

## 1. Roles

| Role | Who | Owns |
|---|---|---|
| Engineering manager | `.claude/agents/engineering-manager.md` | Plans, routes, reviews, gatekeeps merges |
| Backend engineer | `.claude/agents/backend-engineer.md` | `server/` (Go) |
| Frontend engineer | `.claude/agents/frontend-engineer.md` | `client/` (Next.js / React) |
| QA engineer | `.claude/agents/qa-engineer.md` | Test strategy, edge-case matrix, E2E, CI gate |

No one role can both implement and approve the same PR.

---

## 2. The feature lifecycle

```
   user request
        │
        ▼
┌──────────────────┐
│ 1. PLAN (EM)     │   trace FRs/NFRs, decompose, identify migrations, route to agents
└────────┬─────────┘
         ▼
┌──────────────────┐
│ 2. TEST PLAN (QA)│   positive + negative + edge per behavior; update TEST_MATRIX.md row
└────────┬─────────┘
         ▼
┌──────────────────┐
│ 3. DATA (BE)     │   migrations first; sqlc-generated queries; verify rollback
└────────┬─────────┘
         ▼
┌──────────────────┐
│ 4. DOMAIN (BE)   │   types in internal/domain; validator changes; engine changes; unit tests
└────────┬─────────┘
         ▼
┌──────────────────┐
│ 5. API (BE)      │   handlers in internal/api/{config,integration}; integration tests
└────────┬─────────┘
         ▼
┌──────────────────┐
│ 6. UI (FE)       │   domain-types.ts mirror; components; routes; component tests
└────────┬─────────┘
         ▼
┌──────────────────┐
│ 7. E2E (QA)      │   Playwright spec(s) covering the new user-visible flow
└────────┬─────────┘
         ▼
┌──────────────────┐
│ 8. REVIEW (EM)   │   merge gate; checklist below
└────────┬─────────┘
         ▼
       merge
```

Skipping a stage is allowed only when explicitly inapplicable (e.g. a backend-internal change with no UI surface skips stage 6). The PR description must call out skipped stages with a reason.

---

## 3. Branching

- Trunk: `main`. Always green. Every commit on `main` is releasable.
- Feature branch: `feat/<short-kebab>` for a feature; `fix/<short-kebab>` for a bug fix; `chore/<short-kebab>` for tooling/docs.
- One feature = one PR. If the diff outgrows reviewer attention (~500 lines), split. Splits are sequenced through the engineering-manager.
- Rebase, don't merge, when bringing `main` into your branch. Keep history linear.

---

## 4. Commit hygiene

- Imperative subject ≤ 70 chars. Body wraps at 72.
- Reference the FR/NFR or issue: `feat(validator): reject cycles in formulaRef graph (FR-12)`.
- One concern per commit when possible. Don't tangle "add migration" with "refactor handler".

---

## 5. Pre-PR checklist (every author runs this)

- [ ] `make test` is green locally.
- [ ] `make lint` is clean.
- [ ] `make fmt` produced no diff.
- [ ] `docs/TEST_MATRIX.md` updated for every behavior added/changed.
- [ ] If schema changed: migration has `up.sql` AND `down.sql`; rollback was tested.
- [ ] If API changed: README §14 updated; frontend `domain-types.ts` mirror updated.
- [ ] If a user-visible behavior changed: at least one Playwright spec exercises it.
- [ ] No `TODO`/`FIXME` introduced without a tracked issue link.
- [ ] No `float64` in any path touching computed values.
- [ ] No `company_id` read from a request body.
- [ ] No new direct dependency without engineering-manager sign-off.

---

## 6. The merge gate (engineering-manager runs this)

The engineering-manager agent's review is the merge gate. The full checklist is in `.claude/agents/engineering-manager.md` §3 ("Review"). A "no" on any row blocks merge. There is no expedited path during beta.

A reviewer never approves their own work. If you're both author and reviewer (which happens with a small team), spawn the engineering-manager agent for a clean read of the diff.

---

## 7. Tests are the contract

The user's directive: every change is "fully tested 200% coverage of all possible positive, negative, edge cases."

Operationally:

1. **Positive** — at least one test per documented happy path.
2. **Negative** — one test per documented error code/path. Validators, in particular, have one test per `code` they emit.
3. **Edge** — boundary conditions, empty/single/max collections, max-depth nesting, unicode, decimal extremes, concurrency, tenancy isolation.

`docs/TEST_MATRIX.md` is the source of truth for what's covered. The QA agent maintains it. Engineers update it in the same PR that introduces the behavior.

`make test` runs the full suite: backend unit + backend integration (real Postgres via dockertest) + frontend unit + Playwright E2E. CI runs `make test` on every PR and merge to `main`. Red `make test` blocks merge.

---

## 8. Migrations workflow

1. `make migrate-new name=<short_snake_name>` creates `NNNN_<name>.up.sql` and `NNNN_<name>.down.sql` under `server/migrations/`.
2. Write `up.sql` and `down.sql`. **`down.sql` must actually reverse `up.sql`**; if it can't (data loss), say so in the PR and get user sign-off before merging.
3. `make migrate-up` runs it against the dev DB.
4. Add an integration test that asserts the new schema's shape and any new invariant.
5. Roll back with `make migrate-down`, confirm clean state, re-apply.
6. Never edit an already-merged migration. New issue → new migration.

---

## 9. Running locally

```
cp .env.example .env
make dev            # spins up client + server + postgres with hot reload
```

- Client at http://localhost:3000
- Backend at http://localhost:8080
- Postgres at localhost:5432 (db `calculation_engine_dev`, user `calc`)

Useful targets:
```
make migrate-up
make sqlc           # regenerate Go from server/internal/db/queries/*.sql
make test           # full suite
make test-backend   # Go unit + integration (real Postgres)
make test-frontend  # Vitest
make test-e2e       # Playwright against docker-compose dev stack
make lint           # golangci-lint + eslint + tsc
make fmt
make down
```

---

## 10. Production-like local run

```
docker-compose -f docker-compose.prod.yml up --build -d
```

This boots images built the same way they'd be in production — multi-stage builds, no source mounts, no hot reload, healthchecks active, `NODE_ENV=production`, Go binary built with `-trimpath -ldflags="-s -w"`. Use this before any release tag.

---

## 11. Spec changes

`README.md` is the source of truth for the product/technical spec. To change it:

1. Open a PR labelled `spec`.
2. Describe the change, the FR/NFR affected, and the migration path (if any consumer needs to react).
3. Engineering-manager + user approve.
4. After merge, every agent file that references the changed section should be updated in a follow-up.

A code PR that doesn't match the spec is rejected — fix the code or update the spec first, not both in a panic.

---

## 12. Handling open questions

`README.md` §18 lists unresolved product questions. While unresolved, the engine follows the defaults documented in `CLAUDE.md` §10. When a default is invoked, log a structured event so we can see in prod which interpretations are actually used.

When a question is decided:
1. Update `README.md` §18 (mark resolved with a date).
2. Update `CLAUDE.md` §10.
3. Open follow-up PRs for any code paths that change behavior.

---

## 13. Beta exit criteria (for future reference)

We leave beta when:

- All FR-1..FR-22 covered by green rows in `docs/TEST_MATRIX.md`.
- All NFR-1..NFR-6 have associated automated tests/benchmarks.
- Every external API endpoint has a contract test.
- At least one production consumer has been integrated and round-tripped a full week with no functional bugs.
- All §18 open questions resolved.
- Architectural posture re-evaluated (e.g. whether to split Configuration / Evaluation surfaces).

Until then: small surface, exhaustive tests, no shortcuts.
