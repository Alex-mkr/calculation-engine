# Calculation Engine — Verification Business Cases

Companion to *Calculation Engine — Technical Specification (v0.2)*.

These are concrete fixtures to validate the engine against. Each case lists variables, **two enums** (one whose `value` is a **string**, used in conditions; one whose `value` is a **float**, consumed directly in the formula arithmetic), the rule logic, the leaf formulas, and test inputs with **hand-computed expected outputs**. Rule logic is shown as readable `IF/THEN/ELSE` pseudocode; it maps directly onto the recursive rule tree in spec §7 (conditions → §7.2, variables → §7.4).

Feature coverage across the four cases plus the cross-cutting checks: nested conditionals (IF-in-IF), nested `AND`/`OR` groups, `string` / `float` / `array_string` variables, **string enums** (compared in conditions), **float enums** (numeric values used directly in formulas), `array_string` with `IN`/`IS`, exponent `^`, division `/`, additive composition in a single leaf, decimal precision, and the main error paths. Cases 5–6 add **`record_list` collections** and aggregate functions (`SUM`, `AVERAGE`, `MIN`, `MAX`, `SUMIFS`, `AVERAGEIFS`, `MINIFS`, `MAXIFS`), including aggregates inside conditions and a scalar `MIN` cap.

Numeric variables and enum values are `float` (decimal), so rates can be expressed directly. The formulas below keep the earlier scaling form (e.g. `{region} / 100`) so the expected outputs are unchanged from v0.3; with `float` you may instead store the rate directly (e.g. `region = 1.30`) and drop the divisor — see Findings. Monetary outputs are shown at 2 dp (round half-up).

---

## Case 1 — Vehicle Insurance Premium

Computes an annual premium. The region loading is supplied as a **float enum** (loading expressed in percent points) and scaled in the formula, which removes the per-region branching. Exercises a **string enum in a condition**, a **float enum in the formula**, an **AND/OR group**, and **`array_string` `IN`**.

### Variables
| Key | Type | Required | Notes |
|---|---|---|---|
| `sum_insured` | float | yes | Vehicle value / sum insured |
| `vehicle_age` | float | yes | Years since manufacture |
| `claims_count` | float | yes | At-fault claims in last 3 years |
| `coverage_type` | string (enum) | yes | **string enum** — used in condition |
| `region` | float (enum) | yes | **float enum** — loading %, used in formula |
| `addons` | array_string | no | Selected optional add-ons |

### Enums
| Variable | value type | key (label) | value |
|---|---|---|---|
| `coverage_type` | string | Comprehensive | `"comprehensive"` |
| `coverage_type` | string | Third Party Only | `"third_party"` |
| `region` | float | Metro / High Risk | `130` |
| `region` | float | Urban | `110` |
| `region` | float | Rural / Low Risk | `100` |

`addons` element values: `roadside`, `windscreen`, `flood`.

### Rule logic
```
high-risk surcharge: 1.25 ; base rate 0.025

IF {coverage_type} == "third_party":
    {region} * 10
ELSE:  // comprehensive — region loading comes straight from the float enum
    IF ({claims_count} >= 2) OR ({vehicle_age} > 12 AND {addons} IN ("flood")):
        {sum_insured} * 0.025 * ({region} / 100) * 1.25
    ELSE:
        {sum_insured} * 0.025 * ({region} / 100)
```

### Test cases
| # | Inputs | Path | Expected |
|---|---|---|---|
| 1A | sum_insured 200000, comprehensive, region Metro(130), claims 0, age 3, addons [] | comp → group false → else | `6500.00` |
| 1B | sum_insured 200000, comprehensive, region Metro(130), claims 2, age 3, addons [] | comp → group true (claims≥2) | `8125.00` |
| 1C | sum_insured 150000, comprehensive, region Urban(110), claims 0, age 14, addons ["flood","roadside"] | comp → group true (age>12 AND flood IN) | `5156.25` |
| 1D | sum_insured 150000, comprehensive, region Rural(100), claims 0, age 5, addons [] | comp → else | `3750.00` |
| 1E | third_party, region Rural(100) | flat = region×10 | `1000.00` |

