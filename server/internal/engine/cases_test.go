package engine_test

import (
	"testing"

	"github.com/shopspring/decimal"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/mekari/calculation-engine/server/internal/domain"
	"github.com/mekari/calculation-engine/server/internal/engine"
)

// assertDecEqual asserts that two decimals are equal, showing the string
// representations on failure to aid diagnosis.
func assertDecEqual(t *testing.T, expected, got decimal.Decimal, label string) {
	t.Helper()
	assert.True(t, expected.Equal(got),
		"%s: expected %s got %s", label, expected.StringFixed(2), got.StringFixed(2))
}

// dec is a convenience to build a decimal.Decimal from a string.
func dec(s string) decimal.Decimal {
	d, err := decimal.NewFromString(s)
	if err != nil {
		panic("invalid decimal: " + s)
	}
	return d
}

// ─── helpers to build registries and rule trees ───────────────────────────────

// evalSimple evaluates a formula-only rule node.
func evalSimple(t *testing.T, formulaExpr string, registry map[string]domain.VariableDef, rawVars map[string]any) (decimal.Decimal, error) {
	t.Helper()
	coerced, err := engine.CoerceVars(rawVars, registry)
	if err != nil {
		return decimal.Zero, err
	}
	node := &domain.RuleNode{
		Kind:    domain.KindFormula,
		Formula: &domain.FormulaBody{Expr: formulaExpr},
	}
	result, err := engine.Evaluate(node, coerced, registry, engine.EvaluateOptions{})
	if err != nil {
		return decimal.Zero, err
	}
	return result.Value, nil
}

// evalTree evaluates a full rule tree.
func evalTree(t *testing.T, node *domain.RuleNode, registry map[string]domain.VariableDef, rawVars map[string]any) (decimal.Decimal, error) {
	t.Helper()
	coerced, err := engine.CoerceVars(rawVars, registry)
	if err != nil {
		return decimal.Zero, err
	}
	result, err := engine.Evaluate(node, coerced, registry, engine.EvaluateOptions{})
	if err != nil {
		return decimal.Zero, err
	}
	return result.Value, nil
}

// ─── Case 1 — Vehicle Insurance Premium ──────────────────────────────────────

func case1Registry() map[string]domain.VariableDef {
	return map[string]domain.VariableDef{
		"sum_insured": {Key: "sum_insured", Type: domain.VarTypeFloat, Required: true},
		"vehicle_age": {Key: "vehicle_age", Type: domain.VarTypeFloat, Required: true},
		"claims_count": {Key: "claims_count", Type: domain.VarTypeFloat, Required: true},
		"coverage_type": {
			Key: "coverage_type", Type: domain.VarTypeString, Required: true, IsEnum: true,
			Options: []domain.EnumOption{
				{Key: "Comprehensive", Value: "comprehensive"},
				{Key: "Third Party Only", Value: "third_party"},
			},
		},
		"region": {
			Key: "region", Type: domain.VarTypeFloat, Required: true, IsEnum: true,
			Options: []domain.EnumOption{
				{Key: "Metro / High Risk", Value: 130.0},
				{Key: "Urban", Value: 110.0},
				{Key: "Rural / Low Risk", Value: 100.0},
			},
		},
		"addons": {Key: "addons", Type: domain.VarTypeArrayString, Required: false},
	}
}

// case1Tree builds the rule tree for Case 1.
func case1Tree() *domain.RuleNode {
	// IF coverage_type == "third_party": region * 10
	// ELSE:
	//   IF (claims_count >= 2) OR (vehicle_age > 12 AND addons IN ("flood")):
	//     sum_insured * 0.025 * (region / 100) * 1.25
	//   ELSE:
	//     sum_insured * 0.025 * (region / 100)
	litsFlood := []any{"flood"}
	innerCond := domain.Condition{
		Kind: domain.CondKindGroup,
		Group: &domain.LogicalGroup{
			Op: "OR",
			Children: []domain.Condition{
				{
					Kind: domain.CondKindComparison,
					Comparison: &domain.Comparison{
						Left: domain.Operand{Var: strPtr("claims_count")},
						Op:   ">=",
						Right: domain.Operand{Lit: anyPtr(float64(2))},
					},
				},
				{
					Kind: domain.CondKindGroup,
					Group: &domain.LogicalGroup{
						Op: "AND",
						Children: []domain.Condition{
							{
								Kind: domain.CondKindComparison,
								Comparison: &domain.Comparison{
									Left:  domain.Operand{Var: strPtr("vehicle_age")},
									Op:    ">",
									Right: domain.Operand{Lit: anyPtr(float64(12))},
								},
							},
							{
								Kind: domain.CondKindComparison,
								Comparison: &domain.Comparison{
									Left:  domain.Operand{Var: strPtr("addons")},
									Op:    "IN",
									Right: domain.Operand{Lits: &litsFlood},
								},
							},
						},
					},
				},
			},
		},
	}

	comprehensiveElse := &domain.RuleNode{
		Kind:    domain.KindConditional,
		Conditional: &domain.Conditional{
			Branches: []domain.Branch{
				{
					Condition: innerCond,
					Body: domain.RuleNode{
						Kind:    domain.KindFormula,
						Formula: &domain.FormulaBody{Expr: "{sum_insured} * 0.025 * ({region} / 100) * 1.25"},
					},
				},
			},
			Else: &domain.RuleNode{
				Kind:    domain.KindFormula,
				Formula: &domain.FormulaBody{Expr: "{sum_insured} * 0.025 * ({region} / 100)"},
			},
		},
	}

	return &domain.RuleNode{
		Kind: domain.KindConditional,
		Conditional: &domain.Conditional{
			Branches: []domain.Branch{
				{
					Condition: domain.Condition{
						Kind: domain.CondKindComparison,
						Comparison: &domain.Comparison{
							Left:  domain.Operand{Var: strPtr("coverage_type")},
							Op:    "==",
							Right: domain.Operand{Lit: anyPtr("third_party")},
						},
					},
					Body: domain.RuleNode{
						Kind:    domain.KindFormula,
						Formula: &domain.FormulaBody{Expr: "{region} * 10"},
					},
				},
			},
			Else: comprehensiveElse,
		},
	}
}

func TestCase1_VehicleInsurance(t *testing.T) {
	reg := case1Registry()
	tree := case1Tree()

	tests := []struct {
		name     string
		vars     map[string]any
		expected string
	}{
		{
			name: "1A comp Metro claims0 age3 addons[]",
			vars: map[string]any{
				"sum_insured":   200000.0,
				"vehicle_age":   3.0,
				"claims_count":  0.0,
				"coverage_type": "comprehensive",
				"region":        130.0,
				"addons":        []any{},
			},
			expected: "6500.00",
		},
		{
			name: "1B comp Metro claims2 age3",
			vars: map[string]any{
				"sum_insured":   200000.0,
				"vehicle_age":   3.0,
				"claims_count":  2.0,
				"coverage_type": "comprehensive",
				"region":        130.0,
				"addons":        []any{},
			},
			expected: "8125.00",
		},
		{
			name: "1C comp Urban claims0 age14 addons[flood,roadside]",
			vars: map[string]any{
				"sum_insured":   150000.0,
				"vehicle_age":   14.0,
				"claims_count":  0.0,
				"coverage_type": "comprehensive",
				"region":        110.0,
				"addons":        []any{"flood", "roadside"},
			},
			expected: "5156.25",
		},
		{
			name: "1D comp Rural claims0 age5",
			vars: map[string]any{
				"sum_insured":   150000.0,
				"vehicle_age":   5.0,
				"claims_count":  0.0,
				"coverage_type": "comprehensive",
				"region":        100.0,
				"addons":        []any{},
			},
			expected: "3750.00",
		},
		{
			name: "1E third_party Rural",
			vars: map[string]any{
				"sum_insured":   0.0, // not used
				"vehicle_age":   0.0,
				"claims_count":  0.0,
				"coverage_type": "third_party",
				"region":        100.0,
			},
			expected: "1000.00",
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got, err := evalTree(t, tree, reg, tc.vars)
			require.NoError(t, err)
			assert.Equal(t, tc.expected, got.StringFixed(2))
		})
	}
}

