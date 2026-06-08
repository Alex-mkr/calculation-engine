// Package engine implements the compile-and-evaluate pipeline for rule trees.
// This file provides decimal arithmetic operators registered with expr-lang.
package engine

import (
	"fmt"
	"math"

	"github.com/shopspring/decimal"
)

// DecimalScale is the maximum number of decimal places kept after division.
// This prevents unbounded precision accumulation while preserving financial accuracy.
const DecimalScale = 28

// toDecimal coerces any supported numeric value to decimal.Decimal.
// Supported inputs: decimal.Decimal, float64, int, int32, int64, string.
// Returns an error if the value cannot be coerced.
func toDecimal(v any) (decimal.Decimal, error) {
	switch x := v.(type) {
	case decimal.Decimal:
		return x, nil
	case float64:
		return decimal.NewFromFloat(x), nil
	case int:
		return decimal.NewFromInt(int64(x)), nil
	case int32:
		return decimal.NewFromInt(int64(x)), nil
	case int64:
		return decimal.NewFromInt(x), nil
	case string:
		d, err := decimal.NewFromString(x)
		if err != nil {
			return decimal.Zero, fmt.Errorf("cannot convert string %q to decimal: %w", x, err)
		}
		return d, nil
	default:
		return decimal.Zero, fmt.Errorf("cannot convert %T to decimal", v)
	}
}

// ─── decimal × decimal operators (primary overloads) ────────────────────────

// AddDec is the primary "+" overload for decimal × decimal.
func AddDec(a, b decimal.Decimal) decimal.Decimal { return a.Add(b) }

// SubDec is the primary "-" overload for decimal × decimal.
func SubDec(a, b decimal.Decimal) decimal.Decimal { return a.Sub(b) }

// MulDec is the primary "*" overload for decimal × decimal.
func MulDec(a, b decimal.Decimal) decimal.Decimal { return a.Mul(b) }

// DivDec is the primary "/" overload for decimal × decimal.
// Panics with *EngineError on zero divisor — the recover() in runFormulaExpr catches it.
func DivDec(a, b decimal.Decimal) decimal.Decimal {
	if b.IsZero() {
		panic(&EngineError{
			Code:    "DIVISION_BY_ZERO",
			Message: "division by zero",
		})
	}
	return a.DivRound(b, int32(DecimalScale))
}

// D converts a float64 literal to decimal.Decimal.
// This is registered as a function in ExprEnv so that NormalizeExpr can
// rewrite float literals (e.g. 0.90) as D(0.90) to avoid mixed-type issues
// with expr-lang operator overloading.
func D(f float64) decimal.Decimal { return decimal.NewFromFloat(f) }

// ─── mixed decimal × int operators ──────────────────────────────────────────

func AddDecI(a decimal.Decimal, b int) decimal.Decimal { return a.Add(decimal.NewFromInt(int64(b))) }
func AddIDec(a int, b decimal.Decimal) decimal.Decimal { return decimal.NewFromInt(int64(a)).Add(b) }
func SubDecI(a decimal.Decimal, b int) decimal.Decimal { return a.Sub(decimal.NewFromInt(int64(b))) }
func SubIDec(a int, b decimal.Decimal) decimal.Decimal { return decimal.NewFromInt(int64(a)).Sub(b) }
func MulDecI(a decimal.Decimal, b int) decimal.Decimal { return a.Mul(decimal.NewFromInt(int64(b))) }
func MulIDec(a int, b decimal.Decimal) decimal.Decimal { return decimal.NewFromInt(int64(a)).Mul(b) }
func DivDecI(a decimal.Decimal, b int) decimal.Decimal {
	if b == 0 {
		panic(&EngineError{Code: "DIVISION_BY_ZERO", Message: "division by zero"})
	}
	return a.DivRound(decimal.NewFromInt(int64(b)), int32(DecimalScale))
}
func DivIDec(a int, b decimal.Decimal) decimal.Decimal {
	if b.IsZero() {
		panic(&EngineError{Code: "DIVISION_BY_ZERO", Message: "division by zero"})
	}
	return decimal.NewFromInt(int64(a)).DivRound(b, int32(DecimalScale))
}