Worked: 1B = 200000 × 0.025 = 5000; × (130/100) × 1.25 = 5000 × 1.30 × 1.25 = **8125.00**. 1C = 150000 × 0.025 = 3750; × 1.10 × 1.25 = **5156.25**. 1E = 100 × 10 = **1000.00**.

---

## Case 2 — Health + Life Insurance

Selects a premium by plan, age band, smoker status, and pre-existing conditions. The smoker loading is a **float enum** (percent) scaled in the formula, collapsing the smoker branching. The **combined** plan demonstrates **additive composition inside a single leaf** (life part + health part).

### Variables
| Key | Type | Required | Notes |
|---|---|---|---|
| `age` | float | yes | Insured age |
| `sum_assured` | float | yes | Life cover amount |
| `plan_type` | string (enum) | yes | **string enum** — used in condition |
| `smoker` | float (enum) | no (default `100`) | **float enum** — loading %, used in formula |
| `pre_existing` | array_string | no | Declared conditions |

### Enums
| Variable | value type | key (label) | value |
|---|---|---|---|
| `plan_type` | string | Life only | `"life"` |
| `plan_type` | string | Health only | `"health"` |
| `plan_type` | string | Health + Life | `"combined"` |
| `smoker` | float | Non-smoker | `100` |
| `smoker` | float | Smoker | `150` |

`pre_existing` element values: `diabetes`, `hypertension`, `none`.

### Rule logic
```
mortality rate by age band: <30 →0.0015, 30–45 →0.0025, 46–60 →0.0045, >60 →0.0080
health base annual: 3000 ; age factor: <30 →1.0, 30–45 →1.3, 46–60 →1.8, >60 →2.5
pre-existing loading on health part: 1.4 ; smoker loading comes from the float enum

IF {plan_type} == "life":
    IF   {age} < 30:  {sum_assured} * 0.0015 * ({smoker} / 100)
    ELSE IF {age} <= 45: {sum_assured} * 0.0025 * ({smoker} / 100)
    ELSE IF {age} <= 60: {sum_assured} * 0.0045 * ({smoker} / 100)
    ELSE: {sum_assured} * 0.0080 * ({smoker} / 100)

ELSE IF {plan_type} == "health":
    IF {pre_existing} IN ("diabetes", "hypertension"):
        IF   {age} <= 45: 3000 * 1.3 * 1.4
        ELSE IF {age} <= 60: 3000 * 1.8 * 1.4
        ELSE: 3000 * 2.5 * 1.4
    ELSE:
        IF   {age} < 30: 3000 * 1.0
        ELSE IF {age} <= 45: 3000 * 1.3
        ELSE IF {age} <= 60: 3000 * 1.8
        ELSE: 3000 * 2.5

ELSE:  // combined — life part + health part (30–45 band shown for demo)
    {sum_assured} * 0.0025 * ({smoker} / 100) + 3000 * 1.3
```

### Test cases
| # | Inputs | Path | Expected |
|---|---|---|---|
| 2A | life, age 35, sum_assured 500000, smoker Non(100) | life → 30–45 | `1250.00` |
| 2B | life, age 35, sum_assured 500000, smoker Smoker(150) | life → 30–45 | `1875.00` |
| 2C | health, age 50, pre_existing ["diabetes"] | health → IN true → 46–60 | `7560.00` |
| 2D | health, age 25, pre_existing ["none"] | health → IN false → <30 | `3000.00` |
| 2E | combined, age 35, sum_assured 500000, smoker Non(100) | combined leaf | `5150.00` |

Worked: 2B = 500000 × 0.0025 × (150/100) = 1250 × 1.5 = **1875.00**. 2C = 3000 × 1.8 × 1.4 = **7560.00**. 2E = (500000 × 0.0025 × 1.0) + (3000 × 1.3) = 1250 + 3900 = **5150.00**.

---

## Case 3 — Discount & Quotation

