# Plan: Variables CRUD UI (Next.js 16, client-side only)

**Status:** done
**Owner:** engineering-manager (this doc) → frontend-engineer (implementation) → qa-engineer (matrix sign-off) → engineering-manager (merge gate)
**Scope:** UI layer mirroring the backend `feat(variables)` slice. No new backend changes.

---

## Why this slice

Backend variables CRUD shipped in `bbf4442`. Building the matching UI now proves the full stack works end-to-end, exercises the API client + error-mapping patterns we'll reuse for definitions / case-types, and gives a real surface to interact with the backend during the next slices.

## FRs touched

- **FR-14** CRUD UI for the variable resource (continues the matrix row started by the backend slice; this slice fills the **frontend** half).
- **FR-16** Variables defined before reference — UI exposes the registry as a first-class screen.
- **FR-17** Variable types (string | integer | array_string) — surfaced as a typed picker.
- **FR-18** Enumeration support — options editor (key / value pairs).
- **FR-19** Operator constraints — *out of scope* for this UI (we display the type, but rule-builder constraints land alongside the rule-builder slice).
- **FR-20** Tenancy via `company_id` — UI must always include `X-Company-Id`; no way to call the API without one.

## Out of scope (explicitly)

- Definitions / rule builder UI, master-data case types UI, evaluation preview, authentication, i18n. Each gets its own slice.

## Architectural constraints (locked, per CLAUDE.md §3)

- **Pure client-side rendering.** Every page and interactive component declares `"use client"`. No server components for data fetching, no server actions, no RSC streaming. Next.js is used as a SPA — App Router routes, all browser-side.
- **API base URL** from `NEXT_PUBLIC_API_BASE` (already in `.env.example`, defaulted to `http://localhost:8080` in `docker-compose.dev.yml`).
- **Tenancy:** since real auth isn't here yet, the UI provides a **Company switcher** in the header that persists the selected `company_id` in `localStorage`. The API client always reads from that store and refuses to issue a request with no `company_id` set. The UX makes the lack of auth obvious — a banner shows "Acting as: <company_id> [change]".
- **No new heavy dependencies** beyond what's needed: no Redux/Zustand, no axios, no form library beyond React's primitives + a tiny zod-style schema if needed. Native `fetch` + `useState` + `useReducer` where appropriate.
- **Domain types** in `client/src/lib/domain-types.ts` mirror the Go types in `server/internal/domain/variable.go`. Update both in lockstep.

## UI surface

| Route | Purpose |
|---|---|
| `/` | Landing — links to /variables (and placeholders for definitions / case-types) |
| `/variables` | List all variables for the active company; create button; per-row edit/delete |
| `/variables/new` | Create form |
| `/variables/[id]` | Detail view + edit form + delete button |

### Components

- `components/company/CompanyBanner.tsx` — top-of-page "Acting as: <id> [change]" with a switcher dialog (input + save).
- `components/variables/VariableList.tsx` — table of variables; empty state; loading skeleton; error banner.
- `components/variables/VariableForm.tsx` — shared create/edit form. Fields: key (immutable on edit), name, type, required, isEnum + default + options. Server errors surface inline via `path`.
- `components/variables/OptionsEditor.tsx` — repeating list of `{key, value}` rows; add/remove/reorder; type-aware value input.
- `components/variables/TypeBadge.tsx` — small chip showing the variable type.
- `components/feedback/ErrorAlert.tsx` — renders the `{ error: { code, message, errors[] } }` envelope.
- `components/feedback/FieldError.tsx` — renders one inline error keyed by `path`.
- `components/forms/ValidatedInput.tsx`, `ValidatedSelect.tsx` — thin wrappers that show field-level errors.

### Library

- `lib/api-client.ts` — typed `apiFetch<T>` plus `variables` namespace: `list()`, `get(id)`, `create(req)`, `update(id, req)`, `delete(id)`. Reads `company_id` from `lib/company.ts`. Returns `{ data } | { error }` discriminated union (never throws on 4xx).
- `lib/company.ts` — `getCompanyId()`, `setCompanyId(v)`, listenable via a simple custom event for cross-tab consistency.
- `lib/domain-types.ts` — TS mirrors: `VariableDef`, `EnumOption`, `VarType`, `APIError`, `FieldError`.
- `lib/validation-paths.ts` — given a server error envelope + a field name, returns the matching `FieldError` or undefined.

## Validation policy (UI)

- Don't reimplement server validation; the server is the source of truth. The UI does minimal client-side checks (required, basic type) for UX, then submits; if the server returns an error envelope, the UI maps `errors[].path` onto the form's fields via `validation-paths.ts`.
- Top-of-form `<ErrorAlert>` for any error without a path (e.g. `DUPLICATE_KEY`, `INTERNAL`).
- Submit button disabled while inflight; double-submit guarded.