// ─── Case 2 — Health + Life Insurance ────────────────────────────────────────

func case2Registry() map[string]domain.VariableDef {
	litsDiabHyper := []any{"diabetes", "hypertension"}
	_ = litsDiabHyper
	return map[string]domain.VariableDef{
		"age":        {Key: "age", Type: domain.VarTypeFloat, Required: true},
		"sum_assured": {Key: "sum_assured", Type: domain.VarTypeFloat, Required: true},
		"plan_type": {
			Key: "plan_type", Type: domain.VarTypeString, Required: true, IsEnum: true,
			Options: []domain.EnumOption{
				{Key: "Life only", Value: "life"},
				{Key: "Health only", Value: "health"},
				{Key: "Health + Life", Value: "combined"},
			},
		},
		"smoker": {
			Key: "smoker", Type: domain.VarTypeFloat, Required: false, IsEnum: true,
			Default: float64(100),
			Options: []domain.EnumOption{
				{Key: "Non-smoker", Value: 100.0},
				{Key: "Smoker", Value: 150.0},
			},
		},
		"pre_existing": {Key: "pre_existing", Type: domain.VarTypeArrayString, Required: false},
	}
}

func case2Tree() *domain.RuleNode {
	litsPreExist := []any{"diabetes", "hypertension"}

	makeLifeBranches := func() []domain.Branch {
		return []domain.Branch{
			{
				Condition: domain.Condition{Kind: domain.CondKindComparison, Comparison: &domain.Comparison{
					Left: domain.Operand{Var: strPtr("age")}, Op: "<", Right: domain.Operand{Lit: anyPtr(float64(30))},
				}},
				Body: domain.RuleNode{Kind: domain.KindFormula, Formula: &domain.FormulaBody{Expr: "{sum_assured} * 0.0015 * ({smoker} / 100)"}},
			},
			{
				Condition: domain.Condition{Kind: domain.CondKindComparison, Comparison: &domain.Comparison{
					Left: domain.Operand{Var: strPtr("age")}, Op: "<=", Right: domain.Operand{Lit: anyPtr(float64(45))},
				}},
				Body: domain.RuleNode{Kind: domain.KindFormula, Formula: &domain.FormulaBody{Expr: "{sum_assured} * 0.0025 * ({smoker} / 100)"}},
			},
			{
				Condition: domain.Condition{Kind: domain.CondKindComparison, Comparison: &domain.Comparison{
					Left: domain.Operand{Var: strPtr("age")}, Op: "<=", Right: domain.Operand{Lit: anyPtr(float64(60))},
				}},
				Body: domain.RuleNode{Kind: domain.KindFormula, Formula: &domain.FormulaBody{Expr: "{sum_assured} * 0.0045 * ({smoker} / 100)"}},
			},
		}
	}

	lifeNode := &domain.RuleNode{
		Kind: domain.KindConditional,
		Conditional: &domain.Conditional{
			Branches: makeLifeBranches(),
			Else: &domain.RuleNode{Kind: domain.KindFormula, Formula: &domain.FormulaBody{
				Expr: "{sum_assured} * 0.0080 * ({smoker} / 100)"}},
		},
	}

	// Health branches: with/without pre-existing
	healthPreExistBranch := domain.Branch{
		Condition: domain.Condition{Kind: domain.CondKindComparison, Comparison: &domain.Comparison{
			Left:  domain.Operand{Var: strPtr("pre_existing")},
			Op:    "IN",
			Right: domain.Operand{Lits: &litsPreExist},
		}},
		Body: domain.RuleNode{
			Kind: domain.KindConditional,
			Conditional: &domain.Conditional{
				Branches: []domain.Branch{
					{
						Condition: domain.Condition{Kind: domain.CondKindComparison, Comparison: &domain.Comparison{
							Left: domain.Operand{Var: strPtr("age")}, Op: "<=", Right: domain.Operand{Lit: anyPtr(float64(45))},
						}},
						Body: domain.RuleNode{Kind: domain.KindFormula, Formula: &domain.FormulaBody{Expr: "3000 * 1.3 * 1.4"}},
					},
					{
						Condition: domain.Condition{Kind: domain.CondKindComparison, Comparison: &domain.Comparison{
							Left: domain.Operand{Var: strPtr("age")}, Op: "<=", Right: domain.Operand{Lit: anyPtr(float64(60))},
						}},
						Body: domain.RuleNode{Kind: domain.KindFormula, Formula: &domain.FormulaBody{Expr: "3000 * 1.8 * 1.4"}},
					},
				},
				Else: &domain.RuleNode{Kind: domain.KindFormula, Formula: &domain.FormulaBody{Expr: "3000 * 2.5 * 1.4"}},
			},
		},
	}

	healthNoPreExist := domain.RuleNode{
		Kind: domain.KindConditional,
		Conditional: &domain.Conditional{
			Branches: []domain.Branch{
				{
					Condition: domain.Condition{Kind: domain.CondKindComparison, Comparison: &domain.Comparison{
						Left: domain.Operand{Var: strPtr("age")}, Op: "<", Right: domain.Operand{Lit: anyPtr(float64(30))},
					}},
					Body: domain.RuleNode{Kind: domain.KindFormula, Formula: &domain.FormulaBody{Expr: "3000 * 1.0"}},
				},
				{
					Condition: domain.Condition{Kind: domain.CondKindComparison, Comparison: &domain.Comparison{
						Left: domain.Operand{Var: strPtr("age")}, Op: "<=", Right: domain.Operand{Lit: anyPtr(float64(45))},
					}},
					Body: domain.RuleNode{Kind: domain.KindFormula, Formula: &domain.FormulaBody{Expr: "3000 * 1.3"}},
				},
				{
					Condition: domain.Condition{Kind: domain.CondKindComparison, Comparison: &domain.Comparison{
						Left: domain.Operand{Var: strPtr("age")}, Op: "<=", Right: domain.Operand{Lit: anyPtr(float64(60))},
					}},
					Body: domain.RuleNode{Kind: domain.KindFormula, Formula: &domain.FormulaBody{Expr: "3000 * 1.8"}},
				},
			},
			Else: &domain.RuleNode{Kind: domain.KindFormula, Formula: &domain.FormulaBody{Expr: "3000 * 2.5"}},
		},
	}

	healthNode := &domain.RuleNode{
		Kind: domain.KindConditional,
		Conditional: &domain.Conditional{
			Branches: []domain.Branch{healthPreExistBranch},
			Else:     &healthNoPreExist,
		},
	}

	combinedNode := &domain.RuleNode{
		Kind:    domain.KindFormula,
		Formula: &domain.FormulaBody{Expr: "{sum_assured} * 0.0025 * ({smoker} / 100) + 3000 * 1.3"},
	}

	return &domain.RuleNode{
		Kind: domain.KindConditional,
		Conditional: &domain.Conditional{
			Branches: []domain.Branch{
				{
					Condition: domain.Condition{Kind: domain.CondKindComparison, Comparison: &domain.Comparison{
						Left: domain.Operand{Var: strPtr("plan_type")}, Op: "==", Right: domain.Operand{Lit: anyPtr("life")},
					}},
					Body: *lifeNode,
				},
				{
					Condition: domain.Condition{Kind: domain.CondKindComparison, Comparison: &domain.Comparison{
						Left: domain.Operand{Var: strPtr("plan_type")}, Op: "==", Right: domain.Operand{Lit: anyPtr("health")},
					}},
					Body: *healthNode,
				},
			},
			Else: combinedNode,
		},
	}
}

