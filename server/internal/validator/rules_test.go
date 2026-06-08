package validator

import (
	"strings"
	"testing"

	"github.com/mekari/calculation-engine/server/internal/domain"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// ─── helpers ──────────────────────────────────────────────────────────────────

// ptr returns a pointer to a string literal.
func ptr(s string) *string { return &s }

// anyPtr returns a pointer to an any value.
func anyPtr(v any) *any { return &v }

// litsPtr returns a pointer to a []any literal.
func litsPtr(v ...any) *[]any { return &v }

// floatVar creates a float VariableDef with the given key.
func floatVar(key string) domain.VariableDef {
	return domain.VariableDef{Key: key, Type: domain.VarTypeFloat}
}

// stringVar creates a string VariableDef.
func stringVar(key string) domain.VariableDef {
	return domain.VariableDef{Key: key, Type: domain.VarTypeString}
}

// arrayStringVar creates an array_string VariableDef.
func arrayStringVar(key string) domain.VariableDef {
	return domain.VariableDef{Key: key, Type: domain.VarTypeArrayString}
}

// enumStringVar creates a string enum VariableDef.
func enumStringVar(key string, vals ...string) domain.VariableDef {
	opts := make([]domain.EnumOption, len(vals))
	for i, v := range vals {
		opts[i] = domain.EnumOption{Key: v + "_label", Value: v}
	}
	return domain.VariableDef{Key: key, Type: domain.VarTypeString, IsEnum: true, Options: opts}
}

// enumFloatVar creates a float enum VariableDef.
func enumFloatVar(key string, vals ...float64) domain.VariableDef {
	opts := make([]domain.EnumOption, len(vals))
	for i, v := range vals {
		opts[i] = domain.EnumOption{Key: "opt", Value: v}
	}
	return domain.VariableDef{Key: key, Type: domain.VarTypeFloat, IsEnum: true, Options: opts}
}

// recordListVar creates a record_list VariableDef with one float field.
func recordListVar(key string) domain.VariableDef {
	return domain.VariableDef{
		Key:    key,
		Type:   domain.VarTypeRecordList,
		Fields: []domain.RecordField{{Key: "amount", Type: domain.VarTypeFloat}},
	}
}

// simpleFormula builds a formula RuleNode.
func simpleFormula(expr string) domain.RuleNode {
	return domain.RuleNode{
		Kind:    domain.KindFormula,
		Formula: &domain.FormulaBody{Expr: expr},
	}
}

// formulaRef builds a formula_ref RuleNode.
func formulaRef(key string) domain.RuleNode {
	return domain.RuleNode{
		Kind:       domain.KindFormulaRef,
		FormulaRef: ptr(key),
	}
}

// conditionalNode builds a conditional with one branch and an else.
func conditionalNode(cond domain.Condition, body domain.RuleNode, elseBody domain.RuleNode) domain.RuleNode {
	return domain.RuleNode{
		Kind: domain.KindConditional,
		Conditional: &domain.Conditional{
			Branches: []domain.Branch{
				{Condition: cond, Body: body},
			},
			Else: &elseBody,
		},
	}
}

// cmpCondition builds a comparison Condition.
func cmpCondition(varKey, op string, lit any) domain.Condition {
	return domain.Condition{
		Kind: domain.CondKindComparison,
		Comparison: &domain.Comparison{
			Left:  domain.Operand{Var: ptr(varKey)},
			Op:    op,
			Right: domain.Operand{Lit: anyPtr(lit)},
		},
	}
}

// cmpConditionLits builds a comparison Condition with a Lits right operand.
func cmpConditionLits(varKey, op string, lits ...any) domain.Condition {
	return domain.Condition{
		Kind: domain.CondKindComparison,
		Comparison: &domain.Comparison{
			Left:  domain.Operand{Var: ptr(varKey)},
			Op:    op,
			Right: domain.Operand{Lits: litsPtr(lits...)},
		},
	}
}

// groupCondition builds an AND group of the given conditions.
func andGroup(children ...domain.Condition) domain.Condition {
	return domain.Condition{
		Kind:  domain.CondKindGroup,
		Group: &domain.LogicalGroup{Op: "AND", Children: children},
	}
}

// orGroup builds an OR group.
func orGroup(children ...domain.Condition) domain.Condition {
	return domain.Condition{
		Kind:  domain.CondKindGroup,
		Group: &domain.LogicalGroup{Op: "OR", Children: children},
	}
}

// registryOf builds a registry from a list of VariableDefs.
func registryOf(vars ...domain.VariableDef) map[string]domain.VariableDef {
	return BuildRegistry(vars)
}

// hasErrorCode checks that errs contains at least one error with the given code.
func hasErrorCode(t *testing.T, errs []FieldError, code string) {
	t.Helper()
	for _, e := range errs {
		if e.Code == code {
			return
		}
	}
	t.Errorf("expected error with code %q; got %v", code, errs)
}

// hasNoErrors asserts no errors.
func hasNoErrors(t *testing.T, errs []FieldError) {
	t.Helper()
	assert.Empty(t, errs, "expected no validation errors, got %v", errs)
}

// ─── BuildRegistry ────────────────────────────────────────────────────────────

func TestBuildRegistry(t *testing.T) {
	t.Run("empty slice", func(t *testing.T) {
		reg := BuildRegistry(nil)
		assert.NotNil(t, reg)
		assert.Len(t, reg, 0)
	})
	t.Run("single variable", func(t *testing.T) {
		reg := BuildRegistry([]domain.VariableDef{floatVar("price")})
		assert.Contains(t, reg, "price")
	})
	t.Run("multiple variables", func(t *testing.T) {
		reg := BuildRegistry([]domain.VariableDef{floatVar("a"), floatVar("b"), stringVar("s")})
		assert.Len(t, reg, 3)
	})
	t.Run("last write wins for duplicate key", func(t *testing.T) {
		// Duplicate keys shouldn't happen in practice, but the map semantics
		// must be deterministic.
		v1 := domain.VariableDef{Key: "x", Type: domain.VarTypeFloat}
		v2 := domain.VariableDef{Key: "x", Type: domain.VarTypeString}
		reg := BuildRegistry([]domain.VariableDef{v1, v2})
		assert.Equal(t, domain.VarTypeString, reg["x"].Type)
	})
}

// ─── ExtractReferencedVars ────────────────────────────────────────────────────

func TestExtractReferencedVars(t *testing.T) {
	t.Run("nil node", func(t *testing.T) {
		refs := ExtractReferencedVars(nil)
		assert.Empty(t, refs)
	})
	t.Run("formula single var", func(t *testing.T) {
		n := simpleFormula("{price} * 2")
		refs := ExtractReferencedVars(&n)
		require.Equal(t, []string{"price"}, refs)
	})
	t.Run("formula multiple vars sorted", func(t *testing.T) {
		n := simpleFormula("{z} + {a} + {m}")
		refs := ExtractReferencedVars(&n)
		assert.Equal(t, []string{"a", "m", "z"}, refs)
	})
	t.Run("formula deduplicates vars", func(t *testing.T) {
		n := simpleFormula("{x} * {x} + {x}")
		refs := ExtractReferencedVars(&n)
		assert.Equal(t, []string{"x"}, refs)
	})
	t.Run("conditional collects from branches and else", func(t *testing.T) {
		cond := cmpCondition("status", "==", "active")
		node := conditionalNode(cond, simpleFormula("{base} * 2"), simpleFormula("{fallback}"))
		refs := ExtractReferencedVars(&node)
		assert.Equal(t, []string{"base", "fallback", "status"}, refs)
	})
	t.Run("formula_ref has no var refs", func(t *testing.T) {
		n := formulaRef("other_rule")
		refs := ExtractReferencedVars(&n)
		assert.Empty(t, refs)
	})
}

// ─── ValidateRuleTree — nil / invalid node ────────────────────────────────────

func TestValidateRuleTree_NilAndInvalidNode(t *testing.T) {
	t.Run("nil root", func(t *testing.T) {
		errs := ValidateRuleTree(nil, nil)
		require.Len(t, errs, 1)
		assert.Equal(t, CodeInvalidNodeKind, errs[0].Code)
	})
	t.Run("empty kind", func(t *testing.T) {
		n := domain.RuleNode{Kind: ""}
		errs := ValidateRuleTree(&n, nil)
		hasErrorCode(t, errs, CodeInvalidNodeKind)
	})
	t.Run("unknown kind", func(t *testing.T) {
		n := domain.RuleNode{Kind: "banana"}
		errs := ValidateRuleTree(&n, nil)
		hasErrorCode(t, errs, CodeInvalidNodeKind)
	})
	t.Run("formula kind but nil formula field", func(t *testing.T) {
		n := domain.RuleNode{Kind: domain.KindFormula, Formula: nil}
		errs := ValidateRuleTree(&n, nil)
		hasErrorCode(t, errs, CodeInvalidNodeKind)
	})
	t.Run("formula_ref kind but nil ref", func(t *testing.T) {
		n := domain.RuleNode{Kind: domain.KindFormulaRef, FormulaRef: nil}
		errs := ValidateRuleTree(&n, nil)
		hasErrorCode(t, errs, CodeInvalidNodeKind)
	})
	t.Run("formula_ref kind but empty ref string", func(t *testing.T) {
		n := domain.RuleNode{Kind: domain.KindFormulaRef, FormulaRef: ptr("")}
		errs := ValidateRuleTree(&n, nil)
		hasErrorCode(t, errs, CodeInvalidNodeKind)
	})
	t.Run("conditional kind but nil conditional field", func(t *testing.T) {
		n := domain.RuleNode{Kind: domain.KindConditional, Conditional: nil}
		errs := ValidateRuleTree(&n, nil)
		hasErrorCode(t, errs, CodeInvalidNodeKind)
	})
}

// ─── ValidateRuleTree — formula happy paths ───────────────────────────────────

func TestValidateRuleTree_FormulaHappy(t *testing.T) {
	t.Run("constant", func(t *testing.T) {
		n := simpleFormula("100")
		errs := ValidateRuleTree(&n, registryOf())
		hasNoErrors(t, errs)
	})
	t.Run("simple arithmetic with one var", func(t *testing.T) {
		n := simpleFormula("{price} * 2")
		errs := ValidateRuleTree(&n, registryOf(floatVar("price")))
		hasNoErrors(t, errs)
	})
	t.Run("multi-var formula", func(t *testing.T) {
		n := simpleFormula("{price} * {qty} - {discount}")
		errs := ValidateRuleTree(&n, registryOf(floatVar("price"), floatVar("qty"), floatVar("discount")))
		hasNoErrors(t, errs)
	})
	t.Run("exponentiation", func(t *testing.T) {
		n := simpleFormula("{base}^{exp}")
		errs := ValidateRuleTree(&n, registryOf(floatVar("base"), floatVar("exp")))
		hasNoErrors(t, errs)
	})
	t.Run("float literal in formula", func(t *testing.T) {
		n := simpleFormula("{price} * 0.9")
		errs := ValidateRuleTree(&n, registryOf(floatVar("price")))
		hasNoErrors(t, errs)
	})
	t.Run("formula_ref passes through without DB check", func(t *testing.T) {
		n := formulaRef("some_other_rule")
		errs := ValidateRuleTree(&n, registryOf())
		hasNoErrors(t, errs)
	})
}

// ─── ValidateRuleTree — formula unknown variable ──────────────────────────────

func TestValidateRuleTree_FormulaUnknownVariable(t *testing.T) {
	t.Run("single unknown var", func(t *testing.T) {
		n := simpleFormula("{ghost}")
		errs := ValidateRuleTree(&n, registryOf())
		hasErrorCode(t, errs, CodeUnknownVariable)
	})
	t.Run("mixed known and unknown vars", func(t *testing.T) {
		n := simpleFormula("{price} + {ghost} + {other_ghost}")
		errs := ValidateRuleTree(&n, registryOf(floatVar("price")))
		codes := make(map[string]int)
		for _, e := range errs {
			codes[e.Code]++
		}
		assert.Equal(t, 2, codes[CodeUnknownVariable], "expected two UNKNOWN_VARIABLE errors")
	})
}

// ─── ValidateRuleTree — formula type errors ───────────────────────────────────

func TestValidateRuleTree_FormulaTypeErrors(t *testing.T) {
	t.Run("string var in arithmetic formula", func(t *testing.T) {
		n := simpleFormula("{label} * 2")
		errs := ValidateRuleTree(&n, registryOf(stringVar("label")))
		hasErrorCode(t, errs, CodeOperatorNotAllowed)
	})
	t.Run("array_string var in arithmetic formula", func(t *testing.T) {
		n := simpleFormula("{tags} + 1")
		errs := ValidateRuleTree(&n, registryOf(arrayStringVar("tags")))
		hasErrorCode(t, errs, CodeOperatorNotAllowed)
	})
	t.Run("record_list var in non-aggregate formula", func(t *testing.T) {
		n := simpleFormula("{invoices} * 2")
		errs := ValidateRuleTree(&n, registryOf(recordListVar("invoices")))
		hasErrorCode(t, errs, CodeOperatorNotAllowed)
	})
	t.Run("record_list var in aggregate formula is ok", func(t *testing.T) {
		// SUM({invoices}, #.amount) should pass type checks.
		n := simpleFormula("SUM({invoices}, #.amount)")
		errs := ValidateRuleTree(&n, registryOf(recordListVar("invoices")))
		// Should not have OPERATOR_NOT_ALLOWED for the record_list.
		for _, e := range errs {
			if e.Code == CodeOperatorNotAllowed {
				t.Errorf("unexpected OPERATOR_NOT_ALLOWED: %v", e)
			}
		}
	})
}

// ─── ValidateRuleTree — conditional structural errors ─────────────────────────

func TestValidateRuleTree_ConditionalStructural(t *testing.T) {
	t.Run("happy path: single branch with else", func(t *testing.T) {
		node := conditionalNode(
			cmpCondition("score", ">", 50),
			simpleFormula("100"),
			simpleFormula("0"),
		)
		errs := ValidateRuleTree(&node, registryOf(floatVar("score")))
		hasNoErrors(t, errs)
	})
	t.Run("missing else → MISSING_ELSE", func(t *testing.T) {
		node := domain.RuleNode{
			Kind: domain.KindConditional,
			Conditional: &domain.Conditional{
				Branches: []domain.Branch{
					{
						Condition: cmpCondition("score", ">", 50),
						Body:      simpleFormula("100"),
					},
				},
				Else: nil, // deliberately missing
			},
		}
		errs := ValidateRuleTree(&node, registryOf(floatVar("score")))
		hasErrorCode(t, errs, CodeMissingElse)
	})
	t.Run("empty branches → EMPTY_BRANCHES", func(t *testing.T) {
		node := domain.RuleNode{
			Kind: domain.KindConditional,
			Conditional: &domain.Conditional{
				Branches: []domain.Branch{},
				Else:     &domain.RuleNode{Kind: domain.KindFormula, Formula: &domain.FormulaBody{Expr: "0"}},
			},
		}
		errs := ValidateRuleTree(&node, registryOf())
		hasErrorCode(t, errs, CodeEmptyBranches)
	})
	t.Run("else body also validated", func(t *testing.T) {
		// Else body references an unknown variable.
		elseBody := simpleFormula("{unknown}")
		node := domain.RuleNode{
			Kind: domain.KindConditional,
			Conditional: &domain.Conditional{
				Branches: []domain.Branch{
					{Condition: cmpCondition("score", ">", 50), Body: simpleFormula("100")},
				},
				Else: &elseBody,
			},
		}
		errs := ValidateRuleTree(&node, registryOf(floatVar("score")))
		hasErrorCode(t, errs, CodeUnknownVariable)
	})
}

// ─── ValidateRuleTree — comparison operator rules ────────────────────────────

func TestValidateRuleTree_ComparisonOperators(t *testing.T) {
	tests := []struct {
		name      string
		varDef    domain.VariableDef
		op        string
		lit       any
		wantCode  string // empty = expect no errors
	}{
		// string: == and != are valid
		{name: "string == ok", varDef: stringVar("s"), op: "==", lit: "hello"},
		{name: "string != ok", varDef: stringVar("s"), op: "!=", lit: "hello"},
		// string: ordering not valid
		{name: "string > fail", varDef: stringVar("s"), op: ">", lit: "x", wantCode: CodeOperatorNotAllowed},
		{name: "string >= fail", varDef: stringVar("s"), op: ">=", lit: "x", wantCode: CodeOperatorNotAllowed},
		{name: "string < fail", varDef: stringVar("s"), op: "<", lit: "x", wantCode: CodeOperatorNotAllowed},
		{name: "string <= fail", varDef: stringVar("s"), op: "<=", lit: "x", wantCode: CodeOperatorNotAllowed},
		{name: "string IN fail", varDef: stringVar("s"), op: "IN", lit: "x", wantCode: CodeOperatorNotAllowed},
		// float: all comparison operators valid
		{name: "float == ok", varDef: floatVar("n"), op: "==", lit: float64(5)},
		{name: "float != ok", varDef: floatVar("n"), op: "!=", lit: float64(5)},
		{name: "float > ok", varDef: floatVar("n"), op: ">", lit: float64(5)},
		{name: "float >= ok", varDef: floatVar("n"), op: ">=", lit: float64(5)},
		{name: "float < ok", varDef: floatVar("n"), op: "<", lit: float64(5)},
		{name: "float <= ok", varDef: floatVar("n"), op: "<=", lit: float64(5)},
		// float: IN/IS not valid
		{name: "float IN fail", varDef: floatVar("n"), op: "IN", lit: float64(5), wantCode: CodeOperatorNotAllowed},
		{name: "float IS fail", varDef: floatVar("n"), op: "IS", lit: float64(5), wantCode: CodeOperatorNotAllowed},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			// For IN/IS we use lits so the operand is properly formed.
			var cond domain.Condition
			if tc.op == "IN" || tc.op == "IS" {
				cond = cmpConditionLits(tc.varDef.Key, tc.op, tc.lit)
			} else {
				cond = cmpCondition(tc.varDef.Key, tc.op, tc.lit)
			}
			node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
			errs := ValidateRuleTree(&node, registryOf(tc.varDef))
			if tc.wantCode == "" {
				hasNoErrors(t, errs)
			} else {
				hasErrorCode(t, errs, tc.wantCode)
			}
		})
	}
}

