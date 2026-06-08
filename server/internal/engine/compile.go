package engine

import (
	"fmt"
	"regexp"
	"strings"

	"github.com/expr-lang/expr"
	"github.com/expr-lang/expr/vm"
	"github.com/shopspring/decimal"

	"github.com/mekari/calculation-engine/server/internal/domain"
)

// varPlaceholder matches {identifier} in formula strings.
var varPlaceholder = regexp.MustCompile(`\{([A-Za-z_][A-Za-z0-9_]*)\}`)

// NormalizeExpr rewrites a user-authored formula string into an expr-lang
// compatible expression:
//   - {var_name}  →  NumVars["var_name"]  (for formula arithmetic)
//   - ^           →  **
//   - 0.90        →  D(0.90)  (float literals → decimal via D() helper)
//
// Float literals must be wrapped in D() to avoid expr-lang selecting the wrong
// operator overload when mixing decimal variables with float64 literals.
// Integer literals (100, 2, etc.) stay as int since SubIDec/DivDecI handle them.
func NormalizeExpr(src string) string {
	// Replace variable placeholders first.
	out := varPlaceholder.ReplaceAllStringFunc(src, func(m string) string {
		inner := m[1 : len(m)-1]
		return `NumVars["` + inner + `"]`
	})
	// Replace ^ with ** for exponentiation.
	out = strings.ReplaceAll(out, "^", "**")
	// Wrap float literals in D() to ensure decimal.Decimal type.
	out = wrapFloatLiterals(out)
	return out
}

// wrapFloatLiterals replaces float literals (e.g. 0.90, 3.14) with D(0.90), D(3.14)
// so that expr-lang receives decimal.Decimal arguments instead of float64.
// This avoids the operator overload type-mismatch when mixing decimal vars with literal floats.
// String literals (inside "") are left untouched.
func wrapFloatLiterals(src string) string {
	var result strings.Builder
	inString := false
	i := 0
	for i < len(src) {
		ch := src[i]
		if ch == '"' {
			inString = !inString
			result.WriteByte(ch)
			i++
			continue
		}
		if inString {
			result.WriteByte(ch)
			i++
			continue
		}
		// Check if we're at the start of a float literal.
		// A float literal: optional digits, dot, digits.
		// Must not be preceded by a letter/digit (to avoid matching map["key"] accesses)
		// and not inside a string.
		if isDigit(ch) {
			// Scan the number.
			j := i
			for j < len(src) && isDigit(src[j]) {
				j++
			}
			if j < len(src) && src[j] == '.' && j+1 < len(src) && isDigit(src[j+1]) {
				// This is a float literal: digits . digits
				j++ // consume '.'
				for j < len(src) && isDigit(src[j]) {
					j++
				}
				// Emit D(literal)
				result.WriteString("D(")
				result.WriteString(src[i:j])
				result.WriteString(")")
				i = j
				continue
			}
			// Not a float literal, emit as-is
			result.WriteString(src[i:j])
			i = j
			continue
		}
		result.WriteByte(ch)
		i++
	}
	return result.String()
}

func isDigit(c byte) bool { return c >= '0' && c <= '9' }

// NormalizeCondExpr normalises a condition expression where variables may be
// string or float. String variables go to StrVars, float to NumVars.
// The registry is used to look up the variable type.
func NormalizeCondExpr(src string, registry map[string]domain.VariableDef) string {
	return varPlaceholder.ReplaceAllStringFunc(src, func(m string) string {
		inner := m[1 : len(m)-1]
		vd, ok := registry[inner]
		if ok && vd.Type == domain.VarTypeString {
			return `StrVars["` + inner + `"]`
		}
		// Default: numeric access
		return `NumVars["` + inner + `"]`
	})
}