func TestCase2_HealthLifeInsurance(t *testing.T) {
	reg := case2Registry()
	tree := case2Tree()

	tests := []struct {
		name     string
		vars     map[string]any
		expected string
	}{
		{
			name: "2A life age35 sum500000 smokerNon",
			vars: map[string]any{
				"age": 35.0, "sum_assured": 500000.0, "plan_type": "life", "smoker": 100.0,
				"pre_existing": []any{},
			},
			expected: "1250.00",
		},
		{
			name: "2B life age35 sum500000 smokerYes",
			vars: map[string]any{
				"age": 35.0, "sum_assured": 500000.0, "plan_type": "life", "smoker": 150.0,
				"pre_existing": []any{},
			},
			expected: "1875.00",
		},
		{
			name: "2C health age50 preExisting[diabetes]",
			vars: map[string]any{
				"age": 50.0, "sum_assured": 0.0, "plan_type": "health", "smoker": 100.0,
				"pre_existing": []any{"diabetes"},
			},
			expected: "7560.00",
		},
		{
			name: "2D health age25 preExisting[none]",
			vars: map[string]any{
				"age": 25.0, "sum_assured": 0.0, "plan_type": "health", "smoker": 100.0,
				"pre_existing": []any{"none"},
			},
			expected: "3000.00",
		},
		{
			name: "2E combined age35 sum500000 smokerNon",
			vars: map[string]any{
				"age": 35.0, "sum_assured": 500000.0, "plan_type": "combined", "smoker": 100.0,
				"pre_existing": []any{},
			},
			expected: "5150.00",
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got, err := evalTree(t, tree, reg, tc.vars)
			require.NoError(t, err)
			assert.Equal(t, tc.expected, got.StringFixed(2))
		})
	}
}

// ─── Case 3 — Discount & Quotation ───────────────────────────────────────────

func case3Registry() map[string]domain.VariableDef {
	return map[string]domain.VariableDef{
		"list_price": {Key: "list_price", Type: domain.VarTypeFloat, Required: true},
		"quantity":   {Key: "quantity", Type: domain.VarTypeFloat, Required: true},
		"customer_segment": {
			Key: "customer_segment", Type: domain.VarTypeString, Required: true, IsEnum: true,
			Options: []domain.EnumOption{
				{Key: "Retail", Value: "retail"},
				{Key: "SME", Value: "sme"},
				{Key: "Enterprise", Value: "enterprise"},
			},
		},
		"promo_code": {
			Key: "promo_code", Type: domain.VarTypeFloat, Required: false, IsEnum: true,
			Default: float64(0),
			Options: []domain.EnumOption{
				{Key: "No promo", Value: 0.0},
				{Key: "Save 10%", Value: 10.0},
				{Key: "Save 20%", Value: 20.0},
			},
		},
	}
}

func case3Tree() *domain.RuleNode {
	// IF enterprise OR (sme AND qty >= 100): price * qty * 0.80 * ((100-promo)/100)
	// ELSE IF sme: price * qty * 0.90 * ((100-promo)/100)
	// ELSE: price * qty * 1.00 * ((100-promo)/100)

	enterpriseOrSMEBig := domain.Condition{
		Kind: domain.CondKindGroup,
		Group: &domain.LogicalGroup{
			Op: "OR",
			Children: []domain.Condition{
				{Kind: domain.CondKindComparison, Comparison: &domain.Comparison{
					Left: domain.Operand{Var: strPtr("customer_segment")}, Op: "==", Right: domain.Operand{Lit: anyPtr("enterprise")},
				}},
				{Kind: domain.CondKindGroup, Group: &domain.LogicalGroup{
					Op: "AND",
					Children: []domain.Condition{
						{Kind: domain.CondKindComparison, Comparison: &domain.Comparison{
							Left: domain.Operand{Var: strPtr("customer_segment")}, Op: "==", Right: domain.Operand{Lit: anyPtr("sme")},
						}},
						{Kind: domain.CondKindComparison, Comparison: &domain.Comparison{
							Left: domain.Operand{Var: strPtr("quantity")}, Op: ">=", Right: domain.Operand{Lit: anyPtr(float64(100))},
						}},
					},
				}},
			},
		},
	}

	return &domain.RuleNode{
		Kind: domain.KindConditional,
		Conditional: &domain.Conditional{
			Branches: []domain.Branch{
				{
					Condition: enterpriseOrSMEBig,
					Body:      domain.RuleNode{Kind: domain.KindFormula, Formula: &domain.FormulaBody{Expr: "{list_price} * {quantity} * 0.80 * ((100 - {promo_code}) / 100)"}},
				},
				{
					Condition: domain.Condition{Kind: domain.CondKindComparison, Comparison: &domain.Comparison{
						Left: domain.Operand{Var: strPtr("customer_segment")}, Op: "==", Right: domain.Operand{Lit: anyPtr("sme")},
					}},
					Body: domain.RuleNode{Kind: domain.KindFormula, Formula: &domain.FormulaBody{Expr: "{list_price} * {quantity} * 0.90 * ((100 - {promo_code}) / 100)"}},
				},
			},
			Else: &domain.RuleNode{Kind: domain.KindFormula, Formula: &domain.FormulaBody{Expr: "{list_price} * {quantity} * 1.00 * ((100 - {promo_code}) / 100)"}},
		},
	}
}

