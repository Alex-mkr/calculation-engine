# Calculation Engine — Technical Specification

| | |
|---|---|
| **Status** | Draft v0.4 |
| **Owner** | _TBD_ |
| **Stack** | Go (backend), PostgreSQL (storage), React (frontend) |
| **Last updated** | 2026-06-08 |

---

## 1. Overview

The Calculation Engine is a configuration-driven service that lets non-developers define **formulas** and **conditional rules** through a UI, and lets other systems compute results by sending a payload of variables over an API.

A definition combines two things:

1. **Arithmetic formulas** — e.g. `({var_a} * {var_b} / ({var_c} - {var_d}))^2`
2. **Conditional logic** — `IF <condition> THEN <body> ELSE IF <condition> THEN <body> ELSE <body>`, where conditions support nested `AND`/`OR` groups, and each branch body may itself be a formula **or another nested conditional**.

Before authoring formulas or conditions, users first define the **variables** they will reference. Each variable has a declared data type (string, float, or array-of-string) and may optionally be an **enumeration** — a fixed list of options, each option carrying a *key* (the human label) and a *value* (what is actually used in evaluation). Variable values are resolved at runtime from a **key:value map**, sourced from master data (e.g. a selected *case type*, where each case type carries a set of typed values) merged with values supplied in the request payload.

Every rule (definition) belongs to a **company**, identified by a `company_id` string carried directly on the rule (a tenancy field, not a foreign key). The service exposes two distinct API surfaces: an internal **Configuration API** used by the React authoring client, and a public **External Integration API** that other systems use to discover and evaluate rules.

The core design principle of this spec is the **separation of control flow from arithmetic**: the conditional/branching structure is stored as structured, recursive configuration (a *rule tree*), and only the leaf arithmetic and individual comparisons are handled by an embedded expression engine. This avoids building and maintaining a bespoke text parser, makes every piece independently validatable, and yields a natural execution trace.

---

## 2. Goals & Non-Goals

### Goals
- Allow users to configure formulas and nested conditional rules without code changes or deployments.
- Evaluate definitions deterministically against a payload of variables and return a single final value (plus an optional trace).
- Validate definitions at save time so that misconfigurations are caught before runtime.
- Safely evaluate untrusted, user-authored expressions (sandboxed, guaranteed to terminate).
- Provide decimal-accurate arithmetic suitable for financial/quantitative use.

### Non-Goals
- General-purpose scripting (loops, I/O, recursion authored by users).
- Symbolic math / algebraic simplification.
- Real-time streaming computation; the engine is request/response.
- Storing or being the system of record for the consuming systems' business data.

---

## 3. Terminology

| Term | Definition |
|---|---|
| **Definition / Ruleset** | A named, versioned configuration the engine evaluates. Its root is a *rule node*. |
| **Rule node** | A node in the rule tree: a *formula*, a *formula reference*, or a *conditional*. |
| **Formula** | A leaf arithmetic expression producing a numeric value. |
| **Conditional** | An ordered list of branches (`condition → body`) plus an `else` body. |
| **Condition** | A boolean expression: a comparison or a nested `AND`/`OR` group of conditions. |
| **Variable** | A named, typed input (`{var_a}`) defined before it can be referenced. Type is `string`, `float`, or `array_string`. |
| **Enumeration (enum)** | A variable constrained to a fixed list of **options**, each with a `key` (label) and a `value` (used in evaluation). |
| **Array variable** | A variable of type `array_string`; usable in conditions only via the `IN` / `IS` operators. |
| **Company** | The tenant that owns a rule. Represented as a `company_id` string field on the rule (no foreign key). |
| **Case type** | A master-data option (e.g. a dropdown entry); each case type supplies a set of typed variable values. |
| **Payload** | The request body sent by a consuming system: a case-type selector and/or explicit variables. |
| **Variable registry** | The declared set of variables (name + type + enum options) valid for a definition; used for validation and discovery. |
| **Configuration API** | Internal API used by the React client for authoring (CRUD, validate, publish). |
| **External Integration API** | Public API for other systems: list rules, get rule detail, evaluate. |

---

## 4. Functional Requirements