// ExprEnv is the environment struct passed to expr.Compile and expr.Run.
// Typed maps ensure operator overloads work correctly.
//
// Float literals in expressions are pre-processed to D(x) by NormalizeExpr,
// eliminating the need for decimal×float64 operator overloads (which cause
// type-ambiguity with AllowUndefinedVariables). Only decimal×decimal and
// decimal×int overloads are registered.
type ExprEnv struct {
	// NumVars holds numeric variables as decimal.Decimal.
	NumVars map[string]decimal.Decimal
	// StrVars holds string variables.
	StrVars map[string]string
	// ArrVars holds array_string variables.
	ArrVars map[string][]string

	// D converts a float64 literal to decimal.Decimal (used by NormalizeExpr).
	D func(f float64) decimal.Decimal

	// Arithmetic operator overloads: decimal × decimal
	AddDec func(a, b decimal.Decimal) decimal.Decimal
	SubDec func(a, b decimal.Decimal) decimal.Decimal
	MulDec func(a, b decimal.Decimal) decimal.Decimal
	DivDec func(a, b decimal.Decimal) decimal.Decimal
	PowDec func(a, b decimal.Decimal) decimal.Decimal

	// Mixed overloads: decimal × int
	AddDecI func(a decimal.Decimal, b int) decimal.Decimal
	AddIDec func(a int, b decimal.Decimal) decimal.Decimal
	SubDecI func(a decimal.Decimal, b int) decimal.Decimal
	SubIDec func(a int, b decimal.Decimal) decimal.Decimal
	MulDecI func(a decimal.Decimal, b int) decimal.Decimal
	MulIDec func(a int, b decimal.Decimal) decimal.Decimal
	DivDecI func(a decimal.Decimal, b int) decimal.Decimal
	DivIDec func(a int, b decimal.Decimal) decimal.Decimal
	PowDecI func(a decimal.Decimal, b int) decimal.Decimal

	// Comparison overloads returning bool:
	// decimal × decimal — needed when both sides are decimal variables.
	GtDecDec  func(a, b decimal.Decimal) bool
	GteDecDec func(a, b decimal.Decimal) bool
	LtDecDec  func(a, b decimal.Decimal) bool
	LteDecDec func(a, b decimal.Decimal) bool
	// decimal × int — needed when comparing decimal var to int literal.
	GtDecI  func(a decimal.Decimal, b int) bool
	GtIDec  func(a int, b decimal.Decimal) bool
	GteDecI func(a decimal.Decimal, b int) bool
	GteIDec func(a int, b decimal.Decimal) bool
	LtDecI  func(a decimal.Decimal, b int) bool
	LtIDec  func(a int, b decimal.Decimal) bool
	LteDecI func(a decimal.Decimal, b int) bool
	LteIDec func(a int, b decimal.Decimal) bool
}

// newExprEnv builds an ExprEnv from a coerced vars map.
// Float values → NumVars, string values → StrVars, []string → ArrVars.
func newExprEnv(vars map[string]any) ExprEnv {
	numVars := make(map[string]decimal.Decimal)
	strVars := make(map[string]string)
	arrVars := make(map[string][]string)

	for k, v := range vars {
		switch val := v.(type) {
		case decimal.Decimal:
			numVars[k] = val
		case string:
			strVars[k] = val
		case []string:
			arrVars[k] = val
		case float64:
			numVars[k] = decimal.NewFromFloat(val)
		case int:
			numVars[k] = decimal.NewFromInt(int64(val))
		case int64:
			numVars[k] = decimal.NewFromInt(val)
		// record_list stays in vars only; used procedurally in aggregate helpers
		}
	}

	return ExprEnv{
		NumVars: numVars,
		StrVars: strVars,
		ArrVars: arrVars,
		// float literal helper
		D: D,
		// decimal × decimal
		AddDec: AddDec, SubDec: SubDec, MulDec: MulDec, DivDec: DivDec, PowDec: PowDec,
		// decimal × int
		AddDecI: AddDecI, AddIDec: AddIDec,
		SubDecI: SubDecI, SubIDec: SubIDec,
		MulDecI: MulDecI, MulIDec: MulIDec,
		DivDecI: DivDecI, DivIDec: DivIDec,
		PowDecI: PowDecI,
		// comparison: decimal × decimal
		GtDecDec: GtDecDec, GteDecDec: GteDecDec, LtDecDec: LtDecDec, LteDecDec: LteDecDec,
		// comparison: decimal × int
		GtDecI: GtDecI, GtIDec: GtIDec,
		GteDecI: GteDecI, GteIDec: GteIDec,
		LtDecI: LtDecI, LtIDec: LtIDec,
		LteDecI: LteDecI, LteIDec: LteIDec,
	}
}