Computes an order total. The promo discount is a **float enum** (percent) applied as `(100 - {promo_code}) / 100` in the formula, removing the promo branching. Exercises a **nested `OR(AND)` group** in the top condition and a **string enum** for segment.

### Variables
| Key | Type | Required | Notes |
|---|---|---|---|
| `list_price` | float | yes | Unit list price |
| `quantity` | float | yes | Units ordered |
| `customer_segment` | string (enum) | yes | **string enum** — used in condition |
| `promo_code` | float (enum) | no (default `0`) | **float enum** — discount %, used in formula |

### Enums
| Variable | value type | key (label) | value |
|---|---|---|---|
| `customer_segment` | string | Retail | `"retail"` |
| `customer_segment` | string | SME | `"sme"` |
| `customer_segment` | string | Enterprise | `"enterprise"` |
| `promo_code` | float | No promo | `0` |
| `promo_code` | float | Save 10% | `10` |
| `promo_code` | float | Save 20% | `20` |

### Rule logic
```
segment factor: enterprise/qualifying-sme 0.80, sme 0.90, retail 1.00
promo factor = (100 - {promo_code}) / 100

IF {customer_segment} == "enterprise" OR ({customer_segment} == "sme" AND {quantity} >= 100):
    {list_price} * {quantity} * 0.80 * ((100 - {promo_code}) / 100)
ELSE IF {customer_segment} == "sme":
    {list_price} * {quantity} * 0.90 * ((100 - {promo_code}) / 100)
ELSE:  // retail
    {list_price} * {quantity} * 1.00 * ((100 - {promo_code}) / 100)
```

### Test cases
| # | Inputs | Path | Expected |
|---|---|---|---|
| 3A | list 100, qty 50, sme, promo No(0) | group false (qty<100) → sme | `4500.00` |
| 3B | list 100, qty 120, sme, promo Save10(10) | group true (sme AND qty≥100) | `8640.00` |
| 3C | list 200, qty 10, enterprise, promo Save20(20) | group true (enterprise) | `1280.00` |
| 3D | list 100, qty 5, retail, promo No(0) | retail | `500.00` |

Worked: 3B = 100 × 120 = 12000; × 0.80 × ((100−10)/100 = 0.90) = 12000 × 0.72 = **8640.00**. 3C = 200 × 10 = 2000; × 0.80 × 0.80 = **1280.00**.

---

## Case 4 — Membership Tiering & Cashback

Derives a tier from spend and tenure, then returns the cashback amount. A **string enum** (`card_type`) can promote a member into the gold band, and a **float enum** (`loyalty_bonus`, in basis points) is added to the cashback rate inside the formula. Exercises **`AND`/`OR` groups**, the **`array_string` `IS`** operator, and a float enum scaled by `/ 10000`.

### Variables
| Key | Type | Required | Notes |
|---|---|---|---|
| `annual_spend` | float | yes | Trailing 12-month spend |
| `months_active` | float | yes | Membership tenure |
| `purchase_amount` | float | yes | Current transaction amount |
| `card_type` | string (enum) | yes | **string enum** — used in condition |
| `loyalty_bonus` | float (enum) | no (default `0`) | **float enum** — bonus bps, used in formula |
| `active_benefits` | array_string | no | Enrolled benefits |

### Enums
| Variable | value type | key (label) | value |
|---|---|---|---|
| `card_type` | string | Standard | `"standard"` |
| `card_type` | string | Signature | `"signature"` |
| `card_type` | string | Infinite | `"infinite"` |
| `loyalty_bonus` | float | No event | `0` |
| `loyalty_bonus` | float | Anniversary (+0.25%) | `25` |
| `loyalty_bonus` | float | Mega Sale (+0.50%) | `50` |

`active_benefits` element values: `lounge_access`, `free_shipping`, `concierge`.

