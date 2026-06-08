package engine

import (
	"fmt"
	"strings"

	"github.com/shopspring/decimal"
)

// ─── Aggregate helper functions registered in EvalEnv ────────────────────────

// sumVals sums the named float field across all records.
func sumVals(rows []map[string]any, field string) decimal.Decimal {
	sum := decimal.Zero
	for _, row := range rows {
		v, err := recordFieldDecimal(row, field)
		if err != nil {
			continue
		}
		sum = sum.Add(v)
	}
	return sum
}

// sumIfsVals sums the value field across records where criteriaField == criteriaValue.
func sumIfsVals(rows []map[string]any, valueField, criteriaField string, criteriaValue any) (decimal.Decimal, error) {
	sum := decimal.Zero
	for _, row := range rows {
		if !matchesCriteria(row, criteriaField, criteriaValue) {
			continue
		}
		v, err := recordFieldDecimal(row, valueField)
		if err != nil {
			return decimal.Zero, err
		}
		sum = sum.Add(v)
	}
	return sum, nil
}

// avgVals computes the mean of the named float field.
func avgVals(rows []map[string]any, field string) (decimal.Decimal, error) {
	if len(rows) == 0 {
		return decimal.Zero, &EngineError{Code: "EMPTY_AGGREGATE", Message: "AVERAGE over empty collection"}
	}
	sum := decimal.Zero
	count := 0
	for _, row := range rows {
		v, err := recordFieldDecimal(row, field)
		if err != nil {
			return decimal.Zero, err
		}
		sum = sum.Add(v)
		count++
	}
	if count == 0 {
		return decimal.Zero, &EngineError{Code: "EMPTY_AGGREGATE", Message: "AVERAGE over empty collection"}
	}
	return sum.DivRound(decimal.NewFromInt(int64(count)), int32(DecimalScale)), nil
}

// avgIfsVals computes the mean of valueField where criteriaField == criteriaValue.
func avgIfsVals(rows []map[string]any, valueField, criteriaField string, criteriaValue any) (decimal.Decimal, error) {
	sum := decimal.Zero
	count := 0
	for _, row := range rows {
		if !matchesCriteria(row, criteriaField, criteriaValue) {
			continue
		}
		v, err := recordFieldDecimal(row, valueField)
		if err != nil {
			return decimal.Zero, err
		}
		sum = sum.Add(v)
		count++
	}
	if count == 0 {
		return decimal.Zero, &EngineError{Code: "EMPTY_AGGREGATE", Message: "AVERAGEIFS matched zero records"}
	}
	return sum.DivRound(decimal.NewFromInt(int64(count)), int32(DecimalScale)), nil
}

// minVals returns the minimum value of field across all records.
func minVals(rows []map[string]any, field string) (decimal.Decimal, error) {
	if len(rows) == 0 {
		return decimal.Zero, &EngineError{Code: "EMPTY_AGGREGATE", Message: "MIN over empty collection"}
	}
	var min decimal.Decimal
	first := true
	for _, row := range rows {
		v, err := recordFieldDecimal(row, field)
		if err != nil {
			return decimal.Zero, err
		}
		if first || v.LessThan(min) {
			min = v
			first = false
		}
	}
	if first {
		return decimal.Zero, &EngineError{Code: "EMPTY_AGGREGATE", Message: "MIN over empty collection"}
	}
	return min, nil
}

// minIfsVals returns the minimum of valueField where criteriaField == criteriaValue.
func minIfsVals(rows []map[string]any, valueField, criteriaField string, criteriaValue any) (decimal.Decimal, error) {
	var min decimal.Decimal
	first := true
	for _, row := range rows {
		if !matchesCriteria(row, criteriaField, criteriaValue) {
			continue
		}
		v, err := recordFieldDecimal(row, valueField)
		if err != nil {
			return decimal.Zero, err
		}
		if first || v.LessThan(min) {
			min = v
			first = false
		}
	}
	if first {
		return decimal.Zero, &EngineError{Code: "EMPTY_AGGREGATE", Message: "MINIFS matched zero records"}
	}
	return min, nil
}