## Test plan (QA gate)

### Vitest + React Testing Library (unit / component)

Required coverage — positive + negative + edge per the testing mandate:

- **API client** (mocks `fetch`):
  - Positive: `list/get/create/update/delete` return parsed bodies on 2xx.
  - Negative: 4xx → returns `{ error }`, never throws. 5xx → returns `{ error: code: 'INTERNAL' }`. Network error → returns `{ error: code: 'NETWORK' }`.
  - Edge: empty body on 204 from delete; `[]` vs `null` on list; ensures `X-Company-Id` header is set on every request; refuses to send a request when company_id is empty.

- **company.ts:** set/get round-trip; events fire across instances; rejects whitespace-only ids.

- **validation-paths.ts:** matches `options[2].value`; handles deeply nested paths; missing path returns undefined.

- **VariableForm:**
  - Positive: enter each type, submit, calls API with the right payload.
  - Negative: server returns `INVALID_KEY` on `key` → input shows error. Server returns `OPTION_VALUE_TYPE` on `options[1].value` → that specific option row shows the error.
  - Edge: switch type from `string` to `integer` while options exist — confirm UX (clear / convert? — clear options is the chosen UX); empty options when `isEnum=true` disables submit with inline message; 500-option enum doesn't crash; unicode keys/values preserved on submit.

- **OptionsEditor:**
  - Add 5 options, reorder, delete one, ensure indices renumber.
  - Duplicate-option-key client-side warning (server is source of truth, but UX hint helps).

- **VariableList:**
  - Empty state.
  - Loading skeleton during fetch.
  - Error banner when API returns `{ error }`.
  - Each row has type badge + edit + delete actions.

- **CompanyBanner:**
  - Renders current company id.
  - Switcher dialog updates the store and triggers a refetch (`useEffect` dependency).

### Playwright (E2E)

One spec covering the full happy path against the real stack started by `./run.sh dev`. The spec uses unique-per-run keys so reruns don't collide.

- Visit `/variables` with no company set → banner asks to pick one → set to `e2e-co`.
- Click "New variable" → fill string non-enum → submit → redirected to list, row visible.
- Edit name → save → list shows new name.
- Create an enum string variable with 3 options → detail view shows them in order.
- Delete the original → row gone, GET returns 404 from the API.
- Negative path: try to create a variable with key `1abc` → server returns 422 → form shows `INVALID_KEY` inline.

### TEST_MATRIX update

- FR-14 row: link the Playwright spec + the VariableForm/VariableList tests.
- FR-17 row: link `VariableForm.spec.tsx` type-picker test.
- FR-18 row: link `OptionsEditor.spec.tsx`.
- FR-20 row: link the API-client tenancy test (`X-Company-Id` always set; missing → refuses).

## Sequence (frontend-engineer agent)

1. Install dev deps: `vitest`, `@vitest/ui`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`, `jsdom`, `@playwright/test`. Don't bump prod deps.
2. Wire scripts in `client/package.json`: `test`, `test:watch`, `test:e2e`, `test:e2e:install`.
3. Vitest config (`vitest.config.ts`): jsdom env, RTL setup file, css ignore.
4. Playwright config (`playwright.config.ts`): point at `http://localhost:3000`, web server hook **disabled** (the dev stack is started externally by `./run.sh dev` or the test runner).
5. Layout + global styles (Tailwind already configured; ensure `globals.css` has the right directives for v4).
6. `lib/{company,api-client,domain-types,validation-paths}.ts` + their tests.
7. `components/feedback/*` + tests.
8. `components/variables/{TypeBadge,OptionsEditor,VariableList,VariableForm}.tsx` + tests.
9. `components/company/CompanyBanner.tsx` + tests.
10. Pages under `app/{,variables/{,new/,[id]/}}page.tsx`.
11. Playwright smoke spec.
12. Run `npx tsc --noEmit && npx eslint . && npx vitest run` until green.
13. Run `./run.sh dev` in another shell + `npx playwright test` until green.
14. Update `docs/TEST_MATRIX.md`; flip plan status to `done`.

## Risk / rollback

- Self-contained slice; revert the commit, no schema impact.
- Beta has no users; no compatibility shim required.

## Definition of done

- `cd client && npx tsc --noEmit` clean.
- `cd client && npm run lint` clean.
- `cd client && npm test` green (Vitest, all the tests above present and passing).
- `./run.sh dev` boots the stack; `cd client && npx playwright test` green against it.
- `./run.sh test` runs end-to-end without skipping the frontend or E2E sections.
- `docs/TEST_MATRIX.md` updated; this plan marked `done`.