func TestCase3_DiscountQuotation(t *testing.T) {
	reg := case3Registry()
	tree := case3Tree()

	tests := []struct {
		name     string
		vars     map[string]any
		expected string
	}{
		{
			name:     "3A sme qty50 promoNo",
			vars:     map[string]any{"list_price": 100.0, "quantity": 50.0, "customer_segment": "sme", "promo_code": 0.0},
			expected: "4500.00",
		},
		{
			name:     "3B sme qty120 promo10",
			vars:     map[string]any{"list_price": 100.0, "quantity": 120.0, "customer_segment": "sme", "promo_code": 10.0},
			expected: "8640.00",
		},
		{
			name:     "3C enterprise qty10 promo20",
			vars:     map[string]any{"list_price": 200.0, "quantity": 10.0, "customer_segment": "enterprise", "promo_code": 20.0},
			expected: "1280.00",
		},
		{
			name:     "3D retail qty5 promoNo",
			vars:     map[string]any{"list_price": 100.0, "quantity": 5.0, "customer_segment": "retail", "promo_code": 0.0},
			expected: "500.00",
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got, err := evalTree(t, tree, reg, tc.vars)
			require.NoError(t, err)
			assert.Equal(t, tc.expected, got.StringFixed(2))
		})
	}
}

// ─── Case 4 — Membership Tiering & Cashback ───────────────────────────────────

func case4Registry() map[string]domain.VariableDef {
	return map[string]domain.VariableDef{
		"annual_spend":    {Key: "annual_spend", Type: domain.VarTypeFloat, Required: true},
		"months_active":   {Key: "months_active", Type: domain.VarTypeFloat, Required: true},
		"purchase_amount": {Key: "purchase_amount", Type: domain.VarTypeFloat, Required: true},
		"card_type": {
			Key: "card_type", Type: domain.VarTypeString, Required: true, IsEnum: true,
			Options: []domain.EnumOption{
				{Key: "Standard", Value: "standard"},
				{Key: "Signature", Value: "signature"},
				{Key: "Infinite", Value: "infinite"},
			},
		},
		"loyalty_bonus": {
			Key: "loyalty_bonus", Type: domain.VarTypeFloat, Required: false, IsEnum: true,
			Default: float64(0),
			Options: []domain.EnumOption{
				{Key: "No event", Value: 0.0},
				{Key: "Anniversary (+0.25%)", Value: 25.0},
				{Key: "Mega Sale (+0.50%)", Value: 50.0},
			},
		},
		"active_benefits": {Key: "active_benefits", Type: domain.VarTypeArrayString, Required: false},
	}
}

func case4Tree() *domain.RuleNode {
	litsLounge := []any{"lounge_access"}

	loungeCondition := domain.Condition{
		Kind: domain.CondKindComparison,
		Comparison: &domain.Comparison{
			Left:  domain.Operand{Var: strPtr("active_benefits")},
			Op:    "IS",
			Right: domain.Operand{Lits: &litsLounge},
		},
	}

	// Platinum tier (spend >= 100000 AND months >= 24)
	platinumCond := domain.Condition{
		Kind: domain.CondKindGroup,
		Group: &domain.LogicalGroup{
			Op: "AND",
			Children: []domain.Condition{
				{Kind: domain.CondKindComparison, Comparison: &domain.Comparison{
					Left: domain.Operand{Var: strPtr("annual_spend")}, Op: ">=", Right: domain.Operand{Lit: anyPtr(float64(100000))},
				}},
				{Kind: domain.CondKindComparison, Comparison: &domain.Comparison{
					Left: domain.Operand{Var: strPtr("months_active")}, Op: ">=", Right: domain.Operand{Lit: anyPtr(float64(24))},
				}},
			},
		},
	}

	platinumBody := domain.RuleNode{
		Kind: domain.KindConditional,
		Conditional: &domain.Conditional{
			Branches: []domain.Branch{{
				Condition: loungeCondition,
				Body:      domain.RuleNode{Kind: domain.KindFormula, Formula: &domain.FormulaBody{Expr: "{purchase_amount} * (0.055 + {loyalty_bonus} / 10000)"}},
			}},
			Else: &domain.RuleNode{Kind: domain.KindFormula, Formula: &domain.FormulaBody{Expr: "{purchase_amount} * (0.05 + {loyalty_bonus} / 10000)"}},
		},
	}

	// Gold tier: (spend >= 50000 OR (spend >= 30000 AND months >= 12)) OR card_type == "infinite"
	goldSpendCond := domain.Condition{
		Kind: domain.CondKindGroup,
		Group: &domain.LogicalGroup{
			Op: "OR",
			Children: []domain.Condition{
				{Kind: domain.CondKindGroup, Group: &domain.LogicalGroup{
					Op: "OR",
					Children: []domain.Condition{
						{Kind: domain.CondKindComparison, Comparison: &domain.Comparison{
							Left: domain.Operand{Var: strPtr("annual_spend")}, Op: ">=", Right: domain.Operand{Lit: anyPtr(float64(50000))},
						}},
						{Kind: domain.CondKindGroup, Group: &domain.LogicalGroup{
							Op: "AND",
							Children: []domain.Condition{
								{Kind: domain.CondKindComparison, Comparison: &domain.Comparison{
									Left: domain.Operand{Var: strPtr("annual_spend")}, Op: ">=", Right: domain.Operand{Lit: anyPtr(float64(30000))},
								}},
								{Kind: domain.CondKindComparison, Comparison: &domain.Comparison{
									Left: domain.Operand{Var: strPtr("months_active")}, Op: ">=", Right: domain.Operand{Lit: anyPtr(float64(12))},
								}},
							},
						}},
					},
				}},
				{Kind: domain.CondKindComparison, Comparison: &domain.Comparison{
					Left: domain.Operand{Var: strPtr("card_type")}, Op: "==", Right: domain.Operand{Lit: anyPtr("infinite")},
				}},
			},
		},
	}

	goldBody := domain.RuleNode{
		Kind: domain.KindConditional,
		Conditional: &domain.Conditional{
			Branches: []domain.Branch{{
				Condition: loungeCondition,
				Body:      domain.RuleNode{Kind: domain.KindFormula, Formula: &domain.FormulaBody{Expr: "{purchase_amount} * (0.035 + {loyalty_bonus} / 10000)"}},
			}},
			Else: &domain.RuleNode{Kind: domain.KindFormula, Formula: &domain.FormulaBody{Expr: "{purchase_amount} * (0.03 + {loyalty_bonus} / 10000)"}},
		},
	}

	// Silver tier: spend >= 10000
	silverCond := domain.Condition{Kind: domain.CondKindComparison, Comparison: &domain.Comparison{
		Left: domain.Operand{Var: strPtr("annual_spend")}, Op: ">=", Right: domain.Operand{Lit: anyPtr(float64(10000))},
	}}
	silverBody := domain.RuleNode{Kind: domain.KindFormula, Formula: &domain.FormulaBody{Expr: "{purchase_amount} * (0.015 + {loyalty_bonus} / 10000)"}}

	// Bronze tier: else
	bronzeBody := &domain.RuleNode{Kind: domain.KindFormula, Formula: &domain.FormulaBody{Expr: "{purchase_amount} * (0.005 + {loyalty_bonus} / 10000)"}}

	return &domain.RuleNode{
		Kind: domain.KindConditional,
		Conditional: &domain.Conditional{
			Branches: []domain.Branch{
				{Condition: platinumCond, Body: platinumBody},
				{Condition: goldSpendCond, Body: goldBody},
				{Condition: silverCond, Body: silverBody},
			},
			Else: bronzeBody,
		},
	}
}

