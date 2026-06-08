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
| FR-14 | CRUD over definitions + master data | `integration_test.TestCreateVariable_Positive`, `TestCreateVariable_GETListAfterCreate`, `TestGetVariable_RoundTrip`, `TestUpdateVariable_NameOnly`, `TestUpdateVariable_OptionsReplaceWholesale`, `TestDeleteVariable_Unreferenced` | `integration_test.TestCreateVariable_NegativeMatrix`, `TestCreateVariable_DuplicateKeyReturnsConflict`, `TestGetVariable_NotFound`, `TestUpdateVariable_ImmutableKey`, `TestUpdateVariable_ImmutableType`, `TestDeleteVariable_InUseReturnsConflict` | `integration_test.TestList_EmptyReturnsEmptyArrayNotNull`, `TestDeleteVariable_ReReateAfterDelete`, `TestCreateVariable_500OptionEnumRoundTrip`, `TestCreateVariable_ConcurrentSameKeyOneWinsOthersConflict` | backend + frontend | yellow (variables only; definitions + case-types pending their slices) |
| FR-15 | Versioning: published versions are immutable | — | — | — | backend | yellow |
| FR-16 | Variables must be defined before reference | `integration_test.TestCreateVariable_Positive`, `TestGetVariable_RoundTrip` (registry exists and is readable) | `integration_test.TestDeleteVariable_InUseReturnsConflict` (cannot remove a referenced variable) | `integration_test.TestCreateVariable_500OptionEnumRoundTrip` | backend | yellow (validator slice for reference checks pending) |
| FR-17 | Variable types: string \| integer \| array_string | `validator_test.TestValidateCreate_Positive/plain_string_variable…`, `…plain_integer_variable…`, `…array_string_variable`; `integration_test.TestCreateVariable_Positive/{plain_string,integer_with_default,array_string}` | `validator_test.TestValidateCreate_Negative/{missing_type,unknown_type}`; `integration_test.TestCreateVariable_NegativeMatrix/invalid_type` | `validator_test.TestValidateCreate_Edge/integer_default_as_JSON-decoded_float64…`, `…array_string_default_empty_list_accepted` | backend | green |
| FR-18 | Enumeration variables (key, value) | `validator_test.TestValidateCreate_Positive/enum_*`; `integration_test.TestCreateVariable_Positive/enum_*`, `TestGetVariable_RoundTrip` | `validator_test.TestValidateCreate_Negative/{enum_requires_at_least_one_option,options_not_allowed_when_isEnum=false,empty_option_key,duplicate_option_key,duplicate_option_value_*,option_value_type_mismatch_*}`; `integration_test.TestCreateVariable_NegativeMatrix/{enum_with_no_options,non-enum_with_options}` | `integration_test.TestCreateVariable_500OptionEnumRoundTrip`, `TestCreateVariable_UnicodeNameAndOptions`, `TestCreateVariable_WhitespacePreservedInValues`, `TestUpdateVariable_OptionsReplaceWholesale` | backend + frontend | yellow (frontend rendering pending) |
| FR-19 | array_string only with IN / IS | `validator_test.TestValidateCreate_Positive/array_string_variable` (type declared) | — | — | backend | yellow (operator-constraint validator slice pending) |
| FR-20 | company_id tenancy on every rule | `tenancy_test.TestMiddleware_PathMatrix/accepted_*`, `TestCompanyIDFrom_RoundTrip`; `integration_test.TestCreateVariable_DuplicateKeyAllowedAcrossCompanies` | `tenancy_test.TestMiddleware_PathMatrix/{missing,empty,whitespace-only,too-long}_header`; `integration_test.TestGetVariable_CrossCompanyReturns404`, `TestUpdateVariable_CrossCompanyReturns404`, `TestDeleteVariable_CrossCompanyReturns404`, `TestCreateVariable_TenancyHeaderRequired`, `TestCreateVariable_CompanyIDInBodyIgnored` | `integration_test.TestGetVariable_MalformedUUIDReturns404` (no existence leak via 404 vs 400) | backend | green (variables surface; full coverage extends as new resources land) |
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