// ─── ValidateRuleTree — array_string IN / IS ─────────────────────────────────

func TestValidateRuleTree_ArrayStringOperators(t *testing.T) {
	t.Run("array_string IN single literal ok", func(t *testing.T) {
		cond := cmpConditionLits("tags", "IN", "urgent")
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf(arrayStringVar("tags")))
		hasNoErrors(t, errs)
	})
	t.Run("array_string IN multiple literals ok", func(t *testing.T) {
		cond := cmpConditionLits("tags", "IN", "a", "b", "c")
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf(arrayStringVar("tags")))
		hasNoErrors(t, errs)
	})
	t.Run("array_string IS ok", func(t *testing.T) {
		cond := cmpConditionLits("tags", "IS", "vip")
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf(arrayStringVar("tags")))
		hasNoErrors(t, errs)
	})
	t.Run("array_string IN empty lits list (zero elements)", func(t *testing.T) {
		// Even an empty lits list passes structural validation (no elements to type-check).
		cond := cmpConditionLits("tags", "IN")
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf(arrayStringVar("tags")))
		hasNoErrors(t, errs)
	})
	t.Run("array_string IN with non-string literal → TYPE_ERROR", func(t *testing.T) {
		cond := cmpConditionLits("tags", "IN", float64(42))
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf(arrayStringVar("tags")))
		hasErrorCode(t, errs, CodeTypeError)
	})
	t.Run("array_string with wrong operator → OPERATOR_NOT_ALLOWED", func(t *testing.T) {
		cond := cmpCondition("tags", "==", "x")
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf(arrayStringVar("tags")))
		hasErrorCode(t, errs, CodeOperatorNotAllowed)
	})
	t.Run("array_string IN with no literal or lits → INVALID_NODE_KIND", func(t *testing.T) {
		cond := domain.Condition{
			Kind: domain.CondKindComparison,
			Comparison: &domain.Comparison{
				Left:  domain.Operand{Var: ptr("tags")},
				Op:    "IN",
				Right: domain.Operand{}, // neither Lit nor Lits set
			},
		}
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf(arrayStringVar("tags")))
		hasErrorCode(t, errs, CodeInvalidNodeKind)
	})
}