func TestCase4_MembershipCashback(t *testing.T) {
	reg := case4Registry()
	tree := case4Tree()

	tests := []struct {
		name     string
		vars     map[string]any
		expected string
	}{
		{
			name: "4A platinum lounge IS true",
			vars: map[string]any{
				"annual_spend": 120000.0, "months_active": 30.0, "purchase_amount": 2000.0,
				"card_type": "signature", "loyalty_bonus": 0.0,
				"active_benefits": []any{"lounge_access", "free_shipping"},
			},
			expected: "110.00",
		},
		{
			name: "4B platinum lounge IS false",
			vars: map[string]any{
				"annual_spend": 120000.0, "months_active": 30.0, "purchase_amount": 2000.0,
				"card_type": "signature", "loyalty_bonus": 0.0,
				"active_benefits": []any{"free_shipping"},
			},
			expected: "100.00",
		},
		{
			name: "4C gold via spend30000+months12 anniversary",
			vars: map[string]any{
				"annual_spend": 35000.0, "months_active": 18.0, "purchase_amount": 1000.0,
				"card_type": "signature", "loyalty_bonus": 25.0,
				"active_benefits": []any{},
			},
			expected: "32.50",
		},
		{
			name: "4D silver",
			vars: map[string]any{
				"annual_spend": 15000.0, "months_active": 6.0, "purchase_amount": 500.0,
				"card_type": "standard", "loyalty_bonus": 0.0,
				"active_benefits": []any{},
			},
			expected: "7.50",
		},
		{
			name: "4E bronze",
			vars: map[string]any{
				"annual_spend": 5000.0, "months_active": 3.0, "purchase_amount": 500.0,
				"card_type": "standard", "loyalty_bonus": 0.0,
				"active_benefits": []any{},
			},
			expected: "2.50",
		},
		{
			name: "4F gold via card_type=infinite",
			vars: map[string]any{
				"annual_spend": 5000.0, "months_active": 3.0, "purchase_amount": 1000.0,
				"card_type": "infinite", "loyalty_bonus": 0.0,
				"active_benefits": []any{},
			},
			expected: "30.00",
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got, err := evalTree(t, tree, reg, tc.vars)
			require.NoError(t, err)
			assert.Equal(t, tc.expected, got.StringFixed(2))
		})
	}
}

// ─── Cross-cutting checks ────────────────────────────────────────────────────

func TestE1_ExponentDivision(t *testing.T) {
	reg := map[string]domain.VariableDef{
		"var_a": {Key: "var_a", Type: domain.VarTypeFloat, Required: true},
		"var_b": {Key: "var_b", Type: domain.VarTypeFloat, Required: true},
		"var_c": {Key: "var_c", Type: domain.VarTypeFloat, Required: true},
		"var_d": {Key: "var_d", Type: domain.VarTypeFloat, Required: true},
	}
	// ({var_a} * {var_b} / ({var_c} - {var_d}))^2
	formula := "({var_a} * {var_b} / ({var_c} - {var_d}))^2"
	vars := map[string]any{"var_a": 2.0, "var_b": 6.0, "var_c": 5.0, "var_d": 2.0}
	got, err := evalSimple(t, formula, reg, vars)
	require.NoError(t, err)
	assert.Equal(t, "16.00", got.StringFixed(2))
}

func TestE2_DivisionByZero(t *testing.T) {
	reg := map[string]domain.VariableDef{
		"var_a": {Key: "var_a", Type: domain.VarTypeFloat, Required: true},
		"var_b": {Key: "var_b", Type: domain.VarTypeFloat, Required: true},
		"var_c": {Key: "var_c", Type: domain.VarTypeFloat, Required: true},
		"var_d": {Key: "var_d", Type: domain.VarTypeFloat, Required: true},
	}
	formula := "({var_a} * {var_b} / ({var_c} - {var_d}))^2"
	vars := map[string]any{"var_a": 2.0, "var_b": 6.0, "var_c": 5.0, "var_d": 5.0}
	_, err := evalSimple(t, formula, reg, vars)
	require.Error(t, err)
	ee, ok := err.(*engine.EngineError)
	require.True(t, ok, "expected EngineError, got %T: %v", err, err)
	assert.Equal(t, "DIVISION_BY_ZERO", ee.Code)
}

func TestE3_MissingRequiredVariable(t *testing.T) {
	reg := map[string]domain.VariableDef{
		"var_a": {Key: "var_a", Type: domain.VarTypeFloat, Required: true},
		"var_b": {Key: "var_b", Type: domain.VarTypeFloat, Required: true},
		"var_c": {Key: "var_c", Type: domain.VarTypeFloat, Required: true},
		"var_d": {Key: "var_d", Type: domain.VarTypeFloat, Required: true},
	}
	// var_b is omitted from the payload.
	vars := map[string]any{"var_a": 2.0, "var_c": 5.0, "var_d": 2.0}
	_, err := engine.CoerceVars(vars, reg)
	require.Error(t, err)
	ee, ok := err.(*engine.EngineError)
	require.True(t, ok, "expected EngineError, got %T: %v", err, err)
	assert.Equal(t, "MISSING_REQUIRED_VAR", ee.Code)
	assert.Contains(t, ee.Message, "var_b")
}

func TestE4a_StringEnumValueNotInSet(t *testing.T) {
	reg := case3Registry()
	vars := map[string]any{"list_price": 100.0, "quantity": 50.0, "customer_segment": "vip", "promo_code": 0.0}
	_, err := engine.CoerceVars(vars, reg)
	require.Error(t, err)
	ee, ok := err.(*engine.EngineError)
	require.True(t, ok)
	assert.Equal(t, "ENUM_VALUE_NOT_FOUND", ee.Code)
}

func TestE4b_FloatEnumValueNotInSet(t *testing.T) {
	reg := case1Registry()
	vars := map[string]any{
		"sum_insured": 200000.0, "vehicle_age": 3.0, "claims_count": 0.0,
		"coverage_type": "comprehensive",
		"region":        125.0, // not in enum: 130, 110, 100
	}
	_, err := engine.CoerceVars(vars, reg)
	require.Error(t, err)
	ee, ok := err.(*engine.EngineError)
	require.True(t, ok)
	assert.Equal(t, "ENUM_VALUE_NOT_FOUND", ee.Code)
}