// PowDec is the "**" overload for decimal × decimal.
// Uses shopspring/decimal for integer exponents; falls back to
// math.Pow for non-integer exponents (precision loss acceptable for roots).
func PowDec(base, exp decimal.Decimal) decimal.Decimal {
	// Fast path: integer exponent
	if exp.IsInteger() {
		i64 := exp.IntPart()
		if i64 >= 0 {
			// shopspring Pow only handles non-negative integer exponents natively
			result := decimal.NewFromInt(1)
			b := base
			e := i64
			for e > 0 {
				if e%2 == 1 {
					result = result.Mul(b)
				}
				b = b.Mul(b)
				e /= 2
			}
			return result
		}
		// Negative integer: compute 1 / base^abs(e)
		absE := -i64
		result := decimal.NewFromInt(1)
		b := base
		for absE > 0 {
			if absE%2 == 1 {
				result = result.Mul(b)
			}
			b = b.Mul(b)
			absE /= 2
		}
		if result.IsZero() {
			return decimal.Zero
		}
		return decimal.NewFromInt(1).DivRound(result, int32(DecimalScale))
	}
	// Fractional exponent: fall back to float64
	bf, _ := base.Float64()
	ef, _ := exp.Float64()
	return decimal.NewFromFloat(math.Pow(bf, ef))
}

// PowDecI computes decimal ** int.
// Float exponents use D(x) conversion in NormalizeExpr so PowDec(decimal,decimal) handles them.
func PowDecI(base decimal.Decimal, exp int) decimal.Decimal {
	return PowDec(base, decimal.NewFromInt(int64(exp)))
}

// NegDec implements unary minus for decimal.Decimal.
func NegDec(a decimal.Decimal) decimal.Decimal {
	return a.Neg()
}

// ─── comparison overloads (return bool) ──────────────────────────────────────
// These cover mixed decimal × int and decimal × float64 comparisons so that
// conditions like NumVars["x"] > 10000 compile when x is decimal.Decimal.

// ─── comparison overloads (return bool) ──────────────────────────────────────
// These cover decimal × int comparisons so that conditions like
// NumVars["x"] > 10000 compile when x is decimal.Decimal.
// Float literals in expressions are pre-processed to D(x) by NormalizeExpr,
// so decimal×decimal comparison handles all float-literal cases.

func GtDecI(a decimal.Decimal, b int) bool   { return a.GreaterThan(decimal.NewFromInt(int64(b))) }
func GtIDec(a int, b decimal.Decimal) bool   { return decimal.NewFromInt(int64(a)).GreaterThan(b) }
func GtDecDec(a, b decimal.Decimal) bool     { return a.GreaterThan(b) }

func GteDecI(a decimal.Decimal, b int) bool  { return a.GreaterThanOrEqual(decimal.NewFromInt(int64(b))) }
func GteIDec(a int, b decimal.Decimal) bool  { return decimal.NewFromInt(int64(a)).GreaterThanOrEqual(b) }
func GteDecDec(a, b decimal.Decimal) bool    { return a.GreaterThanOrEqual(b) }

func LtDecI(a decimal.Decimal, b int) bool   { return a.LessThan(decimal.NewFromInt(int64(b))) }
func LtIDec(a int, b decimal.Decimal) bool   { return decimal.NewFromInt(int64(a)).LessThan(b) }
func LtDecDec(a, b decimal.Decimal) bool     { return a.LessThan(b) }

func LteDecI(a decimal.Decimal, b int) bool  { return a.LessThanOrEqual(decimal.NewFromInt(int64(b))) }
func LteIDec(a int, b decimal.Decimal) bool  { return decimal.NewFromInt(int64(a)).LessThanOrEqual(b) }
func LteDecDec(a, b decimal.Decimal) bool    { return a.LessThanOrEqual(b) }

// EngineError is a structured evaluation error carrying a code and an optional path.
type EngineError struct {
	Code    string
	Path    string
	Message string
}

func (e *EngineError) Error() string {
	if e.Path != "" {
		return fmt.Sprintf("[%s] %s (at %s)", e.Code, e.Message, e.Path)
	}
	return fmt.Sprintf("[%s] %s", e.Code, e.Message)
}
