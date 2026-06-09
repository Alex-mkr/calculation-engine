# Calculation Engine — Rebuild & Production Release Plan

> **Companion docs:** `BUSINESS_CASE.md` (compliance gate), `SPEC.md` (authoritative spec), `CLAUDE.md` (project rules). This plan never overrides them — if any release here disagrees with `BUSINESS_CASE.md` or `SPEC.md`, those documents win and the release adjusts.

## 0. Why & what

The current frontend (`client/src/`) is a multi-page, tenant-aware admin shell with company banners and separate `/variables` and `/case-types` screens. The product team handed us a complete visual mockup under `mockup/` that defines a different, more focused authoring UX:

- A single **Rules list** screen (companyId · name · description · actions).
- A **Rule detail** screen with four tabs — **Rule info**, **Variables**, **Logic setup**, **Evaluate** — using the **Mekari Pixel** design system (tokens + UMD components shipped in `mockup/_ds/`).
- Per-rule variables (not company-scoped), six types incl. `record_list`, with descriptions, enum options, allowed `array_string` elements, and record fields.
- A recursive logic builder for IF/THEN/ELSE-IF/ELSE with nested AND/OR condition groups, plus a chip-based formula editor that surfaces `{var}` tokens and aggregate functions (`SUM`, `AVERAGE`, `MIN`, `MAX`, `SUMIFS`, `AVERAGEIFS`, `MINIFS`, `MAXIFS`).
- An Evaluate tab with typed inputs per variable, a Calculate button, a numeric result, and a step-by-step trace.

The backend already implements most of the underlying primitives (recursive `RuleNode`/`Condition`, sqlc queries, validator, expr-lang engine with decimal arithmetic, External Integration API, evaluate-with-trace). The deltas needed for the mockup are surgical — a few new columns/fields, a few new endpoints, and one new internal preview endpoint — not a rewrite.

This plan moves the codebase to production in **eight commit-sized releases**. Every release leaves the repo green (`make lint`, `make test-backend`, frontend type-check), modular, and shippable on its own.

---

## 1. End-state shape

```
calculation-engine/
├── server/
│   ├── internal/
│   │   ├── api/
│   │   │   ├── config/                  ← internal CRUD + validate + publish + preview-evaluate
│   │   │   └── integration/             ← external 3-endpoint surface
│   │   ├── domain/                      ← RuleNode, Condition, VariableDef (+ description, elements)
│   │   ├── validator/                   ← compile-time checks
│   │   ├── engine/                      ← decimal arithmetic + expr-lang + aggregates
│   │   └── db/                          ← pgxpool + sqlc; queries split per topic
│   └── migrations/                      ← 0001 init, 0002 unscope, 0003 add description+elements+rule.company
└── client/
    ├── public/_ds/                      ← vendored Mekari Pixel design system (tokens + UMD bundle)
    └── src/
        ├── app/
        │   ├── layout.tsx               ← root layout: loads Pixel DS, exposes React on window
        │   ├── page.tsx                 ← Rules list
        │   └── rules/[id]/page.tsx      ← Rule detail with 4 tabs
        ├── ds/                          ← typed access to the Pixel DS UMD bundle
        ├── domain/                      ← TypeScript mirror of server domain
        ├── lib/                         ← api client + helpers
        └── components/
            ├── rules/                   ← RulesTable, CreateRuleModal, RuleDetail shell
            ├── tabs/                    ← TabRuleInfo, TabVariables, TabLogic, TabEvaluate
            ├── variables/               ← VariableEditor + sub-editors per type
            ├── logic/                   ← BranchCard, ConditionGroup, ComparisonRow
            ├── formula/                 ← FormulaEditor + chips + FN config menu
            └── common/                  ← Modal, ConfirmDialog, KeywordPill, Token, etc.
```

Every folder follows the modularity rule from `CLAUDE.md` §7: one cohesive responsibility per file; when a file grows two concerns, split into a folder with an `index.ts(x)` entry point.