### Rule logic
```
base cashback rate by tier: platinum 0.05, gold 0.03, silver 0.015, bronze 0.005
lounge bonus (platinum/gold only): +0.005 ; loyalty bonus = {loyalty_bonus} / 10000  (bps → fraction)

IF {annual_spend} >= 100000 AND {months_active} >= 24:               // platinum
    IF {active_benefits} IS ("lounge_access"):
        {purchase_amount} * (0.055 + {loyalty_bonus} / 10000)
    ELSE:
        {purchase_amount} * (0.05 + {loyalty_bonus} / 10000)
ELSE IF ({annual_spend} >= 50000 OR ({annual_spend} >= 30000 AND {months_active} >= 12)) OR {card_type} == "infinite":  // gold (or Infinite cardholders)
    IF {active_benefits} IS ("lounge_access"):
        {purchase_amount} * (0.035 + {loyalty_bonus} / 10000)
    ELSE:
        {purchase_amount} * (0.03 + {loyalty_bonus} / 10000)
ELSE IF {annual_spend} >= 10000:                                     // silver
    {purchase_amount} * (0.015 + {loyalty_bonus} / 10000)
ELSE:                                                                 // bronze
    {purchase_amount} * (0.005 + {loyalty_bonus} / 10000)
```

### Test cases
| # | Inputs | Path | Expected |
|---|---|---|---|
| 4A | spend 120000, months 30, purchase 2000, card Signature, loyalty No(0), benefits ["lounge_access","free_shipping"] | platinum → IS true | `110.00` |
| 4B | spend 120000, months 30, purchase 2000, card Signature, loyalty No(0), benefits ["free_shipping"] | platinum → IS false | `100.00` |
| 4C | spend 35000, months 18, purchase 1000, card Signature, loyalty Anniversary(25), benefits [] | gold via (≥30000 AND ≥12) → IS false | `32.50` |
| 4D | spend 15000, months 6, purchase 500, card Standard, loyalty No(0), benefits [] | silver | `7.50` |
| 4E | spend 5000, months 3, purchase 500, card Standard, loyalty No(0), benefits [] | bronze | `2.50` |
| 4F | spend 5000, months 3, purchase 1000, card Infinite, loyalty No(0), benefits [] | gold via `card_type == "infinite"` → IS false | `30.00` |

Worked: 4A = 2000 × (0.055 + 0/10000) = **110.00**. 4C: platinum fails; gold OR-group true via `(35000≥30000 AND 18≥12)`; no lounge → 1000 × (0.03 + 25/10000) = 1000 × 0.0325 = **32.50**. 4F: platinum fails, gold OR-group false on spend/tenure but `card_type == "infinite"` makes the outer `OR` true → 1000 × (0.03 + 0) = **30.00**.

---

## Cross-cutting checks (engine features & error paths)

A small standalone definition to verify operators and error handling directly.

### E1 — Canonical formula: exponent + division
Formula (the spec headline example): `({var_a} * {var_b} / ({var_c} - {var_d}))^2`, all `float`.

| # | Inputs | Computation | Expected |
|---|---|---|---|
| E1 | var_a 2, var_b 6, var_c 5, var_d 2 | (2×6 / (5−2))² = (12/3)² = 4² | `16.00` |

### E2 — Division by zero
| # | Inputs | Expected |
|---|---|---|
| E2 | var_a 2, var_b 6, var_c 5, var_d 5 | `422` — denominator `(var_c − var_d) = 0`, with failing node path |

### E3 — Missing required variable
| # | Inputs | Expected |
|---|---|---|
| E3 | var_a 2, var_c 5, var_d 2 (var_b omitted) | `422` — missing required variable `var_b` |

### E4 — Enum value not in declared set
| # | Inputs | Expected |
|---|---|---|
| E4a | Case 3 `customer_segment` = `"vip"` (string enum) | `422` — `vip` not a member of `customer_segment` options |
| E4b | Case 1 `region` = `125` (float enum) | `422` — `125` not a member of `region` options |

### E5 — `IN` vs `IS` distinction
With `active_benefits` = `["lounge_access", "free_shipping"]`:

| # | Condition | Semantics | Expected |
|---|---|---|---|
| E5a | `{active_benefits} IN ("lounge_access", "concierge")` | contains **any** of listed | `true` |
| E5b | `{active_benefits} IS ("lounge_access", "concierge")` | contains **all** of listed | `false` |