// ─── ValidateRuleTree — record_list in conditions ────────────────────────────

func TestValidateRuleTree_RecordListInCondition(t *testing.T) {
	t.Run("record_list in condition → OPERATOR_NOT_ALLOWED", func(t *testing.T) {
		// record_list variables cannot appear directly in conditions.
		cond := cmpCondition("invoices", "==", "x")
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf(recordListVar("invoices")))
		hasErrorCode(t, errs, CodeOperatorNotAllowed)
	})
}

// ─── ValidateRuleTree — unknown variable in condition ────────────────────────

func TestValidateRuleTree_UnknownVarInCondition(t *testing.T) {
	t.Run("unknown var in left operand", func(t *testing.T) {
		cond := cmpCondition("no_such_var", "==", "x")
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf())
		hasErrorCode(t, errs, CodeUnknownVariable)
	})
}

// ─── ValidateRuleTree — literal type mismatch ────────────────────────────────

func TestValidateRuleTree_LiteralTypeMismatch(t *testing.T) {
	t.Run("float var with string literal → TYPE_ERROR", func(t *testing.T) {
		cond := cmpCondition("score", "==", "not_a_number")
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf(floatVar("score")))
		hasErrorCode(t, errs, CodeTypeError)
	})
	t.Run("string var with numeric literal → TYPE_ERROR", func(t *testing.T) {
		cond := cmpCondition("label", "==", float64(42))
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf(stringVar("label")))
		hasErrorCode(t, errs, CodeTypeError)
	})
	t.Run("float var with int literal ok (json int)", func(t *testing.T) {
		// JSON integers decode as float64 but also accept int from code.
		cond := cmpCondition("score", ">", 50)
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf(floatVar("score")))
		hasNoErrors(t, errs)
	})
	t.Run("float var with float64 literal ok", func(t *testing.T) {
		cond := cmpCondition("score", ">=", float64(99.99))
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf(floatVar("score")))
		hasNoErrors(t, errs)
	})
}