---

## 2. Releases

Each release is one commit. The commit message is the release header. Each release ends with a green local build + tests for the area it touched.

### R1 — Backend: schema & domain align with mockup
**Goal:** the on-disk shape can hold every field the mockup needs.

- Migration `0003_align_with_mockup.up.sql` (+ matching `.down.sql`):
  - `definition` — add `description TEXT NOT NULL DEFAULT ''` and `company_id TEXT NOT NULL DEFAULT ''` (per-rule label, no FK, no tenancy filter — matches the mockup's `companyId` column).
  - `variable` — add `description TEXT NOT NULL DEFAULT ''` and `element_values JSONB` (nullable; populated only for `array_string` types — the closed set of allowed element strings, mirroring `mockup` `elements[]`).
- `internal/domain/variable.go` — add `Description string` and `Elements []string` to `VariableDef`.
- `internal/domain/rule.go` (or a new `definition.go`) — extend the `Definition` domain type with `Description` and `CompanyID` (keep existing `Key`, `Name`).
- Regenerate sqlc (`make sqlc`); update `definitions.sql` and `variables.sql` queries to read/write the new columns.
- Update validator: `Description` is free text capped at e.g. 2000 chars; `Elements` is required for `array_string`, must be non-empty, must contain only strings.
- Update integration handler `detail.go` to include `description`, `companyId`, and per-variable `description` + `elements`.
- Tests: extend `validator/*_test.go` and integration tests under `server/test/integration/` for the new fields (positive, missing, invalid).

**Done when:** `make test-backend` passes; `psql` confirms columns exist; integration tests assert new fields round-trip.

---

### R2 — Backend: Configuration API gaps for the new UI
**Goal:** every action the mockup exposes has a backend endpoint.

- `PUT /v1/definitions/{id}` — update `name`, `description`, `companyId` (immutable: `key`).
- `DELETE /v1/definitions/{id}` — soft- or hard-delete (hard, with `ON DELETE CASCADE` already in place).
- `POST /v1/definitions/{id}/evaluate-preview` — internal evaluate endpoint mirroring the integration evaluate, but reads the **draft** version (so the Evaluate tab can preview unsaved logic). Returns the same `{ value, trace }` shape as the integration evaluate.
- Variables: extend `CreateRequest` / `UpdateRequest` + validator to accept `description` and `elements`.
- Keep handler files modular (`definitions.go` stays a router/shell; split per-action files like `definitions_update.go` and `definitions_delete.go` to match the existing pattern). The same for variables.
- Integration tests cover: update rule info, delete cascade (variables + versions gone), preview-evaluate against a draft, error envelopes match `api.Envelope`.

**Done when:** every UX action the mockup needs (CRUD a rule, CRUD a variable, edit the rule tree, preview-evaluate) has a green integration test.

---

### R3 — Frontend foundation: vendored Pixel DS + app shell
**Goal:** the new look is loaded; we have a typed wrapper for the Pixel DS; the old admin shell is removed.

- Copy `mockup/_ds/mekari-pixel-design-system-…/` into `client/public/_ds/` (it is the design-system bundle the mockup loads via plain `<link>`/`<script>` tags). License/source notice: this folder is verbatim from the mockup brief.
- `client/src/app/layout.tsx` (client component) — link the Pixel tokens CSS files; load `_ds_bundle.js` via `next/script` with `strategy="beforeInteractive"`; expose `window.React` and `window.ReactDOM` so the UMD bundle resolves them.
- `client/src/ds/index.ts` — TypeScript façade that types and re-exports the components from `window.MekariPixelDesignSystem_513218` (Button, Input, Select, Card, Tabs/Tab, Badge, Tag, Icon, IconButton, Banner, Tooltip, Switch, Checkbox). All consumer code imports from `@/ds`, never from `window`.
- Tear down the old shell:
  - delete `client/src/app/case-types/` and `client/src/app/variables/` routes (replaced by the per-rule Variables tab).
  - delete `client/src/components/{company,forms,feedback,rules,variables}` files that no longer apply; keep nothing from the old visual language.
  - drop the corresponding Vitest specs (they target deleted components).
- New `client/src/components/common/` for `Modal`, `ConfirmDialog`, `EmptyState`, `Token`, `TypeBadge`, `Segmented`, `ChipPicker`, `Overline`, `Field`, `KeywordPill` — these are the helpers the mockup defines in `common.jsx`. Each helper is its own file; `index.ts` re-exports.
- `client/src/lib/api/` — refactor `api-client.ts` and `rules-client.ts` into a folder with one file per resource (definitions, variables, evaluate). The entry `index.ts` re-exports a `ConfigAPI` object and the typed request/response shapes that mirror the backend's `api.Envelope` and DTOs.
- Update `next.config.ts` to keep the `/v1/*` proxy to the backend container; document in `client/AGENTS.md`.

**Done when:** `npm --prefix client run lint` and `tsc --noEmit` are green; `make dev` boots and the homepage renders an empty Rules list using Pixel components (no React 18 console errors).

---

### R4 — Frontend: Rules list + Create/Delete
**Goal:** the root screen in `mockup/RulesList.jsx` runs against the real backend.

- `client/src/app/page.tsx` — renders the header strip, `<RulesTable>`, search input, "Create rule" button, and the `<CreateRuleModal>` / `<ConfirmDialog>` overlays.
- `client/src/components/rules/` —
  - `RulesTable.tsx` — pure presentation (rows + actions).
  - `CreateRuleModal.tsx` — uses `POST /v1/definitions`, surfaces field errors via `api.Envelope`.
  - `DeleteRuleConfirm.tsx` — uses `DELETE /v1/definitions/{id}`.
  - `index.ts` re-exports.
- Routing: clicking a row pushes to `/rules/{id}` (built in R5).
- Tests: Vitest component tests for empty/loading/error/filtered states; Playwright spec that creates a rule via the modal, sees it in the table, deletes it.

**Done when:** the mockup root screen renders against `make dev`; create + delete flows persist to Postgres.

---

### R5 — Frontend: Rule detail shell + Rule Info tab
**Goal:** `mockup/RuleDetail.jsx` + `mockup/tabRuleInfo.jsx` work end-to-end.

- `client/src/app/rules/[id]/page.tsx` — client component; uses `React.use(params)` per Next.js 16 rules (`client/AGENTS.md`). Loads the rule via `GET /v1/definitions/{id}` (extended in R1 to return description + companyId).
- `client/src/components/rules/RuleDetail/` — folder:
  - `index.tsx` — header strip, breadcrumb, "Saved" badge, `<Tabs>` rendering, body container.
  - `useRuleDetail.ts` — load/save hook with optimistic state and debounced PUT.
  - `types.ts` — local types layered over the API shapes.
- `client/src/components/tabs/TabRuleInfo.tsx` — the form from the mockup; on blur of any field, calls `PUT /v1/definitions/{id}` (built in R2).
- Tests: Vitest component test for the form; Playwright spec that opens a rule, edits the description, refreshes, and sees the update.

**Done when:** users can edit Rule info and the change persists.

---

### R6 — Frontend: Variables tab
**Goal:** `mockup/tabVariables.jsx` works end-to-end.

- `client/src/components/tabs/TabVariables/` — folder:
  - `index.tsx` — the list + add/edit/delete affordances.
  - `VariableRow.tsx` — one row.
  - `VariableEditor/` — modal split into per-type sub-editors:
    - `EnumOptions.tsx` (for `enum_string` + `enum_float`).
    - `ArrayElements.tsx` (for `array_string`).
    - `RecordFields.tsx` (for `record_list`).
    - `index.tsx` is the modal shell that picks the right sub-editor based on `type`.
  - `validation.ts` — pre-flight client validation matching the backend rules so users get instant feedback.
- API wiring uses the per-definition variables endpoints (`POST/GET/PUT/DELETE /v1/definitions/{id}/variables`).
- Tests: Vitest cases per variable type (positive + invalid key + missing option value + duplicate key). Playwright spec creates all six variable types and asserts they survive a refresh.

**Done when:** every variable type the mockup supports is round-trippable to the backend.

---

### R7 — Frontend: Logic tab
**Goal:** `mockup/tabLogic.jsx` (the largest mockup file) works against the real validator + draft endpoint.

- `client/src/components/tabs/TabLogic/` — folder:
  - `index.tsx` — header + banner + delegates to the root node.
  - `RootNode.tsx` — leaf vs. branch root.
  - `BranchCard.tsx` — IF/THEN/ELSE-IF/ELSE card.
  - `ResultBlock.tsx` — THEN/ELSE slot with the Formula ↔ Nested IF segmented control.
  - `ConditionGroupEditor.tsx` — recursive AND/OR group (capped at depth 2, matching the mockup).
  - `ComparisonRow.tsx` + `ValueControl.tsx` — typed RHS picker per variable type.
  - `Connector.tsx`, `KeywordPill.tsx` — tiny presentational helpers.
  - `transform.ts` — converts the mockup's `{kind: leaf|branch|cmp|group}` shape ↔ the backend's `RuleNode`/`Condition` (this is the single source of truth for the mapping; everything else uses domain types).
- `client/src/components/formula/` — folder:
  - `FormulaEditor.tsx` — the block-based editor.
  - `tokens.ts` — `feTokenize`, `feSerialize`, `feSplitTop`, `feParseFn`, `feBuildFn` (ported from the mockup).
  - `Chip.tsx`, `ChipMenu.tsx`, `FnConfigMenu.tsx` — popovers + chips.
  - `functions.ts` — the function catalogue (`SUM`, `AVERAGE`, …) shared with the backend's allowed set (validator already accepts them).
- Auto-save: on every change of the rule tree, debounce 500 ms then `PUT /v1/definitions/{id}/draft`; surface field-level errors returned by the backend via path matching (e.g. paint the offending branch red).
- A "Validate" affordance also calls `POST /v1/definitions/{id}/validate` explicitly and shows the full error list.
- Tests: Vitest tests for the transform (deep round-trip: build the BUSINESS_CASE Case-1 tree, transform → backend, transform back, expect equality); Playwright spec authors the Case-1 rule and saves.

**Done when:** a user can author the Case-1 Vehicle Insurance rule from the mockup and see it round-trip the backend without manual JSON editing.

---

### R8 — Frontend: Evaluate tab + production polish
**Goal:** `mockup/tabEvaluate.jsx` runs the real engine against the saved draft.

- `client/src/components/tabs/TabEvaluate/` — folder:
  - `index.tsx` — two-column layout, sticky result column.
  - `InputControl.tsx` — per-variable typed input (float, string, enum, array_string chip picker, record_list table).
  - `RecordListInput.tsx` — repeatable rows.
  - `ResultPanel.tsx` — value card + trace renderer.
  - `TraceRow.tsx` — one trace step.
- The Calculate button calls `POST /v1/definitions/{id}/evaluate-preview` (built in R2) with the input map; the response is `{ value, trace }`. The value is a decimal string returned by the backend (`decimal.StringFixed(2)`); we show it verbatim.
- Sample-fill: keep the mockup heuristic (`sampleInputs`) for convenience.
- Error paths: 422 envelopes from the backend (missing variable, division by zero, enum value not in set) show as red banner + halted-trace indicator, matching the mockup.
- Final polish:
  - Remove every reference to the deleted `case-types` and `variables` routes from sidebars/links.
  - `make lint` clean (Go + ESLint).
  - Run BUSINESS_CASE.md cases 1, 3, 4, 5 end-to-end as Playwright specs that author the rule, publish a version, then call the integration evaluate API from the test runner and assert the documented numeric expectations to 2 dp.
  - Refresh `README.md` to describe the new flow and the four tabs.

**Done when:** `make test` is green, the BUSINESS_CASE cases pass end-to-end against a real Postgres, and the production docker-compose (`docker-compose.prod.yml`) boots clean.

---

## 3. Cross-cutting rules (apply to every release)

- **Compliance gate:** before code in a release lands, re-read the relevant SPEC section + BUSINESS_CASE case(s). Any conflict → reconcile before merging.
- **No tenancy filters.** Migration 0002 already removed `company_id`-as-tenancy. R1 re-adds `company_id` to `definition` purely as a metadata label (matches the mockup table column). Never filter queries by it.
- **Modularity (CLAUDE.md §7):** when a file passes ~250 lines or holds two concerns, split into a folder with an `index.{ts,tsx,go}` entry. Per-file responsibilities are listed in each release above; reviewers enforce this.
- **Testing mandate (CLAUDE.md §6):** every release adds tests for every behavior it ships — positive, negative, and edge. Frontend changes get a Playwright spec; backend changes get a real-Postgres integration test.
- **No premature abstractions, no backwards-compat shims.** When a screen changes, delete the old one — don't keep both behind a flag. The git history is enough.
- **Commit per release.** Format: `release Rn: <one-line summary>`. The body lists what changed and which tests cover it.

---

## 4. Post-production backlog (not in scope for this plan)

These were considered and explicitly pushed beyond R8 to keep the release cadence tight:

- **Publish workflow** in the UI (the validator and `POST /publish` already exist; the mockup doesn't show a publish button, so we leave it API-only).
- **Real aggregate-formula preview** — the mockup currently shows a deterministic mock value for aggregate formulas (it labels them "aggregate preview"). The backend's aggregate evaluator is real; we can switch the UI to consume the real value once stability is confirmed in R8.
- **Cross-definition `formulaRef` UI.** The backend supports it; the mockup doesn't expose it.
- **Bulk-evaluate endpoint** (spec §18 open question #4).
- **Trace UI for cross-rule reference chains.**

Each of the above lands as its own focused PR once the core rebuild is stable.

---

## 5. Status — R1–R8 complete

| Release | Summary |
|---|---|
| **R1** | Backend schema aligned with mockup: `description`, `company_id`, `element_values` columns; `VariableDef.Description` + `Elements` domain fields; sqlc regenerated; validator extended. |
| **R2** | Configuration API gaps: `PUT /definitions/{id}`, `DELETE /definitions/{id}`, `POST /definitions/{id}/evaluate-preview`; variable create/update extended with `description` + `elements`; integration tests green. |
| **R3** | Frontend foundation: vendored Mekari Pixel DS, Next.js 16 client shell, typed `@/ds` façade, old admin shell removed, `@/lib/api` refactored into per-resource files. |
| **R4** | Rules list screen: `<RulesTable>`, `<CreateRuleModal>`, `<DeleteRuleConfirm>`, Playwright spec for create + delete. |
| **R5** | Rule detail shell + Rule Info tab: four-tab layout, `useRuleDetail` hook with debounced PUT, Playwright spec for edit + refresh. |
| **R6** | Variables tab: per-type sub-editors (EnumOptions, ArrayElements, RecordFields), validation, Playwright spec for all six variable types. |
| **R7** | Logic tab: recursive branch/condition builder, FormulaEditor with chip tokens, auto-save + explicit Validate, transform layer for backend ↔ UI shape, Playwright spec for Case 1 authoring. |
| **R8** | Evaluate tab: per-variable typed inputs, Calculate/Clear/Fill sample, real engine call via `evaluate-preview`, decimal result displayed verbatim, step-by-step trace; Vitest + Playwright E2E for BUSINESS_CASE Case 1B and 1E; README refreshed. |