// maxVals returns the maximum value of field across all records.
func maxVals(rows []map[string]any, field string) (decimal.Decimal, error) {
	if len(rows) == 0 {
		return decimal.Zero, &EngineError{Code: "EMPTY_AGGREGATE", Message: "MAX over empty collection"}
	}
	var max decimal.Decimal
	first := true
	for _, row := range rows {
		v, err := recordFieldDecimal(row, field)
		if err != nil {
			return decimal.Zero, err
		}
		if first || v.GreaterThan(max) {
			max = v
			first = false
		}
	}
	if first {
		return decimal.Zero, &EngineError{Code: "EMPTY_AGGREGATE", Message: "MAX over empty collection"}
	}
	return max, nil
}

// maxIfsVals returns the maximum of valueField where criteriaField == criteriaValue.
func maxIfsVals(rows []map[string]any, valueField, criteriaField string, criteriaValue any) (decimal.Decimal, error) {
	var max decimal.Decimal
	first := true
	for _, row := range rows {
		if !matchesCriteria(row, criteriaField, criteriaValue) {
			continue
		}
		v, err := recordFieldDecimal(row, valueField)
		if err != nil {
			return decimal.Zero, err
		}
		if first || v.GreaterThan(max) {
			max = v
			first = false
		}
	}
	if first {
		return decimal.Zero, &EngineError{Code: "EMPTY_AGGREGATE", Message: "MAXIFS matched zero records"}
	}
	return max, nil
}

// min2 returns the minimum of two decimal values (scalar cap/floor, FR-24).
func min2(a, b decimal.Decimal) decimal.Decimal {
	if a.LessThanOrEqual(b) {
		return a
	}
	return b
}

// max2 returns the maximum of two decimal values.
func max2(a, b decimal.Decimal) decimal.Decimal {
	if a.GreaterThanOrEqual(b) {
		return a
	}
	return b
}

// ─── Internal helpers ─────────────────────────────────────────────────────────

// recordFieldDecimal extracts a decimal.Decimal from a record map field.
// The field may be stored as decimal.Decimal (coerced at eval time) or float64.
func recordFieldDecimal(row map[string]any, field string) (decimal.Decimal, error) {
	val, ok := row[field]
	if !ok {
		return decimal.Zero, &EngineError{
			Code:    "UNKNOWN_FIELD",
			Message: fmt.Sprintf("field %q not found in record", field),
		}
	}
	return toDecimal(val)
}

// matchesCriteria checks whether row[criteriaField] equals criteriaValue.
// Supports string and decimal comparison.
func matchesCriteria(row map[string]any, field string, want any) bool {
	got, ok := row[field]
	if !ok {
		return false
	}
	// String comparison
	wantStr, wantIsStr := want.(string)
	gotStr, gotIsStr := got.(string)
	if wantIsStr && gotIsStr {
		return wantStr == gotStr
	}
	// Numeric comparison
	wantD, err1 := toDecimal(want)
	gotD, err2 := toDecimal(got)
	if err1 == nil && err2 == nil {
		return wantD.Equal(gotD)
	}
	return false
}

// ─── Aggregate expression rewriting ──────────────────────────────────────────

// RewriteAggregates rewrites user-surface aggregate syntax into the
// EvalEnv helper calls understood by the compiled programs.
//
// Supported rewrites:
//   SUM({coll}, #.field)
//     → SumVals(vars["coll"], "field")
//   SUMIFS({coll}, #.field * 0.025 * #.region / 100, #.coverage == "comprehensive")
//     → [complex eval — handled by evaluate.go directly]
//
// Because aggregate expressions can contain arbitrary arithmetic (e.g.
// #.value * 0.025 * #.region / 100), we handle them at evaluate time rather
// than compile time for the IFS variants. Simple field-only cases are rewritten.
//
// For the engine, we take a different approach: we parse the aggregate call
// and evaluate it procedurally in evaluate.go. This function is used only
// to check whether a formula contains aggregate syntax.
func ContainsAggregate(expr string) bool {
	upper := strings.ToUpper(expr)
	for _, fn := range []string{"SUM(", "AVERAGE(", "MIN(", "MAX(", "SUMIFS(", "AVERAGEIFS(", "MINIFS(", "MAXIFS("} {
		if strings.Contains(upper, fn) {
			return true
		}
	}
	return false
}