// ─── ValidateRuleTree — enum membership ──────────────────────────────────────

func TestValidateRuleTree_EnumMembership(t *testing.T) {
	t.Run("string enum: valid value ok", func(t *testing.T) {
		cond := cmpCondition("status", "==", "active")
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf(enumStringVar("status", "active", "inactive")))
		hasNoErrors(t, errs)
	})
	t.Run("string enum: value not in set → ENUM_VALUE_NOT_IN_SET", func(t *testing.T) {
		cond := cmpCondition("status", "==", "suspended")
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf(enumStringVar("status", "active", "inactive")))
		hasErrorCode(t, errs, CodeEnumValueNotInSet)
	})
	t.Run("float enum: valid value ok", func(t *testing.T) {
		cond := cmpCondition("tier", "==", float64(1))
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf(enumFloatVar("tier", 1, 2, 3)))
		hasNoErrors(t, errs)
	})
	t.Run("float enum: value not in set → ENUM_VALUE_NOT_IN_SET", func(t *testing.T) {
		cond := cmpCondition("tier", "==", float64(99))
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf(enumFloatVar("tier", 1, 2, 3)))
		hasErrorCode(t, errs, CodeEnumValueNotInSet)
	})
	t.Run("non-enum string var: any string literal ok", func(t *testing.T) {
		cond := cmpCondition("label", "==", "anything")
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf(stringVar("label")))
		hasNoErrors(t, errs)
	})
}