E5 confirms the proposed `IN` (any-of) / `IS` (all-of) semantics — the open item flagged in spec §18 #6. If the intended meanings differ, these expected results are the place to correct.

---

## Case 5 — Fleet Vehicle Insurance (aggregation over vehicles)

A company insures a fleet. The payload carries a `record_list` of vehicles, and the rule aggregates premiums across them. Exercises **`SUM`, `AVERAGE`, `MIN`, `MAX`** and the conditional **`SUMIFS`, `AVERAGEIFS`, `MINIFS`, `MAXIFS`**, plus an aggregate **inside a conditional** (fleet discount).

### Variables
| Key | Type | Required | Notes |
|---|---|---|---|
| `vehicles` | record_list | yes | One record per vehicle (fields below) |

### `vehicles` record fields
| Field | Type | Notes |
|---|---|---|
| `value` | float | Sum insured |
| `region` | float | Region loading in percent points (130/110/100) |
| `claims` | float | At-fault claims |
| `coverage` | string | `"comprehensive"` or `"third_party"` |

### Sample payload
```json
{
  "variables": {
    "vehicles": [
      { "value": 200000, "region": 130, "claims": 0, "coverage": "comprehensive" },
      { "value": 150000, "region": 110, "claims": 2, "coverage": "comprehensive" },
      { "value": 100000, "region": 100, "claims": 1, "coverage": "comprehensive" },
      { "value":  80000, "region": 130, "claims": 0, "coverage": "third_party" }
    ]
  }
}
```

Per-vehicle comprehensive premium = `value * 0.025 * (region / 100)`:
V1 = 6500, V2 = 4125, V3 = 2500 (V4 is third-party, excluded from the premium aggregate).

### Formulas to verify (each a standalone rule over the same payload)
| # | Formula | Result | Expected |
|---|---|---|---|
| 5A | `SUM({vehicles}, #.value)` | 200000+150000+100000+80000 | `530000` |
| 5B | `AVERAGE({vehicles}, #.value)` | 530000 / 4 | `132500` |
| 5C | `MAX({vehicles}, #.value)` | max of values | `200000` |
| 5D | `MIN({vehicles}, #.value)` | min of values | `80000` |
| 5E | `SUMIFS({vehicles}, #.value * 0.025 * #.region / 100, #.coverage == "comprehensive")` | 6500+4125+2500 | `13125.00` |
| 5F | `AVERAGEIFS({vehicles}, #.value, #.coverage == "comprehensive")` | (200000+150000+100000)/3 | `150000` |
| 5G | `MAXIFS({vehicles}, #.value, #.region == 130)` | max(200000, 80000) | `200000` |
| 5H | `MINIFS({vehicles}, #.claims, #.coverage == "comprehensive")` | min(0, 2, 1) | `0` |

### Combined rule — aggregate inside a conditional (fleet discount)
```
IF SUMIFS({vehicles}, #.value * 0.025 * #.region / 100, #.coverage == "comprehensive") > 10000:
    SUMIFS({vehicles}, #.value * 0.025 * #.region / 100, #.coverage == "comprehensive") * 0.90
ELSE:
    SUMIFS({vehicles}, #.value * 0.025 * #.region / 100, #.coverage == "comprehensive")
```
| # | Path | Expected |
|---|---|---|
| 5I | total comprehensive = 13125 > 10000 → ×0.90 | `11812.50` |

---

## Case 6 — Expense Claim Reimbursement (multi-criteria aggregation)

An employee submits expense line items; the rule reimburses approved expenses with a cap. Exercises **multi-criteria `SUMIFS`**, **`AVERAGEIFS`, `MINIFS`, `MAXIFS`**, plain **`SUM`/`AVERAGE`**, and **`MIN` as a scalar cap**.

### Variables
| Key | Type | Required | Notes |
|---|---|---|---|
| `expenses` | record_list | yes | One record per line item (fields below) |