// arithmeticOperatorOptions returns the common set of operator overloads.
//
// Float literals in formulas are pre-processed to D(x) by NormalizeExpr, so
// there are no float64×decimal or decimal×float64 overloads needed.
// All float literals become decimal.Decimal via D(), and the decimal×decimal
// overloads handle the rest.
func arithmeticOperatorOptions() []expr.Option {
	return []expr.Option{
		// decimal × decimal (primary arithmetic)
		expr.Operator("+", "AddDec"),
		expr.Operator("-", "SubDec"),
		expr.Operator("*", "MulDec"),
		expr.Operator("/", "DivDec"),
		expr.Operator("**", "PowDec"),
		// decimal × int arithmetic (int literals like 100, 2, etc.)
		expr.Operator("+", "AddDecI"),
		expr.Operator("+", "AddIDec"),
		expr.Operator("-", "SubDecI"),
		expr.Operator("-", "SubIDec"),
		expr.Operator("*", "MulDecI"),
		expr.Operator("*", "MulIDec"),
		expr.Operator("/", "DivDecI"),
		expr.Operator("/", "DivIDec"),
		expr.Operator("**", "PowDecI"),
		// comparison: decimal × decimal (handles all float literals via D())
		expr.Operator(">", "GtDecDec"),
		expr.Operator(">=", "GteDecDec"),
		expr.Operator("<", "LtDecDec"),
		expr.Operator("<=", "LteDecDec"),
		// comparison: decimal × int
		expr.Operator(">", "GtDecI"),
		expr.Operator(">", "GtIDec"),
		expr.Operator(">=", "GteDecI"),
		expr.Operator(">=", "GteIDec"),
		expr.Operator("<", "LtDecI"),
		expr.Operator("<", "LtIDec"),
		expr.Operator("<=", "LteDecI"),
		expr.Operator("<=", "LteIDec"),
	}
}

// formulaCompileOptions returns the expr.Option slice for numeric formula programs.
func formulaCompileOptions(env ExprEnv) []expr.Option {
	opts := []expr.Option{
		expr.Env(env),
		expr.AsAny(),
		expr.AllowUndefinedVariables(),
	}
	return append(opts, arithmeticOperatorOptions()...)
}

// conditionCompileOptions returns the expr.Option slice for boolean condition programs.
func conditionCompileOptions(env ExprEnv) []expr.Option {
	opts := []expr.Option{
		expr.Env(env),
		expr.AsBool(),
		expr.AllowUndefinedVariables(),
	}
	return append(opts, arithmeticOperatorOptions()...)
}

// CompiledFormula holds a compiled numeric formula program.
type CompiledFormula struct {
	Program *vm.Program
	Source  string
}

// CompiledCondition holds a compiled boolean condition program.
type CompiledCondition struct {
	Program *vm.Program
	Source  string
}

// CompileFormula normalises and compiles a formula expression.
func CompileFormula(raw string) (*CompiledFormula, error) {
	normalised := NormalizeExpr(raw)
	env := newExprEnv(map[string]any{})
	prog, err := expr.Compile(normalised, formulaCompileOptions(env)...)
	if err != nil {
		return nil, fmt.Errorf("compile formula %q: %w", raw, err)
	}
	return &CompiledFormula{Program: prog, Source: normalised}, nil
}

// CompileCondition normalises and compiles a condition expression to a boolean program.
func CompileCondition(src string) (*CompiledCondition, error) {
	normalised := NormalizeExpr(src)
	env := newExprEnv(map[string]any{})
	prog, err := expr.Compile(normalised, conditionCompileOptions(env)...)
	if err != nil {
		return nil, fmt.Errorf("compile condition %q: %w", src, err)
	}
	return &CompiledCondition{Program: prog, Source: normalised}, nil
}

// ─── Condition → expression string conversion ─────────────────────────────

// ConditionToExpr translates a domain.Condition into an expr-lang expression string.
func ConditionToExpr(cond domain.Condition, registry map[string]domain.VariableDef) (string, error) {
	return condToExpr(cond, registry)
}