// ─── ValidateRuleTree — logical groups ───────────────────────────────────────

func TestValidateRuleTree_LogicalGroups(t *testing.T) {
	t.Run("AND group with two comparisons ok", func(t *testing.T) {
		cond := andGroup(
			cmpCondition("score", ">", 50),
			cmpCondition("age", "<", 65),
		)
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf(floatVar("score"), floatVar("age")))
		hasNoErrors(t, errs)
	})
	t.Run("OR group with two comparisons ok", func(t *testing.T) {
		cond := orGroup(
			cmpCondition("score", ">", 90),
			cmpCondition("vip", "==", "yes"),
		)
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf(floatVar("score"), stringVar("vip")))
		hasNoErrors(t, errs)
	})
	t.Run("nested AND inside OR ok", func(t *testing.T) {
		inner := andGroup(
			cmpCondition("score", ">", 50),
			cmpCondition("age", "<", 65),
		)
		outer := orGroup(inner, cmpCondition("vip", "==", "yes"))
		node := conditionalNode(outer, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf(floatVar("score"), floatVar("age"), stringVar("vip")))
		hasNoErrors(t, errs)
	})
	t.Run("invalid logical op → INVALID_NODE_KIND", func(t *testing.T) {
		cond := domain.Condition{
			Kind:  domain.CondKindGroup,
			Group: &domain.LogicalGroup{Op: "XOR", Children: []domain.Condition{cmpCondition("x", "==", "a"), cmpCondition("y", "==", "b")}},
		}
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf(stringVar("x"), stringVar("y")))
		hasErrorCode(t, errs, CodeInvalidNodeKind)
	})
	t.Run("group with no children → EMPTY_BRANCHES", func(t *testing.T) {
		cond := domain.Condition{
			Kind:  domain.CondKindGroup,
			Group: &domain.LogicalGroup{Op: "AND", Children: []domain.Condition{}},
		}
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf())
		hasErrorCode(t, errs, CodeEmptyBranches)
	})
	t.Run("group unknown variable propagates", func(t *testing.T) {
		cond := andGroup(
			cmpCondition("known", "==", "x"),
			cmpCondition("ghost", "==", "y"),
		)
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf(stringVar("known")))
		hasErrorCode(t, errs, CodeUnknownVariable)
	})
}