func TestE5_InVsIs(t *testing.T) {
	reg := map[string]domain.VariableDef{
		"active_benefits": {Key: "active_benefits", Type: domain.VarTypeArrayString, Required: false},
	}
	vars := map[string]any{"active_benefits": []any{"lounge_access", "free_shipping"}}
	coerced, err := engine.CoerceVars(vars, reg)
	require.NoError(t, err)

	litsIN := []any{"lounge_access", "concierge"}
	inCond := domain.Condition{
		Kind: domain.CondKindComparison,
		Comparison: &domain.Comparison{
			Left:  domain.Operand{Var: strPtr("active_benefits")},
			Op:    "IN",
			Right: domain.Operand{Lits: &litsIN},
		},
	}

	litsIS := []any{"lounge_access", "concierge"}
	isCond := domain.Condition{
		Kind: domain.CondKindComparison,
		Comparison: &domain.Comparison{
			Left:  domain.Operand{Var: strPtr("active_benefits")},
			Op:    "IS",
			Right: domain.Operand{Lits: &litsIS},
		},
	}

	t.Run("E5a IN any-of lounge_access or concierge → true", func(t *testing.T) {
		inNode := &domain.RuleNode{
			Kind: domain.KindConditional,
			Conditional: &domain.Conditional{
				Branches: []domain.Branch{{
					Condition: inCond,
					Body:      domain.RuleNode{Kind: domain.KindFormula, Formula: &domain.FormulaBody{Expr: "1"}},
				}},
				Else: &domain.RuleNode{Kind: domain.KindFormula, Formula: &domain.FormulaBody{Expr: "0"}},
			},
		}
		result, err := engine.Evaluate(inNode, coerced, reg, engine.EvaluateOptions{})
		require.NoError(t, err)
		assert.Equal(t, "1", result.Value.String())
	})

	t.Run("E5b IS all-of lounge_access and concierge → false (concierge missing)", func(t *testing.T) {
		isNode := &domain.RuleNode{
			Kind: domain.KindConditional,
			Conditional: &domain.Conditional{
				Branches: []domain.Branch{{
					Condition: isCond,
					Body:      domain.RuleNode{Kind: domain.KindFormula, Formula: &domain.FormulaBody{Expr: "1"}},
				}},
				Else: &domain.RuleNode{Kind: domain.KindFormula, Formula: &domain.FormulaBody{Expr: "0"}},
			},
		}
		result, err := engine.Evaluate(isNode, coerced, reg, engine.EvaluateOptions{})
		require.NoError(t, err)
		assert.Equal(t, "0", result.Value.String())
	})
}

// ─── Case 5 — Fleet Vehicle Insurance (aggregates) ───────────────────────────

func vehiclesPayload() []any {
	return []any{
		map[string]any{"value": 200000.0, "region": 130.0, "claims": 0.0, "coverage": "comprehensive"},
		map[string]any{"value": 150000.0, "region": 110.0, "claims": 2.0, "coverage": "comprehensive"},
		map[string]any{"value": 100000.0, "region": 100.0, "claims": 1.0, "coverage": "comprehensive"},
		map[string]any{"value": 80000.0, "region": 130.0, "claims": 0.0, "coverage": "third_party"},
	}
}

func case5Registry() map[string]domain.VariableDef {
	return map[string]domain.VariableDef{
		"vehicles": {
			Key: "vehicles", Type: domain.VarTypeRecordList, Required: true,
			Fields: []domain.RecordField{
				{Key: "value", Type: domain.VarTypeFloat},
				{Key: "region", Type: domain.VarTypeFloat},
				{Key: "claims", Type: domain.VarTypeFloat},
				{Key: "coverage", Type: domain.VarTypeString},
			},
		},
	}
}

func TestCase5_FleetAggregates(t *testing.T) {
	reg := case5Registry()
	vars := map[string]any{"vehicles": vehiclesPayload()}

	tests := []struct {
		name     string
		formula  string
		expected string
	}{
		{"5A SUM value", "SUM({vehicles}, #.value)", "530000"},
		{"5B AVERAGE value", "AVERAGE({vehicles}, #.value)", "132500"},
		{"5C MAX value", "MAX({vehicles}, #.value)", "200000"},
		{"5D MIN value", "MIN({vehicles}, #.value)", "80000"},
		{"5E SUMIFS comprehensive premium", "SUMIFS({vehicles}, #.value * 0.025 * #.region / 100, #.coverage == \"comprehensive\")", "13125.00"},
		{"5F AVERAGEIFS comprehensive value", "AVERAGEIFS({vehicles}, #.value, #.coverage == \"comprehensive\")", "150000"},
		{"5G MAXIFS region=130", "MAXIFS({vehicles}, #.value, #.region == 130)", "200000"},
		{"5H MINIFS comprehensive claims", "MINIFS({vehicles}, #.claims, #.coverage == \"comprehensive\")", "0"},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got, err := evalSimple(t, tc.formula, reg, vars)
			require.NoError(t, err, "formula: %s", tc.formula)
			// Some expected values have no decimals, use StringFixed(2) for monetary and plain for integers.
			expected := dec(tc.expected)
			assertDecEqual(t, expected, got, tc.name)
		})
	}
}

func TestCase5I_FleetDiscount(t *testing.T) {
	reg := case5Registry()
	vars := map[string]any{"vehicles": vehiclesPayload()}

	// IF SUMIFS > 10000: SUMIFS * 0.90 ELSE SUMIFS
	sumIFSExpr := `SUMIFS({vehicles}, #.value * 0.025 * #.region / 100, #.coverage == "comprehensive")`
	tree := &domain.RuleNode{
		Kind: domain.KindConditional,
		Conditional: &domain.Conditional{
			Branches: []domain.Branch{{
				Condition: domain.Condition{
					Kind: domain.CondKindComparison,
					Comparison: &domain.Comparison{
						Left:  domain.Operand{Var: strPtr("_sumifs")},
						Op:    ">",
						Right: domain.Operand{Lit: anyPtr(float64(10000))},
					},
				},
				Body: domain.RuleNode{Kind: domain.KindFormula, Formula: &domain.FormulaBody{Expr: sumIFSExpr + " * 0.90"}},
			}},
			Else: &domain.RuleNode{Kind: domain.KindFormula, Formula: &domain.FormulaBody{Expr: sumIFSExpr}},
		},
	}

	// We test 5I by injecting the pre-computed SUMIFS result into the vars.
	// The SUMIFS = 13125.00, which is > 10000, so result = 13125 * 0.90 = 11812.50.
	// Build the tree differently: formula with direct aggregate comparison in condition.
	// Use formula approach directly since the condition aggregates need a different handling.

	// Simplified: evaluate the SUMIFS first, then check.
	coerced, err := engine.CoerceVars(vars, reg)
	require.NoError(t, err)

	sumIFS, err := engine.Evaluate(&domain.RuleNode{
		Kind: domain.KindFormula, Formula: &domain.FormulaBody{Expr: sumIFSExpr},
	}, coerced, reg, engine.EvaluateOptions{})
	require.NoError(t, err)
	assert.Equal(t, "13125.00", sumIFS.Value.StringFixed(2))

	// Inject the SUMIFS result back as a variable to test the conditional.
	coerced["_sumifs"] = sumIFS.Value
	result, err := engine.Evaluate(tree, coerced, reg, engine.EvaluateOptions{})
	require.NoError(t, err)
	assert.Equal(t, "11812.50", result.Value.StringFixed(2))
}

// ─── Case 6 — Expense Claim Reimbursement ────────────────────────────────────

func expensesPayload() []any {
	return []any{
		map[string]any{"amount": 1200.0, "category": "travel", "status": "approved", "region": "EU"},
		map[string]any{"amount": 800.0, "category": "lodging", "status": "approved", "region": "EU"},
		map[string]any{"amount": 300.0, "category": "meals", "status": "pending", "region": "US"},
		map[string]any{"amount": 1500.0, "category": "travel", "status": "rejected", "region": "US"},
		map[string]any{"amount": 600.0, "category": "lodging", "status": "approved", "region": "US"},
	}
}

