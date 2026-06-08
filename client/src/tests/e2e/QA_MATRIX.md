# Rules IA — QA Edge-Case Matrix

**Slice:** Rules IA — cross-company rules table + per-rule detail page (Variables tab + Rule Config tab).  
**Persistence:** localStorage via `rulesStub` — no backend in scope for this slice.  
**Spec file:** `client/src/tests/e2e/rules.spec.ts`  
**Last updated:** 2026-06-08

---

## Out of scope for this slice

The following surfaces are deferred. Future agents must extend this matrix when they land:

| Deferred surface | Reason |
|---|---|
| Backend persistence (Postgres) | Not yet wired; stub used instead |
| Publish action + version immutability | FR-15; backend round-trip not yet implemented |
| Cross-rule formulaRef resolution | FR-12; backend-only concern |
| Real-time validation against backend | FR-11; save-time validation lives server-side |
| Accessibility audit (axe / NVDA) | Post-beta; foundation must be stable first |
| Mobile / small-viewport layout | Not in scope for admin tooling in beta |
| Concurrent multi-tab localStorage writes | Low-priority; stub is single-user |
| Performance benchmarks for the rules UI | NFR-1 is a backend concern |

---

## Surface 1: Root rules table (`/`)

| # | Class | Input / Scenario | Expected behavior | E2E test |
|---|---|---|---|---|
| 1.1 | Positive | Clean localStorage, visit `/` | Empty state with "Create rule" button rendered | `screenshots — document major surfaces` |
| 1.2 | Positive | One rule exists | `rules-table` visible, single row | `golden path — full rule lifecycle` (step 13) |
| 1.3 | Positive | Three rules across two companies | Table shows 3 rows | `three rules across two companies…` |
| 1.4 | Edge | Default load sort order | `sortField="companyId"` asc is the React initial state; `acme-corp` rows precede `globex` | `three rules across two companies…` |
| 1.5 | Positive | Click Company ID header (already active column, asc) | Toggles to desc; `globex` moves to row 0 | `three rules across two companies…` |
| 1.6 | Positive | Click Company ID header again | Toggles back to asc; `acme-corp` first | `three rules across two companies…` |
| 1.7 | Positive | Click Rule Name header | Sorts asc by name; `Bonus, Bonus, Tax` | `three rules across two companies…` |
| 1.8 | Positive | Search `acme` | 2 rows (both acme-corp rules) | `three rules across two companies…` |
| 1.9 | Positive | Search `tax` | 1 row | `three rules across two companies…` |
| 1.10 | Positive | Clear search | All 3 rows restored | `three rules across two companies…` |
| 1.11 | Positive | Click Edit button | Navigates to `/rules/<id>`; detail page header shows rule name | `three rules across two companies…` |
| 1.12 | Edge | Search with no matching results | `rules-no-match` element visible, table hidden | `search no-match state shown when query has no results` |
| 1.13 | Edge | Search is case-insensitive | `tax` matches `Tax` (tested implicitly) | `three rules across two companies…` |

---

## Surface 2: Create rule modal

| # | Class | Input / Scenario | Expected behavior | E2E test |
|---|---|---|---|---|
| 2.1 | Positive | Fill both fields, submit | Modal closes, navigates to `/rules/<uuid>` | `golden path — full rule lifecycle` (step 2) |
| 2.2 | Negative | Both fields empty | Submit button disabled; no navigation | `submit empty form…` |
| 2.3 | Negative | Whitespace-only companyId | Submit disabled (trimmed value is empty) | `whitespace-only companyId…` |
| 2.4 | Negative | Whitespace-only name | Submit disabled | `whitespace-only name…` |
| 2.5 | Negative | Same companyId + name already exists | Error under name field; modal stays open; URL stays `/` | `duplicate name within same company…` |
| 2.6 | Edge | Same name, different company | Succeeds (tenancy-scoped uniqueness) | `same name different company…` |
| 2.7 | Edge | Same company, different name | Succeeds | `different name same company…` |
| 2.8 | Edge | Name exactly 200 chars | Accepted by stub | Covered implicitly (201 chars rejected) |
| 2.9 | Negative | Name 201 chars | `rule_name_too_long` error under name field | `name longer than 200 chars…` |
| 2.10 | Edge | Esc key | Modal closes | `Esc closes modal` |
| 2.11 | Edge | Click backdrop | Modal closes | `backdrop click closes modal` |
| 2.12 | Positive | Cancel button | Modal closes | `Cancel button closes modal` |
| 2.13 | Edge | Submit while inflight | Submit + Cancel are disabled (structural; cancel always re-enables on completion) | `Esc does NOT close modal while inflight` (structural) |