// ─── ValidateRuleTree — condition missing comparison/group field ──────────────

func TestValidateRuleTree_ConditionMissingField(t *testing.T) {
	t.Run("comparison condition with nil comparison", func(t *testing.T) {
		cond := domain.Condition{Kind: domain.CondKindComparison, Comparison: nil}
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf())
		hasErrorCode(t, errs, CodeInvalidNodeKind)
	})
	t.Run("group condition with nil group", func(t *testing.T) {
		cond := domain.Condition{Kind: domain.CondKindGroup, Group: nil}
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf())
		hasErrorCode(t, errs, CodeInvalidNodeKind)
	})
	t.Run("condition empty kind", func(t *testing.T) {
		cond := domain.Condition{Kind: ""}
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf())
		hasErrorCode(t, errs, CodeInvalidNodeKind)
	})
	t.Run("condition unknown kind", func(t *testing.T) {
		cond := domain.Condition{Kind: "unknown_kind"}
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf())
		hasErrorCode(t, errs, CodeInvalidNodeKind)
	})
	t.Run("comparison with nil left var", func(t *testing.T) {
		// Left operand has no var set.
		cond := domain.Condition{
			Kind: domain.CondKindComparison,
			Comparison: &domain.Comparison{
				Left:  domain.Operand{Var: nil}, // missing
				Op:    "==",
				Right: domain.Operand{Lit: anyPtr("val")},
			},
		}
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf())
		hasErrorCode(t, errs, CodeInvalidNodeKind)
	})
}

// ─── ValidateRuleTree — max depth ────────────────────────────────────────────

func TestValidateRuleTree_MaxDepth(t *testing.T) {
	// Build a chain of conditionals deeper than maxTreeDepth (20).
	buildDeepConditional := func(depth int) domain.RuleNode {
		leaf := simpleFormula("1")
		node := leaf
		for i := 0; i < depth; i++ {
			cond := cmpCondition("x", ">", 0)
			node = conditionalNode(cond, node, simpleFormula("0"))
		}
		return node
	}

	t.Run("at max depth: no MAX_DEPTH error", func(t *testing.T) {
		n := buildDeepConditional(maxTreeDepth)
		errs := ValidateRuleTree(&n, registryOf(floatVar("x")))
		for _, e := range errs {
			if e.Code == CodeMaxDepth {
				t.Errorf("unexpected MAX_DEPTH at exactly max depth: %v", e)
			}
		}
	})

	t.Run("beyond max depth: MAX_DEPTH error", func(t *testing.T) {
		n := buildDeepConditional(maxTreeDepth + 1)
		errs := ValidateRuleTree(&n, registryOf(floatVar("x")))
		hasErrorCode(t, errs, CodeMaxDepth)
	})
}

// ─── ValidateRuleTree — multiple errors collected (not fail-fast) ─────────────

func TestValidateRuleTree_CollectsAllErrors(t *testing.T) {
	// A conditional with:
	// - branch condition: unknown var
	// - branch body: unknown var in formula
	// - else: unknown var in formula
	// We expect at least 3 UNKNOWN_VARIABLE errors.
	cond := cmpCondition("ghost1", "==", "x")
	body := simpleFormula("{ghost2}")
	elseBody := simpleFormula("{ghost3}")
	node := domain.RuleNode{
		Kind: domain.KindConditional,
		Conditional: &domain.Conditional{
			Branches: []domain.Branch{
				{Condition: cond, Body: body},
			},
			Else: &elseBody,
		},
	}
	errs := ValidateRuleTree(&node, registryOf())

	unknownCount := 0
	for _, e := range errs {
		if e.Code == CodeUnknownVariable {
			unknownCount++
		}
	}
	assert.GreaterOrEqual(t, unknownCount, 3, "expected at least 3 UNKNOWN_VARIABLE errors, got %d: %v", unknownCount, errs)
}

// ─── ValidateRuleTree — nested conditional (multiple branches) ────────────────

func TestValidateRuleTree_MultipleBranches(t *testing.T) {
	t.Run("two branches + else all valid", func(t *testing.T) {
		node := domain.RuleNode{
			Kind: domain.KindConditional,
			Conditional: &domain.Conditional{
				Branches: []domain.Branch{
					{Condition: cmpCondition("tier", "==", float64(1)), Body: simpleFormula("100")},
					{Condition: cmpCondition("tier", "==", float64(2)), Body: simpleFormula("200")},
				},
				Else: func() *domain.RuleNode { n := simpleFormula("0"); return &n }(),
			},
		}
		errs := ValidateRuleTree(&node, registryOf(floatVar("tier")))
		hasNoErrors(t, errs)
	})
	t.Run("error in second branch collected", func(t *testing.T) {
		node := domain.RuleNode{
			Kind: domain.KindConditional,
			Conditional: &domain.Conditional{
				Branches: []domain.Branch{
					{Condition: cmpCondition("score", ">", 50), Body: simpleFormula("100")},
					{Condition: cmpCondition("ghost", ">", 50), Body: simpleFormula("50")}, // ghost is unknown
				},
				Else: func() *domain.RuleNode { n := simpleFormula("0"); return &n }(),
			},
		}
		errs := ValidateRuleTree(&node, registryOf(floatVar("score")))
		hasErrorCode(t, errs, CodeUnknownVariable)
	})
}