### `expenses` record fields
| Field | Type | Notes |
|---|---|---|
| `amount` | float | Line amount |
| `category` | string | `travel` / `lodging` / `meals` |
| `status` | string | `approved` / `rejected` / `pending` |
| `region` | string | Cost region |

### Sample payload
```json
{
  "variables": {
    "expenses": [
      { "amount": 1200, "category": "travel",  "status": "approved", "region": "EU" },
      { "amount":  800, "category": "lodging", "status": "approved", "region": "EU" },
      { "amount":  300, "category": "meals",   "status": "pending",  "region": "US" },
      { "amount": 1500, "category": "travel",  "status": "rejected", "region": "US" },
      { "amount":  600, "category": "lodging", "status": "approved", "region": "US" }
    ]
  }
}
```

### Formulas to verify
| # | Formula | Result | Expected |
|---|---|---|---|
| 6A | `SUM({expenses}, #.amount)` | 1200+800+300+1500+600 | `4400` |
| 6B | `AVERAGE({expenses}, #.amount)` | 4400 / 5 | `880` |
| 6C | `SUMIFS({expenses}, #.amount, #.status == "approved")` | 1200+800+600 | `2600` |
| 6D | `SUMIFS({expenses}, #.amount, #.status == "approved" AND #.category == "travel")` | row 1 only | `1200` |
| 6E | `AVERAGEIFS({expenses}, #.amount, #.status == "approved" AND #.category == "lodging")` | (800+600)/2 | `700` |
| 6F | `MAXIFS({expenses}, #.amount, #.status == "approved")` | max(1200,800,600) | `1200` |
| 6G | `MINIFS({expenses}, #.amount, #.status == "approved")` | min(1200,800,600) | `600` |

### Combined rule — reimbursable total with a cap (scalar `MIN`)
```
reimbursable = MIN( SUMIFS({expenses}, #.amount, #.status == "approved"), 2500 )
```
| # | Computation | Expected |
|---|---|---|
| 6H | MIN(2600, 2500) | `2500` |

This shows `MIN` used as a scalar cap over `(aggregate, literal)` rather than over a collection (FR-24).

---



## Findings to confirm against the spec

1. **Numeric variables and enum values are now `float`, so rates can be stored directly.** A user-selectable rate is best modeled as a **float enum** whose value *is* the rate (e.g. `region = 1.30`, a discount of `0.10`), used directly in the formula — no scaling needed. The cases in this document keep the earlier scaled form (`{region} / 100`, `(100 - {promo_code}) / 100`, `{loyalty_bonus} / 10000`) only so their expected outputs stay identical to v0.3; when you adopt `float` you can drop the divisors and set each enum value to the final factor. One caveat, visible in Case 1: `region` is reused both as a divided multiplier (comprehensive branch) and as a `× 10` flat-rate driver (third-party branch), so simplifying it means splitting those two uses. Confirm whether rate enums should carry the final decimal factor (preferred) or a scaled value plus an in-formula divisor.

2. **Accumulation is handled via aggregates over a `record_list`, not by the rule tree itself.** A single rule still returns one leaf value, but that leaf (or a condition) may now call `SUM`/`AVERAGE`/`MIN`/`MAX` and the `*IFS` variants over a collection passed in the payload (Cases 5 and 6). So "sum approved expenses", "average lodging cost", "highest-value vehicle", and capped/floored totals are all expressible. Two things to confirm: (a) the `*IFS` surface syntax `FN({coll}, valueExpr, criteriaExpr)` with `#.field` field access — adjust if you prefer an Excel-parallel-range form; (b) behaviour of `AVERAGEIFS`/`MINIFS`/`MAXIFS` over an empty match set (proposed: `422` error; alternative: a configured default). Both are tracked in spec §18 #9–#10.

3. **Independently-toggled additive components that are *not* a uniform collection** (e.g. a fixed fee per distinct add-on type) still need either a single combined leaf formula or modelling the add-ons as a `record_list` so they can be summed with `SUMIFS`. Prefer the `record_list` approach where the components are homogeneous.