| ID | Requirement |
|---|---|
| FR-1 | Users can author arithmetic formulas using variable placeholders of the form `{var_name}`. |
| FR-2 | Formulas support `+`, `-`, `*`, `/`, exponentiation (`^`), unary minus, and parentheses for grouping. |
| FR-3 | Users can author conditional logic with ordered `IF` / `ELSE IF` / `ELSE` branches. |
| FR-4 | Conditions support comparison operators `==`, `!=`, `<`, `<=`, `>`, `>=` between a variable and a literal or another variable. Literals may be float, string, or bool. |
| FR-5 | Conditions support boolean composition with `AND` / `OR` and **arbitrary nested grouping**, e.g. `cond_a OR (cond_b AND cond_c)`. |
| FR-6 | The body of any conditional branch (and the `else`) may be **either** a formula **or** another nested conditional, to unbounded depth. |
| FR-7 | Variable values are resolved at runtime from a key:value map. |
| FR-8 | Master data holds **case types**; each case type carries a set of named, typed (float / string) values. |
| FR-9 | A request may select a case type, supply explicit variables, or both; explicit payload variables override case-type values. |
| FR-10 | The engine returns a single final value for a definition + payload. |
| FR-11 | Definitions are validated at save time: expressions parse and type-check, all referenced variables exist in the registry, comparison literal types match declared variable types, and there are no cycles between referenced formulas. |
| FR-12 | A formula may reference other formulas by ID; references are resolved in dependency order. |
| FR-13 | Evaluation can optionally return a **trace** showing which branches matched and intermediate values. |
| FR-14 | Definitions and master data are managed via CRUD API and editable in the React frontend. |
| FR-15 | Definitions are **versioned**; published versions are immutable. |
| FR-16 | Users must define **variables** before they can be referenced in any formula or condition. A reference to an undefined variable is rejected at save time. |
| FR-17 | A variable has a declared data type: `string`, `float`, or `array_string` (array of strings). |
| FR-18 | A variable may be an **enumeration**: a fixed list of options, each with a `key` (label) and a `value` (used in evaluation). |
| FR-19 | `array_string` variables may be used in conditions **only** through the `IN` and `IS` operators; arithmetic and ordering operators on them are rejected at save time. |
| FR-20 | Each rule (definition) is assigned to a **company** via a `company_id` string field on the rule. There is no foreign-key relationship to a company table; it is a tenancy filter field. |
| FR-21 | A public **External Integration API** (separate from the frontend Configuration API) exposes exactly three endpoints: list rules, get rule detail (formula, required variables, and per-variable enum options), and evaluate. |
| FR-22 | The rule-detail endpoint returns, for each required variable, its type and — if it is an enumeration — its list of `{key, value}` options, so a consuming system can render inputs and map labels to values. |
| FR-23 | A variable may be of type `record_list`: an array of records (objects) with named, typed fields, supplied in the payload. This is the input for accumulation/aggregation. |
| FR-24 | Formulas and conditions support aggregate functions over a `record_list`: `SUM`, `MIN`, `MAX`, `AVERAGE`, and the conditional variants `SUMIFS`, `AVERAGEIFS`, `MINIFS`, `MAXIFS`. `MIN`/`MAX` also act as scalar n-ary functions (e.g. as a cap/floor). |

---

## 5. Non-Functional Requirements

| ID | Requirement |
|---|---|
| NFR-1 | **Performance** — definitions compile once and evaluate many times; per-request evaluation does no parsing. Target p99 evaluation latency < 10 ms for typical definitions (excluding network/DB). |
| NFR-2 | **Safety** — user expressions run in a sandbox with no filesystem, network, or arbitrary side effects, and are guaranteed to terminate (no user-authored loops or recursion). |
| NFR-3 | **Precision** — arithmetic uses a decimal type; no binary floating-point rounding for financial results. |
| NFR-4 | **Scalability** — the evaluation path is stateless and horizontally scalable; all state lives in PostgreSQL + an in-process cache. |
| NFR-5 | **Auditability** — every evaluation can be reproduced from `(definition version, payload)`; versions and changes are retained. |
| NFR-6 | **Extensibility** — new named functions and operators can be registered without changing the data model. |

---

## 6. System Architecture

```
                         ┌─────────────────────────────┐
   React Frontend  ────► │   Configuration API (Go)    │ ──► PostgreSQL
   (rule builder)        │   - CRUD definitions        │      - definitions (JSONB)
                         │   - CRUD master data        │      - case types / variables
                         │   - validate-on-save        │      - versions, dependencies
                         └─────────────────────────────┘
                                       │ (publish → compile cache invalidation)
   Other Systems   ────► ┌─────────────────────────────┐
   (POST /calculate)     │   Evaluation API (Go)       │
                         │   1. load compiled program  │◄── Compiled-program cache
                         │   2. resolve variables       │     (definition version → programs)
                         │   3. walk rule tree          │
                         │   4. evaluate & return value │
                         └─────────────────────────────┘
```

The service splits into two logical responsibilities that may be deployed together or separately:

- **Configuration API** — authoring, validation, versioning, master data. Lower throughput, write-heavy.
- **Evaluation API** — the hot path. Stateless, read-only against published definitions, cache-backed.