func condToExpr(cond domain.Condition, reg map[string]domain.VariableDef) (string, error) {
	switch cond.Kind {
	case domain.CondKindComparison:
		return compToExpr(*cond.Comparison, reg)
	case domain.CondKindGroup:
		return groupToExpr(*cond.Group, reg)
	default:
		return "", fmt.Errorf("unknown condition kind %q", cond.Kind)
	}
}

func compToExpr(c domain.Comparison, reg map[string]domain.VariableDef) (string, error) {
	switch c.Op {
	case "IN", "IS":
		return arrayMembershipExpr(c, reg)
	case "==", "!=", "<", "<=", ">", ">=":
		leftStr, err := operandToExpr(c.Left, reg)
		if err != nil {
			return "", fmt.Errorf("left operand: %w", err)
		}
		rightStr, err := operandToExpr(c.Right, reg)
		if err != nil {
			return "", fmt.Errorf("right operand: %w", err)
		}
		return fmt.Sprintf("(%s %s %s)", leftStr, c.Op, rightStr), nil
	default:
		return "", fmt.Errorf("unknown operator %q", c.Op)
	}
}

func arrayMembershipExpr(c domain.Comparison, reg map[string]domain.VariableDef) (string, error) {
	if c.Left.Var == nil {
		return "", fmt.Errorf("IN/IS left operand must be a variable reference")
	}
	varKey := *c.Left.Var
	leftExpr := fmt.Sprintf(`ArrVars["%s"]`, varKey)

	var literals []any
	if c.Right.Lits != nil {
		literals = *c.Right.Lits
	} else if c.Right.Lit != nil {
		literals = []any{*c.Right.Lit}
	} else {
		return "", fmt.Errorf("IN/IS right operand must be a literal or literal list")
	}

	litParts := make([]string, len(literals))
	for i, lit := range literals {
		litParts[i] = literalToExpr(lit)
	}
	litArrayExpr := "[" + strings.Join(litParts, ", ") + "]"

	switch c.Op {
	case "IN":
		return fmt.Sprintf(`any(%s, # in %s)`, leftExpr, litArrayExpr), nil
	case "IS":
		return fmt.Sprintf(`all(%s, # in %s)`, litArrayExpr, leftExpr), nil
	}
	return "", fmt.Errorf("unexpected op %q in arrayMembershipExpr", c.Op)
}

func groupToExpr(g domain.LogicalGroup, reg map[string]domain.VariableDef) (string, error) {
	var op string
	switch g.Op {
	case "AND":
		op = "&&"
	case "OR":
		op = "||"
	default:
		return "", fmt.Errorf("unknown logical op %q", g.Op)
	}
	parts := make([]string, len(g.Children))
	for i, child := range g.Children {
		s, err := condToExpr(child, reg)
		if err != nil {
			return "", fmt.Errorf("group child[%d]: %w", i, err)
		}
		parts[i] = s
	}
	return "(" + strings.Join(parts, " "+op+" ") + ")", nil
}

// operandToExpr converts an operand to an expr-lang expression.
// Uses NumVars for float variables, StrVars for string variables.
func operandToExpr(o domain.Operand, reg map[string]domain.VariableDef) (string, error) {
	if o.Var != nil {
		vd, ok := reg[*o.Var]
		if ok && vd.Type == domain.VarTypeString {
			return fmt.Sprintf(`StrVars["%s"]`, *o.Var), nil
		}
		return fmt.Sprintf(`NumVars["%s"]`, *o.Var), nil
	}
	if o.Lit != nil {
		return literalToExpr(*o.Lit), nil
	}
	return "", fmt.Errorf("operand has neither var nor lit")
}

func literalToExpr(v any) string {
	switch x := v.(type) {
	case string:
		escaped := strings.ReplaceAll(x, `\`, `\\`)
		escaped = strings.ReplaceAll(escaped, `"`, `\"`)
		return `"` + escaped + `"`
	case float64:
		return fmt.Sprintf("%.17g", x)
	case int:
		return fmt.Sprintf("%d", x)
	case int64:
		return fmt.Sprintf("%d", x)
	case bool:
		if x {
			return "true"
		}
		return "false"
	default:
		return fmt.Sprintf("%v", v)
	}
}