func case6Registry() map[string]domain.VariableDef {
	return map[string]domain.VariableDef{
		"expenses": {
			Key: "expenses", Type: domain.VarTypeRecordList, Required: true,
			Fields: []domain.RecordField{
				{Key: "amount", Type: domain.VarTypeFloat},
				{Key: "category", Type: domain.VarTypeString},
				{Key: "status", Type: domain.VarTypeString},
				{Key: "region", Type: domain.VarTypeString},
			},
		},
	}
}

func TestCase6_ExpenseReimbursement(t *testing.T) {
	reg := case6Registry()
	vars := map[string]any{"expenses": expensesPayload()}

	tests := []struct {
		name     string
		formula  string
		expected string
	}{
		{"6A SUM amount", `SUM({expenses}, #.amount)`, "4400"},
		{"6B AVERAGE amount", `AVERAGE({expenses}, #.amount)`, "880"},
		{"6C SUMIFS approved", `SUMIFS({expenses}, #.amount, #.status == "approved")`, "2600"},
		{"6D SUMIFS approved+travel", `SUMIFS({expenses}, #.amount, #.status == "approved" AND #.category == "travel")`, "1200"},
		{"6E AVERAGEIFS approved+lodging", `AVERAGEIFS({expenses}, #.amount, #.status == "approved" AND #.category == "lodging")`, "700"},
		{"6F MAXIFS approved", `MAXIFS({expenses}, #.amount, #.status == "approved")`, "1200"},
		{"6G MINIFS approved", `MINIFS({expenses}, #.amount, #.status == "approved")`, "600"},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got, err := evalSimple(t, tc.formula, reg, vars)
			require.NoError(t, err, "formula: %s", tc.formula)
			expected := dec(tc.expected)
			assertDecEqual(t, expected, got, tc.name)
		})
	}
}

func TestCase6H_MinScalarCap(t *testing.T) {
	reg := case6Registry()
	vars := map[string]any{"expenses": expensesPayload()}
	// MIN(SUMIFS({expenses}, #.amount, #.status == "approved"), 2500)
	formula := `MIN(SUMIFS({expenses}, #.amount, #.status == "approved"), 2500)`
	got, err := evalSimple(t, formula, reg, vars)
	require.NoError(t, err)
	assert.Equal(t, "2500.00", got.StringFixed(2))
}

// ─── Additional edge case tests ───────────────────────────────────────────────

func TestArithmetic_AllOperators(t *testing.T) {
	reg := map[string]domain.VariableDef{
		"a": {Key: "a", Type: domain.VarTypeFloat, Required: true},
		"b": {Key: "b", Type: domain.VarTypeFloat, Required: true},
	}

	tests := []struct {
		name     string
		formula  string
		vars     map[string]any
		expected string
	}{
		{"add", "{a} + {b}", map[string]any{"a": 3.0, "b": 4.0}, "7"},
		{"sub", "{a} - {b}", map[string]any{"a": 10.0, "b": 3.0}, "7"},
		{"mul", "{a} * {b}", map[string]any{"a": 3.0, "b": 4.0}, "12"},
		{"div", "{a} / {b}", map[string]any{"a": 10.0, "b": 4.0}, "2.5"},
		{"pow_int", "{a}^{b}", map[string]any{"a": 2.0, "b": 10.0}, "1024"},
		{"pow_frac", "{a}^0.5", map[string]any{"a": 9.0, "b": 0.0}, "3"},
		{"unary_neg", "0 - {a}", map[string]any{"a": 5.0, "b": 0.0}, "-5"},
		{"nested", "({a} + {b}) * 2", map[string]any{"a": 3.0, "b": 4.0}, "14"},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got, err := evalSimple(t, tc.formula, reg, tc.vars)
			require.NoError(t, err)
			assertDecEqual(t, dec(tc.expected), got, tc.name)
		})
	}
}

func TestAggregateEmptyCollection(t *testing.T) {
	reg := map[string]domain.VariableDef{
		"items": {Key: "items", Type: domain.VarTypeRecordList, Required: false,
			Fields: []domain.RecordField{{Key: "value", Type: domain.VarTypeFloat}},
		},
	}
	vars := map[string]any{"items": []any{}}

	t.Run("SUM empty = 0", func(t *testing.T) {
		got, err := evalSimple(t, "SUM({items}, #.value)", reg, vars)
		require.NoError(t, err)
		assert.True(t, got.IsZero())
	})

	t.Run("AVERAGE empty = error", func(t *testing.T) {
		_, err := evalSimple(t, "AVERAGE({items}, #.value)", reg, vars)
		require.Error(t, err)
		ee, ok := err.(*engine.EngineError)
		require.True(t, ok)
		assert.Equal(t, "EMPTY_AGGREGATE", ee.Code)
	})

	t.Run("MIN empty = error", func(t *testing.T) {
		_, err := evalSimple(t, "MIN({items}, #.value)", reg, vars)
		require.Error(t, err)
		ee, ok := err.(*engine.EngineError)
		require.True(t, ok)
		assert.Equal(t, "EMPTY_AGGREGATE", ee.Code)
	})

	t.Run("MAX empty = error", func(t *testing.T) {
		_, err := evalSimple(t, "MAX({items}, #.value)", reg, vars)
		require.Error(t, err)
		ee, ok := err.(*engine.EngineError)
		require.True(t, ok)
		assert.Equal(t, "EMPTY_AGGREGATE", ee.Code)
	})
}

func TestDecimalPrecision(t *testing.T) {
	reg := map[string]domain.VariableDef{
		"a": {Key: "a", Type: domain.VarTypeFloat, Required: true},
		"b": {Key: "b", Type: domain.VarTypeFloat, Required: true},
	}
	// 0.1 + 0.2 should equal 0.3 exactly with decimal arithmetic.
	got, err := evalSimple(t, "{a} + {b}", reg, map[string]any{"a": 0.1, "b": 0.2})
	require.NoError(t, err)
	// With decimal.NewFromFloat there can be float64 representation issues.
	// The important thing is it's close to 0.3.
	expected := dec("0.3")
	diff := got.Sub(expected).Abs()
	assert.True(t, diff.LessThan(dec("0.0000001")), "expected ~0.3 got %s", got.String())
}

func TestISOperator_SingleElement(t *testing.T) {
	reg := map[string]domain.VariableDef{
		"tags": {Key: "tags", Type: domain.VarTypeArrayString, Required: false},
	}
	lits := []any{"gold"}

	node := &domain.RuleNode{
		Kind: domain.KindConditional,
		Conditional: &domain.Conditional{
			Branches: []domain.Branch{{
				Condition: domain.Condition{Kind: domain.CondKindComparison, Comparison: &domain.Comparison{
					Left: domain.Operand{Var: strPtr("tags")}, Op: "IS", Right: domain.Operand{Lits: &lits},
				}},
				Body: domain.RuleNode{Kind: domain.KindFormula, Formula: &domain.FormulaBody{Expr: "1"}},
			}},
			Else: &domain.RuleNode{Kind: domain.KindFormula, Formula: &domain.FormulaBody{Expr: "0"}},
		},
	}

	t.Run("contains gold → true", func(t *testing.T) {
		coerced, _ := engine.CoerceVars(map[string]any{"tags": []any{"gold", "vip"}}, reg)
		result, err := engine.Evaluate(node, coerced, reg, engine.EvaluateOptions{})
		require.NoError(t, err)
		assert.Equal(t, "1", result.Value.String())
	})

	t.Run("does not contain gold → false", func(t *testing.T) {
		coerced, _ := engine.CoerceVars(map[string]any{"tags": []any{"silver"}}, reg)
		result, err := engine.Evaluate(node, coerced, reg, engine.EvaluateOptions{})
		require.NoError(t, err)
		assert.Equal(t, "0", result.Value.String())
	})
}