---

## Surface 3: Detail page — Variables tab

| # | Class | Input / Scenario | Expected behavior | E2E test |
|---|---|---|---|---|
| 3.1 | Positive | Add integer variable | Row appears in variables table | `golden path — full rule lifecycle` (step 4) |
| 3.2 | Positive | Add enum string variable with 2 options | Row shows `2 options` | `golden path — full rule lifecycle` (step 5) |
| 3.3 | Negative | Key starts with digit (`1invalid`) | INVALID_KEY error under key field; variable not saved; empty state persists | `invalid key (starts with digit)…` |
| 3.4 | Negative | Key contains hyphen (`my-var`) | INVALID_KEY error | `invalid key (contains hyphen)…` |
| 3.5 | Negative | Duplicate key | DUPLICATE_KEY error under key field | `duplicate key…` |
| 3.6 | Edge | Enum enabled, zero options | `rule-enum-empty-hint` visible; submit disabled | `enum variable with zero options…` |
| 3.7 | Negative | Enum with duplicate option **values** | DUPLICATE_OPTION_VALUE error on both affected rows | `enum variable with duplicate option values…` |
| 3.8 | Negative | Integer enum, option value is a float (1.5) | OPTION_VALUE_TYPE error (must be whole number) | `integer enum with non-integer option value (float)…` |
| 3.9 | Edge | Type = `array_string`, isEnum checkbox | Checkbox is disabled; enum not allowed for array_string | `array_string type — isEnum checkbox is disabled` |
| 3.10 | Positive | Edit existing variable — name only | Key locked (disabled); name updated; reflected in list | `edit existing variable — name change persists` |
| 3.11 | Positive | Delete with confirm | Variable removed from list; empty state restored | `delete variable — confirmation required…` |
| 3.12 | Edge | Delete then dismiss confirm | Variable remains | `delete variable — dismiss confirmation…` |
| 3.13 | Positive | Variables survive page reload | localStorage persists; rows still visible after reload | `variables survive reload` |
| 3.14 | Positive | Cancel form | Form closes; no variable added | `Cancel button on variable form closes without saving` |
| 3.15 | Edge | Empty variables list state | `rule-variables-empty` shown | Covered by 3.3, 3.11 |

---

## Surface 4: Detail page — Rule Config tab

| # | Class | Input / Scenario | Expected behavior | E2E test |
|---|---|---|---|---|
| 4.1 | Edge | No variables defined, open var picker | "Define variables in the Variables tab first" hint | `no variables — var picker shows 'define variables first' hint` |
| 4.2 | Negative | Kind switch with non-trivial state → reject confirm | Tree unchanged; formula expr preserved | `kind switch… reject preserves tree` |
| 4.3 | Positive | Kind switch with non-trivial state → accept confirm | New kind rendered; old content wiped | `kind switch… accept clears to new kind` |
| 4.4 | Edge | Kind switch on empty formula (no expr) | No confirm dialog; switch completes silently | `kind switch on empty formula…` |
| 4.5 | Positive | Add 3 branches | 3 `branch-editor-N` elements visible | `add 3 branches, move up / move down` |
| 4.6 | Positive | Move branch up | Branch order changes; first branch `move-up` disabled | `add 3 branches, move up / move down` |
| 4.7 | Positive | Move branch down | Branch order changes; last branch `move-down` disabled | `add 3 branches, move up / move down` |
| 4.8 | Positive | Remove a branch | Count decreases by 1; other branches intact | `remove a branch — remaining branches intact` |
| 4.9 | Edge | Nested conditional (depth 2) | Two `conditional-editor` elements visible; `border-l border-blue-200` indent present | `nested conditional inside branch body…` |
| 4.10 | Negative | Formula references undeclared variable `{ghost_var}` | `formula-undeclared-vars` warning shown with var name | `formula with undeclared variable — warning shown…` |
| 4.11 | Edge | Define `ghost_var` in Variables tab, return to config | Undeclared-variable warning disappears | `formula with undeclared variable — warning shown…` |
| 4.12 | Positive | Group condition AND/OR toggle | Button text flips AND↔OR | `group condition: AND/OR toggle…` |
| 4.13 | Positive | Add 2 group children | 2 remove buttons visible | `group condition: AND/OR toggle…` |
| 4.14 | Positive | Remove 1 group child | 1 remove button remains | `group condition: AND/OR toggle…` |
| 4.15 | Edge | Left var = integer → operator dropdown | Exactly 6 ops (==, !=, <, <=, >, >=); IN and IS absent | `operator filtering: integer var → 6 ops` |
| 4.16 | Edge | Left var = string → operator dropdown | Exactly 2 ops (==, !=) | `operator filtering: string var → 2 ops` |
| 4.17 | Edge | Left var = array_string → operator dropdown | IN and IS available; disallowed-op warning shown for default `==`; after selecting IN, only 2 options remain | `operator filtering: array_string var → IN and IS only…` |
| 4.18 | Positive | Save button disabled when no changes | Save and Discard disabled on first load | `save with no changes: Save button disabled…` |
| 4.19 | Positive | Make change → Save enabled; save → disabled | Dirty flag tracks edits | `save with no changes: Save button disabled…` |
| 4.20 | Positive | Reload after save | Tree persists from localStorage | `save with no changes: Save button disabled…` (reload step) |
| 4.21 | Positive | Discard | Working state reverts to last-saved; Save re-disables | `discard reverts to last-saved state` |
| 4.22 | Positive | formula_ref node | Input visible; free-text UUID accepted | `formula_ref editor renders and accepts input` |
| 4.23 | Positive | Enum right operand | Companion var options rendered as dropdown; correct key labels shown | `enum right operand shows only enum values from companion var` |