// ─── validateOperatorForType — exhaustive table ───────────────────────────────

func TestValidateOperatorForType(t *testing.T) {
	tests := []struct {
		op       string
		vt       domain.VarType
		wantFail bool
	}{
		// string
		{"==", domain.VarTypeString, false},
		{"!=", domain.VarTypeString, false},
		{">", domain.VarTypeString, true},
		{">=", domain.VarTypeString, true},
		{"<", domain.VarTypeString, true},
		{"<=", domain.VarTypeString, true},
		{"IN", domain.VarTypeString, true},
		{"IS", domain.VarTypeString, true},
		// float
		{"==", domain.VarTypeFloat, false},
		{"!=", domain.VarTypeFloat, false},
		{">", domain.VarTypeFloat, false},
		{">=", domain.VarTypeFloat, false},
		{"<", domain.VarTypeFloat, false},
		{"<=", domain.VarTypeFloat, false},
		{"IN", domain.VarTypeFloat, true},
		{"IS", domain.VarTypeFloat, true},
		// array_string
		{"IN", domain.VarTypeArrayString, false},
		{"IS", domain.VarTypeArrayString, false},
		{"==", domain.VarTypeArrayString, true},
		{"!=", domain.VarTypeArrayString, true},
		{">", domain.VarTypeArrayString, true},
		{">=", domain.VarTypeArrayString, true},
		// record_list: no valid operators
		{"==", domain.VarTypeRecordList, true},
		{"!=", domain.VarTypeRecordList, true},
		{"IN", domain.VarTypeRecordList, true},
	}

	for _, tc := range tests {
		name := string(tc.vt) + "_" + tc.op
		t.Run(name, func(t *testing.T) {
			errs := validateOperatorForType(tc.op, tc.vt, "v", "op")
			if tc.wantFail {
				assert.NotEmpty(t, errs, "expected error for op=%q vt=%q", tc.op, tc.vt)
			} else {
				assert.Empty(t, errs, "unexpected error for op=%q vt=%q: %v", tc.op, tc.vt, errs)
			}
		})
	}
}

// ─── extractVarRefs ───────────────────────────────────────────────────────────

func TestExtractVarRefs(t *testing.T) {
	tests := []struct {
		name  string
		input string
		want  []string
	}{
		{"empty", "", nil},
		{"no placeholders", "1 + 2", nil},
		{"single", "{price}", []string{"price"}},
		{"multiple", "{a} + {b} + {c}", []string{"a", "b", "c"}},
		{"dedup", "{x} * {x}", []string{"x"}},
		{"snake_case", "{my_var_1}", []string{"my_var_1"}},
		{"invalid key ignored (starts with digit)", "{1invalid}", nil},
		{"unclosed brace ignored", "{open_brace", nil},
		{"empty braces ignored", "{}", nil},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := extractVarRefs(tc.input)
			if len(tc.want) == 0 {
				assert.Empty(t, got)
			} else {
				assert.Equal(t, tc.want, got)
			}
		})
	}
}

// ─── sortStrings ──────────────────────────────────────────────────────────────

func TestSortStrings(t *testing.T) {
	t.Run("empty slice", func(t *testing.T) {
		s := []string{}
		sortStrings(s)
		assert.Empty(t, s)
	})
	t.Run("single element", func(t *testing.T) {
		s := []string{"a"}
		sortStrings(s)
		assert.Equal(t, []string{"a"}, s)
	})
	t.Run("already sorted", func(t *testing.T) {
		s := []string{"a", "b", "c"}
		sortStrings(s)
		assert.Equal(t, []string{"a", "b", "c"}, s)
	})
	t.Run("reverse order", func(t *testing.T) {
		s := []string{"z", "m", "a"}
		sortStrings(s)
		assert.Equal(t, []string{"a", "m", "z"}, s)
	})
	t.Run("duplicates preserved", func(t *testing.T) {
		s := []string{"b", "a", "b", "a"}
		sortStrings(s)
		assert.Equal(t, []string{"a", "a", "b", "b"}, s)
	})
}

// ─── isValidVarKey ────────────────────────────────────────────────────────────

func TestIsValidVarKey(t *testing.T) {
	// isValidVarKey mirrors the expression-engine's placeholder extraction rule:
	// starts with a letter (upper or lower) or underscore, then letters/digits/underscores.
	// Note: the HTTP API layer uses a stricter regex (^[a-z][a-z0-9_]{0,62}$); this
	// function is only used internally to scan {placeholder} refs in expressions.
	valid := []string{"a", "a1", "ab_cd", "price", "my_var_1", "_abc", "ABC", strings.Repeat("a", 63)}
	for _, k := range valid {
		assert.True(t, isValidVarKey(k), "expected %q to be valid", k)
	}
	invalid := []string{"", "1abc", "a-b", "a b", "a.b"}
	for _, k := range invalid {
		assert.False(t, isValidVarKey(k), "expected %q to be invalid", k)
	}
}

// ─── ValidateExpressionRefs ───────────────────────────────────────────────────

