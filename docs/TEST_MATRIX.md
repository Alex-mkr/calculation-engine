# Test Matrix

The canonical map from spec requirements to the tests that prove them. Owned by the **qa-engineer** agent; updated by every engineer in the same PR as the behavior they ship.

**Statuses:** `green` = positive + negative + edge cells all have linked passing tests · `yellow` = at least one cell missing · `red` = at least one cell failing.

A PR cannot merge while any row it touches is `yellow` or `red` without an explicit, dated follow-up issue approved by the engineering-manager.

---

## Functional requirements (README §4)

| FR | Behaviour | Positive | Negative | Edge | Owner | Status |
|---|---|---|---|---|---|---|
| FR-1 | `{var}` placeholder parsing in formulas | — | — | — | backend | yellow |
| FR-2 | Arithmetic ops `+ - * / ^` and unary `-` | — | — | — | backend | yellow |
| FR-3 | IF / ELSE IF / ELSE conditional authoring | — | — | — | backend + frontend | yellow |
| FR-4 | Comparison operators per type | — | — | — | backend | yellow |
| FR-5 | Nested AND/OR groups in conditions | — | — | — | backend | yellow |
| FR-6 | Unbounded nesting of conditional branch bodies | — | — | — | backend + frontend | yellow |
| FR-7 | Runtime variable resolution from key:value map | — | — | — | backend | yellow |
| FR-8 | Master-data case types carry typed values | — | — | — | backend | yellow |
| FR-9 | Payload precedence: defaults < case-type < payload | — | — | — | backend | yellow |
| FR-10 | Single final value per (definition, payload) | — | — | — | backend | yellow |
| FR-11 | Save-time validation (every error code) | — | — | — | backend | yellow |
| FR-12 | formulaRef resolution + dependency order | — | — | — | backend | yellow |
| FR-13 | Evaluation trace (optional) | — | — | — | backend | yellow |
| FR-14 | CRUD over definitions + master data | `integration_test.TestCreateVariable_Positive`, `TestCreateVariable_GETListAfterCreate`, `TestGetVariable_RoundTrip`, `TestUpdateVariable_NameOnly`, `TestUpdateVariable_OptionsReplaceWholesale`, `TestDeleteVariable_Unreferenced`; `client/src/components/variables/VariableList.test.tsx` (list render, edit link, delete invoke), `client/src/components/variables/VariableForm.test.tsx` (create/edit/submit happy paths), `client/src/lib/api-client.test.ts` (`apiFetch — happy path`); `client/src/tests/e2e/variables.spec.ts > create → list → edit → delete a string variable`, `> create an enum string variable with three options` | `integration_test.TestCreateVariable_NegativeMatrix`, `TestCreateVariable_DuplicateKeyReturnsConflict`, `TestGetVariable_NotFound`, `TestUpdateVariable_ImmutableKey`, `TestUpdateVariable_ImmutableType`, `TestDeleteVariable_InUseReturnsConflict`; `client/src/components/variables/VariableForm.test.tsx > VariableForm — error mapping` (INVALID_KEY, DUPLICATE_KEY, OPTION_VALUE_TYPE, EMPTY_ENUM, unknown-path), `client/src/lib/api-client.test.ts > apiFetch — error envelopes`; `client/src/tests/e2e/variables.spec.ts > INVALID_KEY surfaces inline against the key input` | `integration_test.TestList_EmptyReturnsEmptyArrayNotNull`, `TestDeleteVariable_ReReateAfterDelete`, `TestCreateVariable_500OptionEnumRoundTrip`, `TestCreateVariable_ConcurrentSameKeyOneWinsOthersConflict`; `client/src/components/variables/VariableList.test.tsx > renders the empty state when there are no variables`, `client/src/components/variables/VariableForm.test.tsx > VariableForm — inflight + cancel` (double-submit guard) | backend + frontend | yellow (variables UI shipped; definitions + case-types pending their slices) |
| FR-15 | Versioning: published versions are immutable | — | — | — | backend | yellow |
| FR-16 | Variables must be defined before reference | `integration_test.TestCreateVariable_Positive`, `TestGetVariable_RoundTrip` (registry exists and is readable) | `integration_test.TestDeleteVariable_InUseReturnsConflict` (cannot remove a referenced variable) | `integration_test.TestCreateVariable_500OptionEnumRoundTrip` | backend | yellow (validator slice for reference checks pending) |
| FR-17 | Variable types: string \| integer \| array_string | `validator_test.TestValidateCreate_Positive/plain_string_variable…`, `…plain_integer_variable…`, `…array_string_variable`; `integration_test.TestCreateVariable_Positive/{plain_string,integer_with_default,array_string}`; `client/src/components/variables/TypeBadge.test.tsx` (badge per type), `client/src/components/variables/VariableForm.test.tsx > submits the right type when the picker is set to %s` (parameterised over all three) | `validator_test.TestValidateCreate_Negative/{missing_type,unknown_type}`; `integration_test.TestCreateVariable_NegativeMatrix/invalid_type` | `validator_test.TestValidateCreate_Edge/integer_default_as_JSON-decoded_float64…`, `…array_string_default_empty_list_accepted`; `client/src/components/variables/VariableForm.test.tsx > clears the options list when type changes (UX guard against type mismatches)` | backend + frontend | green |
| FR-18 | Enumeration variables (key, value) | `validator_test.TestValidateCreate_Positive/enum_*`; `integration_test.TestCreateVariable_Positive/enum_*`, `TestGetVariable_RoundTrip`; `client/src/components/variables/OptionsEditor.test.tsx > positive flows` (add/edit/reorder/remove), `> type-specific value inputs` (string/integer/array_string); `client/src/tests/e2e/variables.spec.ts > create an enum string variable with three options` | `validator_test.TestValidateCreate_Negative/{enum_requires_at_least_one_option,options_not_allowed_when_isEnum=false,empty_option_key,duplicate_option_key,duplicate_option_value_*,option_value_type_mismatch_*}`; `integration_test.TestCreateVariable_NegativeMatrix/{enum_with_no_options,non-enum_with_options}`; `client/src/components/variables/OptionsEditor.test.tsx > negative + error mapping` (server `options[i].key`/`.value` paths) | `integration_test.TestCreateVariable_500OptionEnumRoundTrip`, `TestCreateVariable_UnicodeNameAndOptions`, `TestCreateVariable_WhitespacePreservedInValues`, `TestUpdateVariable_OptionsReplaceWholesale`; `client/src/components/variables/OptionsEditor.test.tsx > edge cases` (500 options, disabled-everything, unicode preserved), `> client-side warning for duplicate keys` | backend + frontend | green |
| FR-19 | array_string only with IN / IS | `validator_test.TestValidateCreate_Positive/array_string_variable` (type declared) | — | — | backend | yellow (operator-constraint validator slice pending) |
| FR-20 | company_id tenancy on every rule | `tenancy_test.TestMiddleware_PathMatrix/accepted_*`, `TestCompanyIDFrom_RoundTrip`; `integration_test.TestCreateVariable_DuplicateKeyAllowedAcrossCompanies`; `client/src/lib/api-client.test.ts > apiFetch — tenancy guard > adds X-Company-Id on every request`, `> honours an override company id`; `client/src/components/company/CompanyBanner.test.tsx` (banner read/write of active company); `client/src/tests/e2e/variables.spec.ts > no-company state when localStorage is cleared` | `tenancy_test.TestMiddleware_PathMatrix/{missing,empty,whitespace-only,too-long}_header`; `integration_test.TestGetVariable_CrossCompanyReturns404`, `TestUpdateVariable_CrossCompanyReturns404`, `TestDeleteVariable_CrossCompanyReturns404`, `TestCreateVariable_TenancyHeaderRequired`, `TestCreateVariable_CompanyIDInBodyIgnored`; `client/src/lib/api-client.test.ts > refuses to issue a request when no company is set`, `> refuses to issue a request when the company is whitespace-only`; `client/src/lib/company.test.ts > rejects whitespace-only as a clear` | `integration_test.TestGetVariable_MalformedUUIDReturns404` (no existence leak via 404 vs 400); `client/src/lib/company.test.ts > onCompanyChange > survives multiple subscribers — each gets the event` | backend + frontend | green |
| FR-21 | External Integration API — exactly three endpoints | — | — | — | backend | yellow |
| FR-22 | Rule-detail returns per-variable type + enum options | — | — | — | backend | yellow |