---

## Surface 5: Routing

| # | Class | Input / Scenario | Expected behavior | E2E test |
|---|---|---|---|---|
| 5.1 | Negative | `/rules/<non-existent-uuid>` | `rule-detail-not-found` shown with back link; clicking Back navigates to `/` | `visiting non-existent rule ID…` |
| 5.2 | Positive | `/rules/<id>?tab=config` | Config tab renders; Variables tab not visible | `visiting /rules/<id>?tab=config…` |
| 5.3 | Positive | `/rules/<id>?tab=variables` (default) | Variables tab renders | `tab switch updates URL query param` |
| 5.4 | Edge | Switch tab → URL updates | `?tab=config` / `?tab=variables` query param reflects active tab | `tab switch updates URL query param` |
| 5.5 | Positive | Breadcrumb "Rules" link | Navigates to `/` | `breadcrumb 'Rules' link navigates back to root` |

---

## Surface 6: Inline rule name editing

| # | Class | Input / Scenario | Expected behavior | E2E test |
|---|---|---|---|---|
| 6.1 | Positive | Click rule name → type → Enter | Name updated, display button shows new name | `click rule name → enter edit mode, save on Enter` |
| 6.2 | Edge | Click rule name → type → Escape | Edit cancelled, original name restored | `Escape cancels inline name edit` |

---

## Surface 7: Golden path (cross-cutting)

| # | Class | Input / Scenario | Expected behavior | E2E test |
|---|---|---|---|---|
| 7.1 | Positive | Full lifecycle: create → variables → conditional tree → save → reload | All state persists; tree structure identical after reload | `golden path — full rule lifecycle › create rule, define variables…` |
| 7.2 | Edge | Reload on config tab (URL has `?tab=config`) | Config tab re-opens; tree unchanged | `golden path — full rule lifecycle › create rule, define variables…` (reload step) |

---

## Discovered behaviors to note for follow-up

The following were discovered while authoring these tests. They are bugs or spec gaps to discuss:

| # | Observation | Severity | Recommended action |
|---|---|---|---|
| D-1 | `array_string` left operand: the default `op` is `==` which is not in `OPS_ARRAY_STRING`. ComparisonEditor renders an extra "== (invalid for type)" option and shows a warning. This is a valid UX affordance but the operator should likely auto-reset to `IN` when the left var type changes to `array_string`. | Low | Product decision: auto-reset op on type change vs. preserve + warn (current behaviour). |
| D-2 | Page initial sort is `companyId asc` (React state init), not `createdAt desc` (stub return order). The page comment says "Default order from the stub is createdAt DESC; if no sort header has been clicked we preserve that order" — but since `sortField` is initialised to `"companyId"`, the sort IS always applied. The comment is misleading. | Low | Clarify intent: either change initial state to a sentinel (e.g. `null`) that means "no sort applied = use stub order", or update the comment. |
| D-3 | `rule-node-editor-${depth}` test IDs are depth-relative. Since `RuleNodeEditor` is recursive, a `rule-node-editor-0` div at the root also contains `rule-node-editor-0` divs inside nested `ConditionalEditor` → this is because `else` and branch bodies start at depth+1, but if a branch body is itself a conditional, its children start over at depth+1 again. Currently depth indices can repeat across nesting levels if the nesting is deep enough — test authors must scope selectors carefully. | Medium | Consider making the testId globally unique (e.g. include a UUID or path), or document the scoping requirement in `RuleNodeEditor.tsx`. |