func TestValidateExpressionRefs(t *testing.T) {
	t.Run("all refs known", func(t *testing.T) {
		errs := ValidateExpressionRefs("{a} + {b}", registryOf(floatVar("a"), floatVar("b")))
		assert.Empty(t, errs)
	})
	t.Run("unknown ref", func(t *testing.T) {
		errs := ValidateExpressionRefs("{ghost}", registryOf(floatVar("a")))
		hasErrorCode(t, errs, CodeUnknownVariable)
	})
	t.Run("empty expression", func(t *testing.T) {
		errs := ValidateExpressionRefs("", registryOf())
		assert.Empty(t, errs)
	})
}

// ─── compile error propagation ────────────────────────────────────────────────

func TestValidateRuleTree_CompileError(t *testing.T) {
	t.Run("malformed expression → COMPILE_ERROR", func(t *testing.T) {
		// A syntactically broken expression that has no var refs but fails to compile.
		n := simpleFormula("((( invalid expression %%%")
		errs := ValidateRuleTree(&n, registryOf())
		hasErrorCode(t, errs, CodeCompileError)
	})
}

// ─── scalar right operand required for non-IN/IS ──────────────────────────────

func TestValidateRuleTree_ScalarRightOperandRequired(t *testing.T) {
	t.Run("no literal for == → INVALID_NODE_KIND", func(t *testing.T) {
		cond := domain.Condition{
			Kind: domain.CondKindComparison,
			Comparison: &domain.Comparison{
				Left:  domain.Operand{Var: ptr("score")},
				Op:    "==",
				Right: domain.Operand{}, // no lit, no lits
			},
		}
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf(floatVar("score")))
		hasErrorCode(t, errs, CodeInvalidNodeKind)
	})
}

// ─── path reporting ───────────────────────────────────────────────────────────

func TestValidateRuleTree_PathReporting(t *testing.T) {
	t.Run("formula error path starts with root.formula", func(t *testing.T) {
		n := simpleFormula("{ghost}")
		errs := ValidateRuleTree(&n, registryOf())
		require.Len(t, errs, 1)
		assert.True(t, strings.HasPrefix(errs[0].Path, "root"), "path %q should start with 'root'", errs[0].Path)
	})
	t.Run("conditional branch error has branch index in path", func(t *testing.T) {
		cond := cmpCondition("ghost", "==", "x")
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf())
		require.NotEmpty(t, errs)
		// At least one error should contain "branches[0]" in path.
		found := false
		for _, e := range errs {
			if strings.Contains(e.Path, "branches[0]") {
				found = true
				break
			}
		}
		assert.True(t, found, "expected at least one error path containing 'branches[0]', got %v", errs)
	})
}

// ─── edge: boundary float literal comparisons ────────────────────────────────

func TestValidateRuleTree_BoundaryLiterals(t *testing.T) {
	t.Run("int literal 0 for float var", func(t *testing.T) {
		cond := cmpCondition("score", ">=", 0)
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf(floatVar("score")))
		hasNoErrors(t, errs)
	})
	t.Run("int64 literal for float var", func(t *testing.T) {
		var v any = int64(1000)
		cond := domain.Condition{
			Kind: domain.CondKindComparison,
			Comparison: &domain.Comparison{
				Left:  domain.Operand{Var: ptr("amount")},
				Op:    "<=",
				Right: domain.Operand{Lit: &v},
			},
		}
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf(floatVar("amount")))
		hasNoErrors(t, errs)
	})
}

// ─── Unicode strings ─────────────────────────────────────────────────────────

func TestValidateRuleTree_UnicodeStrings(t *testing.T) {
	t.Run("unicode string literal ok for string var", func(t *testing.T) {
		cond := cmpCondition("label", "==", "こんにちは")
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf(stringVar("label")))
		hasNoErrors(t, errs)
	})
	t.Run("emoji string literal ok for string var", func(t *testing.T) {
		cond := cmpCondition("status", "==", "👍 approved")
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf(stringVar("status")))
		hasNoErrors(t, errs)
	})
	t.Run("RTL string literal ok", func(t *testing.T) {
		cond := cmpCondition("name", "==", "مرحبا")
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf(stringVar("name")))
		hasNoErrors(t, errs)
	})
}

// ─── IN/IS with single literal (not lits) ────────────────────────────────────

func TestValidateRuleTree_InISSingleLit(t *testing.T) {
	t.Run("IN with single lit (not lits) ok", func(t *testing.T) {
		cond := domain.Condition{
			Kind: domain.CondKindComparison,
			Comparison: &domain.Comparison{
				Left:  domain.Operand{Var: ptr("tags")},
				Op:    "IN",
				Right: domain.Operand{Lit: anyPtr("urgent")}, // single lit, not lits
			},
		}
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf(arrayStringVar("tags")))
		hasNoErrors(t, errs)
	})
	t.Run("IN with single non-string lit → TYPE_ERROR", func(t *testing.T) {
		cond := domain.Condition{
			Kind: domain.CondKindComparison,
			Comparison: &domain.Comparison{
				Left:  domain.Operand{Var: ptr("tags")},
				Op:    "IN",
				Right: domain.Operand{Lit: anyPtr(float64(42))},
			},
		}
		node := conditionalNode(cond, simpleFormula("1"), simpleFormula("0"))
		errs := ValidateRuleTree(&node, registryOf(arrayStringVar("tags")))
		hasErrorCode(t, errs, CodeTypeError)
	})
}