### Embedded expression engine
The engine embeds **[`expr-lang/expr`](https://github.com/expr-lang/expr)** for evaluating leaf formulas and individual conditions. It is chosen because it compiles to bytecode (fast repeated evaluation), type-checks against a supplied environment, is sandboxed and termination-guaranteed, and supports custom functions and operator overloading (used here for decimal arithmetic). The engine is an implementation detail behind an internal interface; it can be swapped without changing the data model or API.

---

## 7. Domain Model

The heart of the design is a **recursive rule tree**. A definition's root is a `RuleNode`, which is one of three kinds. Conditional branch bodies are themselves `RuleNode`s, which is what makes nesting recursive and unbounded.

### 7.1 Rule tree (Go sketch)

```go
// RuleNode is a tagged union: exactly one of the kind-specific fields is set,
// selected by Kind. Serialized to/from JSONB.
type RuleNode struct {
    Kind        RuleKind     `json:"kind"` // "formula" | "formula_ref" | "conditional"
    Formula     *FormulaBody `json:"formula,omitempty"`
    FormulaRef  *string      `json:"formulaRef,omitempty"` // references another definition by ID
    Conditional *Conditional `json:"conditional,omitempty"`
}

type FormulaBody struct {
    Expr string `json:"expr"` // raw, e.g. "({var_a} * {var_b} / ({var_c} - {var_d}))^2"
}

type Conditional struct {
    Branches []Branch  `json:"branches"` // evaluated in order; first matching wins
    Else     *RuleNode `json:"else"`     // required: the fall-through body
}

type Branch struct {
    Condition Condition `json:"condition"`
    Body      RuleNode  `json:"body"` // a formula OR another conditional — recursion lives here
}
```

### 7.2 Condition tree (Go sketch)

A `Condition` is also a recursive tagged union: a leaf **comparison** or a **logical group** of child conditions. This directly models `cond_a OR (cond_b AND cond_c)`.

```go
type Condition struct {
    Kind       CondKind       `json:"kind"` // "comparison" | "group"
    Comparison *Comparison    `json:"comparison,omitempty"`
    Group      *LogicalGroup  `json:"group,omitempty"`
}

type Comparison struct {
    Left  Operand `json:"left"`
    Op    string  `json:"op"`   // == != < <= > >= | IN | IS
    Right Operand `json:"right"`
}

type LogicalGroup struct {
    Op       string      `json:"op"`       // "AND" | "OR"
    Children []Condition `json:"children"` // nesting → arbitrary depth
}

// Operand is a variable reference, a single literal, or a literal list.
// A literal list (Lits) is used as the right-hand side of IN / IS against an
// array_string variable. For enum variables, literals/values are the option
// *value* (not the label/key).
type Operand struct {
    Var  *string `json:"var,omitempty"`  // e.g. "var_a"
    Lit  *any    `json:"lit,omitempty"`  // float | string  (single literal)
    Lits *[]any  `json:"lits,omitempty"` // ["a","b"]  (for IN / IS)
}
```

### 7.3 Worked example

> `IF ({var_a} == "premium" OR ({var_b} > 10 AND {var_c} == 1))`
> `THEN ({var_a} * {var_b} / ({var_c} - {var_d}))^2`
> `ELSE IF ({var_e} != "n/a") THEN {var_f} + {var_g}`
> `ELSE 0`

```json
{
  "kind": "conditional",
  "conditional": {
    "branches": [
      {
        "condition": {
          "kind": "group",
          "group": {
            "op": "OR",
            "children": [
              { "kind": "comparison",
                "comparison": { "left": {"var":"var_a"}, "op":"==", "right": {"lit":"premium"} } },
              { "kind": "group",
                "group": {
                  "op": "AND",
                  "children": [
                    { "kind":"comparison",
                      "comparison": { "left": {"var":"var_b"}, "op":">", "right": {"lit":10} } },
                    { "kind":"comparison",
                      "comparison": { "left": {"var":"var_c"}, "op":"==", "right": {"lit":1} } }
                  ]
                } }
            ]
          }
        },
        "body": {
          "kind": "formula",
          "formula": { "expr": "({var_a} * {var_b} / ({var_c} - {var_d}))^2" }
        }
      },
      {
        "condition": {
          "kind": "comparison",
          "comparison": { "left": {"var":"var_e"}, "op":"!=", "right": {"lit":"n/a"} }
        },
        "body": { "kind": "formula", "formula": { "expr": "{var_f} + {var_g}" } }
      }
    ],
    "else": { "kind": "formula", "formula": { "expr": "0" } }
  }
}
```

A branch `body` could equally have been another `"kind": "conditional"`, nesting an `IF` inside an `IF` to any depth (FR-6).

### 7.4 Variable definitions

Variables are **first-class entities defined before any formula or condition references them** (FR-16). A definition's variable registry is the set of variables it may use. Each variable declares a type and, optionally, enum options.

```go
type VariableDef struct {
    Key      string        `json:"key"`      // referenced as {key}
    Name     string        `json:"name"`     // display label
    Type     VarType       `json:"type"`     // "string" | "float" | "array_string" | "record_list"
    Required bool          `json:"required"`
    Default  *any          `json:"default,omitempty"`
    IsEnum   bool          `json:"isEnum"`
    Options  []EnumOption  `json:"options,omitempty"` // present when IsEnum
    Fields   []RecordField `json:"fields,omitempty"`  // present when Type == "record_list"
}

type EnumOption struct {
    Key   string `json:"key"`   // human label shown in UIs, e.g. "Premium tier"
    Value any    `json:"value"` // value used in evaluation, e.g. "premium" or 1
}

// RecordField declares one field of each record in a record_list, so aggregate
// expressions over the collection can be type-checked at save time.
type RecordField struct {
    Key  string  `json:"key"`  // referenced inside aggregates as #.key
    Type VarType `json:"type"` // "string" | "float"
}
```

Rules governing variable usage (enforced at save time):

| Variable type | Valid operators in conditions | Notes |
|---|---|---|
| `string` | `==`, `!=` | Usable in formulas only inside conditions, not arithmetic. |
| `float` | `==`, `!=`, `<`, `<=`, `>`, `>=` | Usable in arithmetic formulas. |
| `array_string` | `IN`, `IS` **only** | Never valid in arithmetic; ordering/equality operators rejected. |
| `record_list` | (none directly) | Used only as the first argument of an aggregate function (§8.4); never used as a bare operand. |

**Enum values vs. keys.** The `key` is a label for humans (frontend dropdowns, the external rule-detail endpoint). The `value` is what flows into evaluation. When a comparison references an enum variable, the condition's literal operand must be one of that variable's option **values** — validated at save time. Consuming systems send the **value** in the evaluate payload; as a convenience the evaluate endpoint may also accept an option `key` and resolve it to its `value` server-side (see §10).

---

## 8. Expression Language

### 8.1 Variable placeholders
Variables are written `{var_name}` where `var_name` matches `[A-Za-z_][A-Za-z0-9_]*`. At compile time placeholders are normalized to indexed access into a single `vars` map so that the dynamic, per-definition variable set needs no compile-time struct:

```
{var_a}  →  vars["var_a"]
```

### 8.2 Operators
| Category | Operators |
|---|---|
| Arithmetic (numeric vars only) | `+`, `-`, `*`, `/`, `^` (exponent), unary `-` |
| Grouping | `( )` |
| Comparison (conditions only) | `==`, `!=`, `<`, `<=`, `>`, `>=` |
| Membership — `array_string` only | `IN`, `IS` |
| Logical (condition groups only) | `AND` → `&&`, `OR` → `\|\|` |

`^` is normalized to the engine's exponent operator during compilation so the definition does not depend on engine-specific operator semantics.

**`IN` / `IS` semantics** (for `array_string` variables). Both take the array variable on the left and a value or value-list on the right:

- `{var_arr} IN (v1, v2, …)` — true if the array contains **at least one** of the listed values (set intersection is non-empty). Compiles to a membership test over the array.
- `{var_arr} IS (v1, v2, …)` — true if the array contains **all** of the listed values (the listed set is a subset of the array). With a single value, `IS` is "contains exactly this value".

> The precise `IN` vs `IS` distinction (any-of vs all-of) is the proposed default and is flagged for product confirmation in §18.

### 8.3 Types
Variables are one of three declared types: **float**, **string**, or **array_string** (see §7.4). Literals in conditions may be float or string. Type rules:

- **float** — valid in arithmetic formulas and in all comparison operators.
- **string** — valid in `==` / `!=` comparisons only; never in arithmetic or ordering.
- **array_string** — valid only with `IN` / `IS`; never in arithmetic, ordering, or `==`.

Enum variables carry the type of their option values (string or float) and additionally constrain comparison literals to the declared option set. A variable whose value can be *either* string or float depending on case type is declared with its expected type in the registry; the validator checks that each comparison literal is type-compatible with — and, for enums, a member of — the declared variable.

### 8.4 Aggregate functions (over `record_list`)

Aggregates operate over a `record_list` variable and return a single number, so their result can be used anywhere a number is expected — inside a formula, as a cap/floor, or inside a condition. Record fields are referenced as `#.field` within the value and criteria expressions (the `#` is the current record, matching the engine's predicate convention).

| Function | Signature | Meaning | Compiles to (engine) |
|---|---|---|---|
| `SUM` | `SUM({coll}, <valueExpr>)` | Sum of `valueExpr` over all records | `sum(coll, valueExpr)` |
| `AVERAGE` | `AVERAGE({coll}, <valueExpr>)` | Mean of `valueExpr` | `mean(coll, valueExpr)` |
| `MIN` | `MIN({coll}, <valueExpr>)` *or* `MIN(a, b, …)` | Minimum over records, **or** scalar minimum | `min(...)` |
| `MAX` | `MAX({coll}, <valueExpr>)` *or* `MAX(a, b, …)` | Maximum over records, **or** scalar maximum | `max(...)` |
| `SUMIFS` | `SUMIFS({coll}, <valueExpr>, <criteriaExpr>)` | Sum of `valueExpr` over records where `criteriaExpr` is true | `sum(filter(coll, criteriaExpr), valueExpr)` |
| `AVERAGEIFS` | `AVERAGEIFS({coll}, <valueExpr>, <criteriaExpr>)` | Mean of matching records | `mean(filter(coll, criteriaExpr), valueExpr)` |
| `MINIFS` | `MINIFS({coll}, <valueExpr>, <criteriaExpr>)` | Minimum of matching records | `min(filter(coll, criteriaExpr), valueExpr)` |
| `MAXIFS` | `MAXIFS({coll}, <valueExpr>, <criteriaExpr>)` | Maximum of matching records | `max(filter(coll, criteriaExpr), valueExpr)` |

- `valueExpr` is an arithmetic expression over record fields, e.g. `#.qty * #.unit_price` or just `#.amount`.
- `criteriaExpr` is a boolean expression over record fields and may combine conditions with `AND`/`OR`, e.g. `#.status == "approved" AND #.category == "travel"`.
- Aggregates may be nested inside conditionals and combined with scalars: e.g. `MIN(SUMIFS({expenses}, #.amount, #.status == "approved"), 2500)` caps a reimbursable total at 2500.
- **Empty match set:** `SUM`/`SUMIFS` over zero matching records returns `0`; `AVERAGE`/`MIN`/`MAX` (and their `*IFS` variants) over zero records have no defined value — the engine returns a `422` evaluation error (or a configured default). This is flagged in §18.

At save time, aggregate value/criteria expressions are type-checked against the `record_list`'s declared `Fields`, so a reference to an unknown field or a type-mismatched comparison is rejected before runtime.

---

## 9. Compilation & Validation (config-time)

Validation runs whenever a definition is saved or published. A save that fails validation is rejected with structured, field-level errors. Steps:

1. **Normalize** — replace `{var}` placeholders with `vars["var"]`; replace `^` with the exponent operator; capture the set of referenced variable names.
2. **Compile** — for each leaf formula, compile a numeric (decimal) program; for each condition, compile down to a boolean expression and compile that. A parse/type error fails validation with the offending node's path.
3. **Reference check** — every referenced variable must exist in the definition's variable registry (variables are defined first, FR-16); every `formulaRef` must resolve to an existing published definition.
4. **Type & operator check** — operators must be valid for the operand's declared type: arithmetic only on `float`; ordering only on `float`; `IN`/`IS` only on `array_string`; `array_string` never in arithmetic. Comparison literals must be type-compatible with the variable, and for enum variables must be a member of the declared option **values**.
5. **Cycle check** — build the directed graph of `formulaRef` edges, topologically sort, and reject cycles. The topological order is stored for use at evaluation time.
6. **Persist** — store the original (editable) tree, the normalized/compiled-ready form, and extracted metadata (referenced variables, dependency edges).

### Condition → boolean expression
A `Condition` tree compiles to a single boolean expression string:

- `comparison` → `vars["left"] <op> <literal-or-vars["right"]>`
- `group` with `op = AND` → `( child1 && child2 && … )`
- `group` with `op = OR` → `( child1 || child2 || … )`

The example in §7.3 compiles to:
```
(vars["var_a"] == "premium") || ((vars["var_b"] > 10) && (vars["var_c"] == 1))
```

---

## 10. Variable Resolution (request-time)

Resolution builds the `vars` map for a single evaluation by merging sources in increasing precedence:

1. **Defaults** declared in the variable registry.
2. **Case-type values** — if the payload selects a `caseType`, load its key:value set from master data.
3. **Explicit payload variables** — override the above.

```go
func resolve(reg VariableRegistry, caseType *string, payload map[string]any) (map[string]any, error) {
    vars := reg.Defaults()                       // 1
    if caseType != nil {
        for k, v := range masterData.Values(*caseType) { vars[k] = v } // 2
    }
    for k, v := range payload { vars[k] = v }    // 3
    return reg.CoerceAndCheck(vars)              // type coercion + required-field check
}
```

**Missing variables:** a variable that is `required` and unresolved fails the request with a 422 listing the missing keys. Optional variables fall back to their declared default.

**Type coercion:** values are coerced to their declared registry type (e.g. numeric strings from master data → decimal; comma/JSON lists → `array_string`). Coercion failures are reported per variable.

**Enum resolution:** for an enum variable, the payload normally supplies the option **value**. If a supplied input matches an option **key** rather than a value, it is resolved to that option's value before evaluation; an input matching neither key nor value is a 422 error.

---

## 11. Evaluation

Evaluation walks the rule tree. Conditions are evaluated in branch order; the first matching branch's body is evaluated; if none match, the `else` body is evaluated. Bodies that are nested conditionals recurse.

```go
func (e *Engine) eval(node *RuleNode, env Env, tr *Trace) (decimal.Decimal, error) {
    switch node.Kind {
    case KindFormula:
        return e.runFormula(node.id, env) // compiled program; decimal result
    case KindFormulaRef:
        return e.eval(e.resolve(*node.FormulaRef), env, tr)
    case KindConditional:
        for i, b := range node.Conditional.Branches {
            ok, err := e.runCondition(b.condID, env) // compiled boolean program
            if err != nil { return zero, err }
            tr.record(node.path, i, ok)
            if ok {
                return e.eval(&b.Body, env, tr)       // recurse — may be another conditional
            }
        }
        return e.eval(node.Conditional.Else, env, tr)
    }
    return zero, fmt.Errorf("unknown node kind")
}
```

### Error handling at runtime
- **Division by zero** (e.g. `{var_c} - {var_d} == 0` in a denominator) and other arithmetic faults are caught and returned as a structured `422` error referencing the failing node path, never a panic.
- All engine `Run` calls are wrapped; engine panics are recovered and converted to errors.

### Trace
When `trace=true`, the response includes, for each visited conditional, which branch index matched (or `else`), the boolean outcome of each evaluated condition, and the final formula and value. This is the primary debugging tool for "why did this definition return X".

---

## 12. Precision (decimal arithmetic)

Native binary floating point is unacceptable for financial results (`/` and `^` in particular). Variable values are carried as a decimal type (`shopspring/decimal` or equivalent), and the engine's arithmetic operators are **overloaded** onto the decimal type so that authored formulas remain readable:

```go
program, err := expr.Compile(normalized,
    expr.Env(env),                 // vars are decimal.Decimal
    expr.Operator("+", "addDec"),
    expr.Operator("-", "subDec"),
    expr.Operator("*", "mulDec"),
    expr.Operator("/", "divDec"),
    expr.Operator("^", "powDec"),  // exponent
)
```

Rounding mode and scale are configurable per definition (e.g. round half-up to 2 dp for currency). `divDec` enforces a maximum scale to keep results bounded.

---

## 13. Persistence (PostgreSQL)

The recursive rule tree is stored as **JSONB** rather than decomposed into rows — the tree is always read and written as a whole, and relational decomposition of a recursive structure adds complexity with no query benefit. Metadata needed for querying and validation (referenced variables, dependency edges, status) is denormalized into columns.

```sql
-- A logical definition (rule), independent of version.
CREATE TABLE definition (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id  TEXT NOT NULL,               -- tenancy field; NOT a foreign key (FR-20)
    key         TEXT NOT NULL,
    name        TEXT NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (company_id, key)                  -- key is unique within a company
);
CREATE INDEX idx_definition_company ON definition (company_id);

-- Immutable, versioned content.
CREATE TABLE definition_version (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    definition_id   UUID NOT NULL REFERENCES definition(id),
    version         INT  NOT NULL,
    status          TEXT NOT NULL,           -- 'draft' | 'published' | 'archived'
    rule_tree       JSONB NOT NULL,          -- the RuleNode root (editable source of truth)
    referenced_vars TEXT[] NOT NULL,         -- extracted at validation
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (definition_id, version)
);

-- DAG edges for formula-to-formula references (cycle detection / ordering).
CREATE TABLE definition_dependency (
    version_id          UUID NOT NULL REFERENCES definition_version(id),
    depends_on_def_id   UUID NOT NULL REFERENCES definition(id),
    PRIMARY KEY (version_id, depends_on_def_id)
);

-- Variables are defined before being referenced (FR-16). Company-scoped so they
-- can be reused across that company's definitions.
CREATE TABLE variable (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id   TEXT NOT NULL,              -- tenancy field; not a foreign key
    key          TEXT NOT NULL,              -- referenced as {key}
    name         TEXT NOT NULL,              -- display label
    value_type   TEXT NOT NULL,              -- 'string' | 'float' | 'array_string' | 'record_list'
    required     BOOLEAN NOT NULL DEFAULT true,
    default_value JSONB,                     -- nullable
    is_enum      BOOLEAN NOT NULL DEFAULT false,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (company_id, key)
);

-- Declared field schema for record_list variables. One row per field; variables
-- of any other type have zero rows here. Aggregates over a record_list type-check
-- their #.field references against this table.
CREATE TABLE variable_record_field (
    variable_id  UUID NOT NULL REFERENCES variable(id) ON DELETE CASCADE,
    field_key    TEXT NOT NULL,              -- referenced inside aggregates as #.field_key
    field_type   TEXT NOT NULL,              -- 'string' | 'float'
    sort_order   INT  NOT NULL DEFAULT 0,
    PRIMARY KEY (variable_id, field_key)
);

-- Enum options: each has a key (label) and a value (used in evaluation). FR-18.
CREATE TABLE variable_option (
    variable_id  UUID NOT NULL REFERENCES variable(id) ON DELETE CASCADE,
    option_key   TEXT NOT NULL,              -- human label, e.g. "Premium tier"
    option_value JSONB NOT NULL,             -- evaluation value, e.g. "premium" or 1
    sort_order   INT  NOT NULL DEFAULT 0,
    PRIMARY KEY (variable_id, option_key)
);

-- Which variables a given definition version references (validation + discovery).
CREATE TABLE definition_variable (
    version_id   UUID NOT NULL REFERENCES definition_version(id),
    variable_id  UUID NOT NULL REFERENCES variable(id),
    PRIMARY KEY (version_id, variable_id)
);

-- Master data: dropdown of case types.
CREATE TABLE case_type (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    key         TEXT NOT NULL UNIQUE,
    name        TEXT NOT NULL
);

-- Each case type supplies a set of typed key:value pairs.
CREATE TABLE case_type_value (
    case_type_id  UUID NOT NULL REFERENCES case_type(id),
    var_key       TEXT NOT NULL,
    value_type    TEXT NOT NULL,             -- 'float' | 'string' | 'bool'
    value         JSONB NOT NULL,            -- typed payload
    PRIMARY KEY (case_type_id, var_key)
);
```

Published versions are immutable; editing produces a new draft version. The evaluation path reads only `published` versions.

---

## 14. API Design

All endpoints are JSON over HTTPS under `/v1`. There are two surfaces: the **Configuration API** (internal, used by the React client) and the **External Integration API** (public, used by other systems). Both scope every request to a `company_id`, derived from the authenticated caller.

### 14.1 Configuration API (internal / frontend client)

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/v1/variables` | Define a variable (type, required, enum options). Must exist before use. |
| `GET` | `/v1/variables` | List the company's variables. |
| `PUT` | `/v1/variables/{id}` | Update a variable / its enum options. |
| `POST` | `/v1/definitions` | Create a definition (first draft). |
| `GET` | `/v1/definitions/{id}` | Fetch a definition + versions. |
| `PUT` | `/v1/definitions/{id}/draft` | Update the working draft tree. |
| `POST` | `/v1/definitions/{id}/validate` | Validate without saving; returns errors. |
| `POST` | `/v1/definitions/{id}/publish` | Validate + publish a new immutable version. |
| `POST` | `/v1/case-types` / `GET/PUT/DELETE …` | Master-data CRUD. |

**Validation response (example):**
```json
{
  "valid": false,
  "errors": [
    { "path": "conditional.branches[0].condition.group.children[1]",
      "code": "UNKNOWN_VARIABLE", "message": "variable 'var_x' not in registry" },
    { "path": "conditional.branches[0].body.formula",
      "code": "TYPE_ERROR", "message": "cannot compare string variable 'var_a' with '>'" }
  ]
}
```

### 14.2 External Integration API (public)

This is the only surface other systems use. It is authenticated per consuming system, and every request is implicitly scoped to that caller's `company_id` — a caller can only see and evaluate its own company's rules. It exposes exactly three endpoints (FR-21).

#### (1) List rules
```
GET /v1/integration/rules
```
Returns the company's published rules, for discovery.
```json
{
  "rules": [
    { "key": "premium_pricing", "name": "Premium Pricing", "version": 7 },
    { "key": "shipping_fee",    "name": "Shipping Fee",    "version": 3 }
  ]
}
```

#### (2) Get rule detail
```
GET /v1/integration/rules/{key}
```
Returns the formula(s), the variables the caller must supply, and — for enum variables — the list of `{key, value}` options so the caller can render inputs and map labels to values (FR-22).
```json
{
  "key": "premium_pricing",
  "name": "Premium Pricing",
  "version": 7,
  "formula": "({var_a} * {var_b} / ({var_c} - {var_d}))^2",
  "variables": [
    { "key": "var_a", "name": "Tier", "type": "string", "required": true,
      "isEnum": true,
      "options": [
        { "key": "Premium tier", "value": "premium" },
        { "key": "Standard tier", "value": "standard" }
      ] },
    { "key": "var_b", "name": "Quantity", "type": "float", "required": true, "isEnum": false },
    { "key": "var_tags", "name": "Tags", "type": "array_string", "required": false, "isEnum": false }
  ]
}
```
For a conditional definition, `formula` is replaced by (or accompanied by) the rule structure; the `variables` list is the union of all variables referenced anywhere in the tree.

#### (3) Evaluate
```
POST /v1/integration/rules/{key}/evaluate
```
**Request:**
```json
{
  "caseType": "CASE_A",                       // optional
  "variables": {
    "var_a": "premium",                       // enum value (or its option key — resolved server-side)
    "var_b": 5,
    "var_d": 3,
    "var_tags": ["gold", "vip"]               // array_string
  },
  "trace": true                               // optional
}
```
**Response:**
```json
{
  "value": "404.00",
  "ruleVersion": 7,
  "trace": {
    "matchedBranch": 0,
    "conditions": [{ "path": "...children[0]", "result": true }],
    "formula": "({var_a} * {var_b} / ({var_c} - {var_d}))^2",
    "resolvedVars": { "var_a": "premium", "var_b": "5", "...": "..." }
  }
}
```

`value` is returned as a string to preserve decimal precision across JSON. Evaluation always targets the latest **published** version of the rule (callers never see drafts). Internally this reuses the evaluation pipeline (§10–§11); the internal `POST /v1/calculate` may exist for the authoring client's preview but is not part of the public surface.

**Error codes:** `400` malformed request · `401/403` auth / company mismatch · `404` unknown rule · `422` resolution or evaluation error (missing variable, type/operator mismatch, value not in enum, division by zero) with a structured `errors` array · `500` unexpected.

---

## 15. Frontend (React)

The frontend is the authoring surface; it never evaluates — it builds the rule tree and calls the validation/publish APIs.

- **Rule builder** — a recursive component that renders a `RuleNode`. A conditional renders its ordered branches with an "add branch" / "add else-if" affordance; each branch body offers a toggle between **Formula** and **Nested condition**, the latter rendering another rule-builder instance (recursion in the UI mirrors recursion in the model).
- **Condition builder** — a recursive group component supporting `AND`/`OR` toggles and nested groups, matching `LogicalGroup`/`Comparison`. Operands are variable pickers (populated from the variable registry) or literal inputs typed per the variable's declared type.
- **Formula editor** — a text input for the arithmetic expression with inline validation (debounced call to `/validate`), surfacing parse/type/unknown-variable errors against node paths.
- **Master data management** — CRUD for case types and their typed key:value sets.
- **Validation feedback** — errors returned by the API are mapped onto the corresponding tree node by `path`.

---

## 16. Caching & Performance

- On publish, the definition's leaf formulas and conditions are compiled and the compiled programs are cached in-process, keyed by `(definitionId, version)`. The dependency topological order is cached alongside.
- The evaluation path performs no parsing or compilation — only map merges and bytecode execution.
- Publishing invalidates/loads the relevant cache entry; published versions being immutable makes cache invalidation trivial (entries never change, only get added).
- The evaluation service is stateless and horizontally scalable; the cache is rebuilt lazily on first use after a deploy or scale-up.

---

## 17. Security

- All user expressions execute in the embedded engine's sandbox: no filesystem, network, or arbitrary side effects, and guaranteed termination (no user loops/recursion).
- Formula-to-formula reference depth and total rule-tree node count are bounded per definition to prevent pathological structures.
- Input payloads are validated against the variable registry before evaluation; unknown payload keys are ignored (or rejected, configurable).
- AuthN/AuthZ on configuration endpoints (authoring is privileged); external integration endpoints are authenticated per consuming system.
- **Tenancy isolation:** every query on the external and configuration surfaces is filtered by the caller's `company_id`. Because `company_id` is a plain field (no FK), this filter must be applied centrally (e.g. enforced in the data-access layer or via row-level security) so a caller can never read or evaluate another company's rules.

---

## 18. Open Questions

1. **Free-text authoring** — is the `IF/THEN/ELSE` ever entered as raw text, or always built via the structured UI? This spec assumes structured authoring; supporting free text would require an additional text→tree parser (translating to nested conditions/ternaries).
2. **Cross-definition versioning** — when definition A references definition B, does A pin a specific version of B or always track B's latest published? (Recommended: pin, for reproducibility.)
3. **Numeric policy** — default rounding mode/scale, and behaviour on overflow or very large exponents.
4. **Bulk evaluation** — is a batch `/calculate` endpoint needed for high-volume consumers?
5. **List/array variables & aggregate functions** (`sum`, `min`, `max` over a set) — in scope now or later?
6. **`IN` vs `IS` semantics** — confirm the proposed default (`IN` = contains any-of, `IS` = contains all-of / single-value exact). Adjust if the intended meanings differ.
7. **Enum input on evaluate** — confirm that callers send the option **value**, with server-side key→value resolution as a convenience. Should an ambiguous input (a string that is both a valid key and a valid value of the same enum) prefer key or value?
8. **Variable scope** — variables are modeled as company-scoped and reusable across that company's rules. Confirm this rather than per-definition variables.
9. **Empty aggregate sets** — confirm behaviour when `AVERAGEIFS`/`MINIFS`/`MAXIFS` match zero records: `422` error (proposed) vs. a configured default (e.g. `0`).
10. **`record_list` payload shape** — confirm records arrive as a JSON array of flat objects in the evaluate payload, and whether record fields are limited to `string`/`float` or may include decimals.

---

## Appendix A — End-to-end flow

```
Author (React)            Config API (Go)              PostgreSQL
  | build rule tree          |                             |
  |── PUT /draft ───────────►| store draft tree (JSONB)────►|
  |── POST /validate ───────►| normalize + compile + checks |
  |◄── errors/ok ────────────|                              |
  |── POST /publish ────────►| validate, write version,─────►|
  |                          | compile → cache              |
Consumer                  Eval API (Go)
  |── POST /calculate ──────►| load compiled (cache/DB)      |
  |                          | resolve vars (master+payload) |
  |                          | walk rule tree (recurse)      |
  |◄── { value, trace } ─────|                               |
```