---

## Non-functional requirements (README §5)

| NFR | Behaviour | Test | Owner | Status |
|---|---|---|---|---|
| NFR-1 | Eval p99 < 10 ms in benchmark | — | backend | yellow |
| NFR-2 | Expressions sandboxed + terminating; fuzz-clean | — | backend + qa | yellow |
| NFR-3 | Decimal precision (golden financial fixtures) | — | backend | yellow |
| NFR-4 | Stateless eval — two-node parity | — | qa | yellow |
| NFR-5 | Audit reproducibility — (version, payload) → identical (value, trace) | — | qa | yellow |
| NFR-6 | New named functions registrable without data-model change | — | backend | yellow |

---

## Cross-cutting edge cases (apply to any new feature in scope)

- [ ] Empty / single / large collections
- [ ] Unicode (combining marks, RTL, emoji)
- [ ] Decimal extremes (0, ε, very large, very small, repeating)
- [ ] Nesting depth (0, 1, max-1, max, max+1 rejected)
- [ ] Concurrency (parallel publishes, parallel evaluates against in-flight publish)
- [ ] Tenancy isolation (cross-company read denied; spoofed company_id ignored)
- [ ] Determinism (no clock, no RNG, no map-order leakage in trace)
- [ ] Migration rollback (down.sql reverses up.sql)