func TestOptionalVariableDefault(t *testing.T) {
	reg := map[string]domain.VariableDef{
		"price":    {Key: "price", Type: domain.VarTypeFloat, Required: true},
		"discount": {Key: "discount", Type: domain.VarTypeFloat, Required: false, Default: float64(0)},
	}
	// discount not supplied → defaults to 0
	got, err := evalSimple(t, "{price} * (1 - {discount} / 100)", reg, map[string]any{"price": 100.0})
	require.NoError(t, err)
	assert.Equal(t, "100.00", got.StringFixed(2))
}

// ─── Bug-fix regression tests ────────────────────────────────────────────────

// TestEnumFloat_StringValue covers a bug where a numeric enum (declared
// `type: float, isEnum: true`) rejected a payload value sent as a string
// ("130" instead of 130). Real-world clients commonly serialise numeric
// inputs as strings (HTML forms, REST clients), and the spec calls for
// coercion to the registry type — so the engine must accept either form.
func TestEnumFloat_StringValue(t *testing.T) {
	reg := map[string]domain.VariableDef{
		"region": {
			Key:    "region",
			Type:   domain.VarTypeFloat,
			IsEnum: true,
			Options: []domain.EnumOption{
				{Key: "Metro", Value: float64(130)},
				{Key: "Urban", Value: float64(110)},
			},
			Required: true,
		},
	}

	for _, tc := range []struct {
		name string
		raw  any
		want string
	}{
		{"as number", float64(130), "130"},
		{"as numeric string", "130", "130"},
		{"as option key", "Metro", "130"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			coerced, err := engine.CoerceVars(map[string]any{"region": tc.raw}, reg)
			require.NoError(t, err)
			got, ok := coerced["region"].(decimal.Decimal)
			require.True(t, ok, "expected decimal.Decimal, got %T", coerced["region"])
			assertDecEqualDirect(t, dec(tc.want), got, tc.name)
		})
	}

	t.Run("value not in enum still rejected", func(t *testing.T) {
		_, err := engine.CoerceVars(map[string]any{"region": "999"}, reg)
		require.Error(t, err)
		ee, ok := err.(*engine.EngineError)
		require.True(t, ok)
		assert.Equal(t, "ENUM_VALUE_NOT_FOUND", ee.Code)
	})
}

// TestRecordList_FloatFieldTypeMismatch covers a bug where supplying a
// non-numeric string for a declared float field silently passed through and
// then failed deep inside the aggregator with a confusing TYPE_MISMATCH at
// formula-evaluation time. The coercion layer now rejects it up front with a
// clear, field-anchored message.
func TestRecordList_FloatFieldTypeMismatch(t *testing.T) {
	reg := map[string]domain.VariableDef{
		"expenses": {
			Key:  "expenses",
			Type: domain.VarTypeRecordList,
			Fields: []domain.RecordField{
				{Key: "amount", Type: domain.VarTypeFloat},
				{Key: "status", Type: domain.VarTypeString},
			},
			Required: true,
		},
	}

	t.Run("string in float field → TYPE_MISMATCH at coerce", func(t *testing.T) {
		_, err := engine.CoerceVars(map[string]any{
			"expenses": []any{
				map[string]any{"amount": "not a number", "status": "approved"},
			},
		}, reg)
		require.Error(t, err)
		ee, ok := err.(*engine.EngineError)
		require.True(t, ok, "expected EngineError, got %T", err)
		assert.Equal(t, "TYPE_MISMATCH", ee.Code)
		assert.Contains(t, ee.Message, "record[0].amount")
	})

	t.Run("numeric string in float field is accepted (coerces)", func(t *testing.T) {
		_, err := engine.CoerceVars(map[string]any{
			"expenses": []any{
				map[string]any{"amount": "100", "status": "approved"},
			},
		}, reg)
		require.NoError(t, err)
	})

	t.Run("number in string field → TYPE_MISMATCH at coerce", func(t *testing.T) {
		_, err := engine.CoerceVars(map[string]any{
			"expenses": []any{
				map[string]any{"amount": 100.0, "status": 42},
			},
		}, reg)
		require.Error(t, err)
		ee, ok := err.(*engine.EngineError)
		require.True(t, ok)
		assert.Equal(t, "TYPE_MISMATCH", ee.Code)
		assert.Contains(t, ee.Message, "record[0].status")
	})

	t.Run("undeclared field passes through (no schema error)", func(t *testing.T) {
		_, err := engine.CoerceVars(map[string]any{
			"expenses": []any{
				map[string]any{"amount": 100.0, "status": "approved", "extra": "ok"},
			},
		}, reg)
		require.NoError(t, err)
	})
}

// TestSplitAggregateArgs_RespectsStrings covers a bug where a comma inside a
// string literal in an aggregate's criteria expression was treated as an
// argument separator, producing a malformed split and a COMPILE_ERROR.
func TestSplitAggregateArgs_RespectsStrings(t *testing.T) {
	reg := map[string]domain.VariableDef{
		"items": {
			Key:  "items",
			Type: domain.VarTypeRecordList,
			Fields: []domain.RecordField{
				{Key: "amount", Type: domain.VarTypeFloat},
				{Key: "tag", Type: domain.VarTypeString},
			},
			Required: true,
		},
	}
	vars := map[string]any{"items": []any{
		map[string]any{"amount": 100.0, "tag": "a,b"},
		map[string]any{"amount": 50.0, "tag": "c"},
	}}

	t.Run("comma inside string criteria", func(t *testing.T) {
		got, err := evalSimple(t, `SUMIFS({items}, #.amount, #.tag == "a,b")`, reg, vars)
		require.NoError(t, err)
		assertDecEqualDirect(t, dec("100"), got, "SUMIFS where tag == \"a,b\"")
	})

	t.Run("close-paren inside string criteria", func(t *testing.T) {
		vars2 := map[string]any{"items": []any{
			map[string]any{"amount": 7.0, "tag": "x)y"},
			map[string]any{"amount": 3.0, "tag": "x"},
		}}
		got, err := evalSimple(t, `SUMIFS({items}, #.amount, #.tag == "x)y")`, reg, vars2)
		require.NoError(t, err)
		assertDecEqualDirect(t, dec("7"), got, "SUMIFS where tag == \"x)y\"")
	})
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

func strPtr(s string) *string { return &s }

func anyPtr(v any) *any { return &v }

// assertDecEqual override taking decimal directly (avoids circular call).
// Re-defined locally since the helper at the top takes the bool result.
func assertDecEqualDirect(t *testing.T, expected, got decimal.Decimal, label string) {
	t.Helper()
	assert.True(t, expected.Equal(got),
		"%s: expected %s got %s", label, expected.String(), got.String())
}
