package engine

import (
	"fmt"
	"regexp"
	"strings"

	"github.com/expr-lang/expr"
	"github.com/shopspring/decimal"

	"github.com/mekari/calculation-engine/server/internal/domain"
)

// Trace records the evaluation path through the rule tree.
type Trace struct {
	Branches []BranchTrace `json:"branches,omitempty"`
	Formula  string        `json:"formula,omitempty"`
	Value    string        `json:"value,omitempty"`
}

// BranchTrace records which branch matched at a conditional node.
type BranchTrace struct {
	Path          string `json:"path"`
	MatchedBranch int    `json:"matchedBranch"` // -1 means else
	Condition     bool   `json:"condition"`
}

// EvaluateOptions controls evaluation behaviour.
type EvaluateOptions struct {
	EnableTrace bool
}

// EvaluateResult is the output of a successful evaluation.
type EvaluateResult struct {
	Value decimal.Decimal
	Trace *Trace
}

// Evaluate walks a compiled rule tree using the provided variable map.
// registry is used for variable type information during evaluation.
// The vars map must already be coerced (floats → decimal.Decimal, etc.)
// by the caller (see CoerceVars).
func Evaluate(
	node *domain.RuleNode,
	vars map[string]any,
	registry map[string]domain.VariableDef,
	opts EvaluateOptions,
) (*EvaluateResult, error) {
	var tr *Trace
	if opts.EnableTrace {
		tr = &Trace{}
	}
	val, err := evalNode(node, vars, registry, tr, "root")
	if err != nil {
		return nil, err
	}
	if tr != nil {
		tr.Value = val.StringFixed(2)
	}
	return &EvaluateResult{Value: val, Trace: tr}, nil
}

func evalNode(
	node *domain.RuleNode,
	vars map[string]any,
	registry map[string]domain.VariableDef,
	tr *Trace,
	path string,
) (decimal.Decimal, error) {
	switch node.Kind {
	case domain.KindFormula:
		return evalFormula(node.Formula.Expr, vars, registry, tr, path)
	case domain.KindConditional:
		return evalConditional(node.Conditional, vars, registry, tr, path)
	case domain.KindFormulaRef:
		// formula_ref is resolved at publish time — not supported in direct evaluation.
		return decimal.Zero, &EngineError{
			Code:    "UNSUPPORTED",
			Path:    path,
			Message: "formula_ref must be resolved before evaluation",
		}
	}
	return decimal.Zero, &EngineError{Code: "INVALID_NODE", Path: path, Message: fmt.Sprintf("unknown node kind %q", node.Kind)}
}

func evalConditional(
	cond *domain.Conditional,
	vars map[string]any,
	registry map[string]domain.VariableDef,
	tr *Trace,
	path string,
) (decimal.Decimal, error) {
	for i, branch := range cond.Branches {
		branchPath := fmt.Sprintf("%s.branches[%d]", path, i)
		ok, err := evalCondition(branch.Condition, vars, registry, branchPath+".condition")
		if err != nil {
			return decimal.Zero, err
		}
		if tr != nil {
			tr.Branches = append(tr.Branches, BranchTrace{
				Path:          branchPath + ".condition",
				MatchedBranch: i,
				Condition:     ok,
			})
		}
		if ok {
			return evalNode(&branch.Body, vars, registry, tr, branchPath+".body")
		}
	}
	// Fall through to else
	if cond.Else == nil {
		return decimal.Zero, &EngineError{Code: "MISSING_ELSE", Path: path, Message: "conditional has no else branch"}
	}
	return evalNode(cond.Else, vars, registry, tr, path+".else")
}

func evalCondition(
	cond domain.Condition,
	vars map[string]any,
	registry map[string]domain.VariableDef,
	path string,
) (bool, error) {
	switch cond.Kind {
	case domain.CondKindComparison:
		return evalComparison(*cond.Comparison, vars, registry, path)
	case domain.CondKindGroup:
		return evalGroup(*cond.Group, vars, registry, path)
	}
	return false, &EngineError{Code: "INVALID_CONDITION", Path: path, Message: fmt.Sprintf("unknown condition kind %q", cond.Kind)}
}

func evalComparison(
	cmp domain.Comparison,
	vars map[string]any,
	registry map[string]domain.VariableDef,
	path string,
) (bool, error) {
	switch cmp.Op {
	case "IN", "IS":
		return evalArrayMembership(cmp, vars, path)
	}
	// For arithmetic comparisons, build a condition expression and evaluate it.
	exprStr, err := compToExpr(cmp, registry)
	if err != nil {
		return false, &EngineError{Code: "COMPILE_ERROR", Path: path, Message: err.Error()}
	}
	env := newExprEnv(vars)
	result, err := runConditionExpr(exprStr, env, path)
	if err != nil {
		return false, err
	}
	return result, nil
}

func evalArrayMembership(cmp domain.Comparison, vars map[string]any, path string) (bool, error) {
	if cmp.Left.Var == nil {
		return false, &EngineError{Code: "INVALID_OPERAND", Path: path, Message: "IN/IS left operand must be a variable"}
	}
	varKey := *cmp.Left.Var
	rawVal, ok := vars[varKey]
	if !ok {
		// Missing optional variable — treat as empty array
		rawVal = []string{}
	}

	var arr []string
	switch x := rawVal.(type) {
	case []string:
		arr = x
	case []any:
		arr = make([]string, len(x))
		for i, item := range x {
			s, ok := item.(string)
			if !ok {
				return false, &EngineError{
					Code:    "TYPE_MISMATCH",
					Path:    path,
					Message: fmt.Sprintf("array element at index %d is not a string", i),
				}
			}
			arr[i] = s
		}
	default:
		return false, &EngineError{
			Code:    "TYPE_MISMATCH",
			Path:    path,
			Message: fmt.Sprintf("variable %q is not an array (got %T)", varKey, rawVal),
		}
	}

	// Collect the literal values from the right operand.
	var literals []string
	if cmp.Right.Lits != nil {
		for _, lit := range *cmp.Right.Lits {
			literals = append(literals, fmt.Sprintf("%v", lit))
		}
	} else if cmp.Right.Lit != nil {
		literals = []string{fmt.Sprintf("%v", *cmp.Right.Lit)}
	}

	// Build lookup sets
	arrSet := make(map[string]bool, len(arr))
	for _, s := range arr {
		arrSet[s] = true
	}
	litSet := make(map[string]bool, len(literals))
	for _, s := range literals {
		litSet[s] = true
	}

	switch cmp.Op {
	case "IN": // any element of arr is in litSet
		for _, s := range arr {
			if litSet[s] {
				return true, nil
			}
		}
		return false, nil
	case "IS": // all elements of literals are in arrSet
		if len(literals) == 0 {
			return true, nil // vacuously true
		}
		for _, s := range literals {
			if !arrSet[s] {
				return false, nil
			}
		}
		return true, nil
	}
	return false, &EngineError{Code: "INVALID_OP", Path: path, Message: fmt.Sprintf("unexpected op %q", cmp.Op)}
}

func evalGroup(
	g domain.LogicalGroup,
	vars map[string]any,
	registry map[string]domain.VariableDef,
	path string,
) (bool, error) {
	switch g.Op {
	case "AND":
		for i, child := range g.Children {
			ok, err := evalCondition(child, vars, registry, fmt.Sprintf("%s.children[%d]", path, i))
			if err != nil {
				return false, err
			}
			if !ok {
				return false, nil // short-circuit
			}
		}
		return true, nil
	case "OR":
		for i, child := range g.Children {
			ok, err := evalCondition(child, vars, registry, fmt.Sprintf("%s.children[%d]", path, i))
			if err != nil {
				return false, err
			}
			if ok {
				return true, nil // short-circuit
			}
		}
		return false, nil
	}
	return false, &EngineError{Code: "INVALID_LOGICAL_OP", Path: path, Message: fmt.Sprintf("unknown logical op %q", g.Op)}
}

// evalFormula evaluates a leaf formula expression. Aggregate functions are
// handled procedurally before falling back to expr-lang compilation.
func evalFormula(
	raw string,
	vars map[string]any,
	registry map[string]domain.VariableDef,
	tr *Trace,
	path string,
) (decimal.Decimal, error) {
	if tr != nil {
		tr.Formula = raw
	}

	// Check for aggregate functions and handle procedurally.
	if ContainsAggregate(raw) {
		return evalAggregateFormula(raw, vars, registry, path)
	}

	normalised := NormalizeExpr(raw)
	env := newExprEnv(vars)

	result, runErr := runFormulaExpr(normalised, env, path)
	if runErr != nil {
		return decimal.Zero, runErr
	}
	return result, nil
}


// runFormulaExpr compiles and runs a normalised numeric formula.
// Division-by-zero panics from DivDec are caught and converted to EngineError.
func runFormulaExpr(normalised string, env ExprEnv, path string) (result decimal.Decimal, retErr error) {
	defer func() {
		if r := recover(); r != nil {
			if ee, ok := r.(*EngineError); ok {
				ee.Path = path
				retErr = ee
			} else {
				retErr = &EngineError{
					Code:    "DIVISION_BY_ZERO",
					Path:    path,
					Message: fmt.Sprintf("arithmetic panic: %v", r),
				}
			}
		}
	}()

	prog, err := expr.Compile(normalised, formulaCompileOptions(env)...)
	if err != nil {
		return decimal.Zero, &EngineError{
			Code:    "COMPILE_ERROR",
			Path:    path,
			Message: fmt.Sprintf("compile formula: %v", err),
		}
	}

	out, err := expr.Run(prog, env)
	if err != nil {
		if ee, ok := unwrapEngineError(err); ok {
			ee.Path = path
			return decimal.Zero, ee
		}
		return decimal.Zero, &EngineError{
			Code:    "EVAL_ERROR",
			Path:    path,
			Message: err.Error(),
		}
	}

	return resultToDecimal(out, path)
}

// runConditionExpr compiles and evaluates a boolean condition expression.
func runConditionExpr(src string, env ExprEnv, path string) (result bool, retErr error) {
	defer func() {
		if r := recover(); r != nil {
			if ee, ok := r.(*EngineError); ok {
				ee.Path = path
				retErr = ee
			} else {
				retErr = &EngineError{
					Code:    "DIVISION_BY_ZERO",
					Path:    path,
					Message: fmt.Sprintf("arithmetic panic: %v", r),
				}
			}
		}
	}()

	prog, err := expr.Compile(src, conditionCompileOptions(env)...)
	if err != nil {
		return false, &EngineError{
			Code:    "COMPILE_ERROR",
			Path:    path,
			Message: fmt.Sprintf("compile condition: %v", err),
		}
	}

	out, err := expr.Run(prog, env)
	if err != nil {
		if ee, ok := unwrapEngineError(err); ok {
			ee.Path = path
			return false, ee
		}
		return false, &EngineError{
			Code:    "EVAL_ERROR",
			Path:    path,
			Message: err.Error(),
		}
	}
	b, ok := out.(bool)
	if !ok {
		return false, &EngineError{
			Code:    "TYPE_MISMATCH",
			Path:    path,
			Message: fmt.Sprintf("condition returned %T, expected bool", out),
		}
	}
	return b, nil
}

// resultToDecimal converts the raw output of expr.Run to decimal.Decimal.
func resultToDecimal(out any, path string) (decimal.Decimal, error) {
	switch v := out.(type) {
	case decimal.Decimal:
		return v, nil
	case float64:
		return decimal.NewFromFloat(v), nil
	case int:
		return decimal.NewFromInt(int64(v)), nil
	case int64:
		return decimal.NewFromInt(v), nil
	case string:
		d, err := decimal.NewFromString(v)
		if err != nil {
			return decimal.Zero, &EngineError{
				Code:    "TYPE_MISMATCH",
				Path:    path,
				Message: fmt.Sprintf("result %q is not a valid decimal", v),
			}
		}
		return d, nil
	default:
		return decimal.Zero, &EngineError{
			Code:    "TYPE_MISMATCH",
			Path:    path,
			Message: fmt.Sprintf("formula returned %T, expected decimal", out),
		}
	}
}

func unwrapEngineError(err error) (*EngineError, bool) {
	if ee, ok := err.(*EngineError); ok {
		return ee, true
	}
	// expr wraps errors; unwrap one level
	type unwrapper interface{ Unwrap() error }
	if u, ok := err.(unwrapper); ok {
		return unwrapEngineError(u.Unwrap())
	}
	// Check message content for our known codes
	msg := err.Error()
	if strings.Contains(msg, "DIVISION_BY_ZERO") {
		return &EngineError{Code: "DIVISION_BY_ZERO", Message: msg}, true
	}
	return nil, false
}

// ─── Aggregate formula evaluation ───────────────────────────────────────────

// aggregateCallRegex matches aggregate function calls.
// Group 1: function name, Group 2: everything inside the outer parens.
var aggregateCallRegex = regexp.MustCompile(`(?i)(SUMIFS|AVERAGEIFS|MINIFS|MAXIFS|SUM|AVERAGE|MIN|MAX)\s*\(`)

// evalAggregateFormula handles formulas that contain aggregate function calls.
// It parses the aggregate syntax and evaluates procedurally.
func evalAggregateFormula(
	raw string,
	vars map[string]any,
	registry map[string]domain.VariableDef,
	path string,
) (decimal.Decimal, error) {
	// Parse the top-level aggregate call.
	// The formula may be a single aggregate call, or an aggregate inside a larger
	// expression (e.g., MIN(SUMIFS(...), 2500)).
	// We handle this by evaluating the aggregate calls inside out.
	result, err := evalExprWithAggregates(raw, vars, registry, path)
	if err != nil {
		return decimal.Zero, err
	}
	return result, nil
}

// evalExprWithAggregates evaluates an expression that may contain aggregate calls
// by recursively replacing aggregate calls with their computed decimal values.
func evalExprWithAggregates(
	raw string,
	vars map[string]any,
	registry map[string]domain.VariableDef,
	path string,
) (decimal.Decimal, error) {
	// Find and evaluate the innermost aggregate call(s) first.
	// We iterate until no aggregate calls remain.
	current := raw
	for ContainsAggregate(current) {
		var replaced bool
		var newExpr string
		var evalErr error
		newExpr, replaced, evalErr = replaceInnermostAggregate(current, vars, registry, path)
		if evalErr != nil {
			return decimal.Zero, evalErr
		}
		if !replaced {
			break
		}
		current = newExpr
	}

	// Now evaluate the remaining (pure arithmetic) expression.
	if current == raw && ContainsAggregate(current) {
		return decimal.Zero, &EngineError{
			Code:    "EVAL_ERROR",
			Path:    path,
			Message: "could not fully evaluate aggregate expression: " + raw,
		}
	}

	// Normalise and evaluate the result expression.
	normalised := NormalizeExpr(current)
	env := newExprEnv(vars)
	return runFormulaExpr(normalised, env, path)
}

// replaceInnermostAggregate finds the first aggregate call with no nested
// aggregate calls, evaluates it, and substitutes the decimal result.
// Returns the new expression, whether a replacement was made, and any error.
func replaceInnermostAggregate(
	src string,
	vars map[string]any,
	registry map[string]domain.VariableDef,
	path string,
) (string, bool, error) {
	// Find aggregate function calls, sorted by position.
	loc := aggregateCallRegex.FindStringIndex(src)
	if loc == nil {
		return src, false, nil
	}

	fnName := strings.ToUpper(src[loc[0]:loc[1]-1]) // strip the "("
	fnName = strings.TrimSpace(fnName)
	argsStart := loc[1] // position after the "("

	// Find the matching closing paren, tracking nesting AND string literals.
	// A parenthesis inside a string (e.g. `"a,b)"`) must not be counted.
	depth := 1
	inString := false
	var stringQuote byte
	pos := argsStart
	for pos < len(src) && depth > 0 {
		ch := src[pos]
		if inString {
			if ch == '\\' && pos+1 < len(src) {
				pos += 2
				continue
			}
			if ch == stringQuote {
				inString = false
			}
			pos++
			continue
		}
		switch ch {
		case '"', '\'':
			inString = true
			stringQuote = ch
		case '(':
			depth++
		case ')':
			depth--
		}
		pos++
	}
	if depth != 0 {
		return src, false, &EngineError{
			Code:    "PARSE_ERROR",
			Path:    path,
			Message: "unmatched parenthesis in aggregate expression",
		}
	}
	argsEnd := pos - 1 // position of the closing ")"
	argsStr := src[argsStart:argsEnd]

	// Check if the args contain nested aggregate calls — if so, skip and let the
	// inner call be processed first.
	if ContainsAggregate(argsStr) {
		// Process a sub-expression first.
		newArgs, replaced, err := replaceInnermostAggregate(argsStr, vars, registry, path)
		if err != nil {
			return src, false, err
		}
		if replaced {
			newSrc := src[:argsStart] + newArgs + src[argsEnd:]
			return newSrc, true, nil
		}
		return src, false, nil
	}

	// Parse the arguments for this aggregate call.
	result, err := evalAggregateCall(fnName, argsStr, vars, registry, path)
	if err != nil {
		return src, false, err
	}

	// Replace the entire call with the decimal result.
	// Use enough precision (up to 28 dp) to avoid rounding errors in subsequent steps.
	resultStr := result.StringFixed(DecimalScale)
	// Trim trailing zeros but keep at least one decimal place.
	resultStr = strings.TrimRight(resultStr, "0")
	resultStr = strings.TrimRight(resultStr, ".")
	if resultStr == "" || resultStr == "-" {
		resultStr = "0"
	}

	callStart := loc[0]
	newSrc := src[:callStart] + resultStr + src[pos:]
	return newSrc, true, nil
}

// evalAggregateCall evaluates a single aggregate function call given its name
// and raw argument string.
func evalAggregateCall(
	fnName, argsStr string,
	vars map[string]any,
	registry map[string]domain.VariableDef,
	path string,
) (decimal.Decimal, error) {
	// Split the arguments. The first argument is always a collection variable.
	// For simple aggregates (SUM, AVERAGE, MIN, MAX): (collection, valueExpr)
	// For IFS variants (SUMIFS, AVERAGEIFS, MINIFS, MAXIFS): (collection, valueExpr, criteriaExpr)
	args, err := splitAggregateArgs(argsStr)
	if err != nil {
		return decimal.Zero, &EngineError{Code: "PARSE_ERROR", Path: path, Message: fmt.Sprintf("parsing %s args: %v", fnName, err)}
	}

	if len(args) < 2 {
		return decimal.Zero, &EngineError{
			Code:    "PARSE_ERROR",
			Path:    path,
			Message: fmt.Sprintf("%s requires at least 2 arguments, got %d", fnName, len(args)),
		}
	}

	// For MIN/MAX with two scalar args (not collection-based).
	if (fnName == "MIN" || fnName == "MAX") && len(args) == 2 {
		collArg := strings.TrimSpace(args[0])
		if !strings.HasPrefix(collArg, "{") && !strings.Contains(collArg, "#") {
			// Scalar MIN/MAX
			a, err1 := evalScalarArg(args[0], vars, registry, path)
			b, err2 := evalScalarArg(args[1], vars, registry, path)
			if err1 != nil {
				return decimal.Zero, err1
			}
			if err2 != nil {
				return decimal.Zero, err2
			}
			if fnName == "MIN" {
				return min2(a, b), nil
			}
			return max2(a, b), nil
		}
	}

	// Extract collection variable.
	collArg := strings.TrimSpace(args[0])
	collVarKey := extractVarKey(collArg)
	if collVarKey == "" {
		return decimal.Zero, &EngineError{
			Code:    "PARSE_ERROR",
			Path:    path,
			Message: fmt.Sprintf("first argument to %s must be a variable reference, got %q", fnName, collArg),
		}
	}

	rawColl, ok := vars[collVarKey]
	if !ok {
		return decimal.Zero, &EngineError{
			Code:    "MISSING_REQUIRED_VAR",
			Path:    path,
			Message: fmt.Sprintf("collection variable %q not found", collVarKey),
		}
	}

	coll, err := toRecordList(rawColl, collVarKey, path)
	if err != nil {
		return decimal.Zero, err
	}

	valueExprRaw := strings.TrimSpace(args[1])

	switch fnName {
	case "SUM":
		return evalSumOverCollection(coll, valueExprRaw, vars, registry, path)
	case "AVERAGE":
		return evalAverageOverCollection(coll, valueExprRaw, vars, registry, path)
	case "MIN":
		return evalMinOverCollection(coll, valueExprRaw, vars, registry, path)
	case "MAX":
		return evalMaxOverCollection(coll, valueExprRaw, vars, registry, path)
	case "SUMIFS":
		if len(args) < 3 {
			return decimal.Zero, &EngineError{Code: "PARSE_ERROR", Path: path, Message: "SUMIFS requires 3 arguments"}
		}
		criteriaExprRaw := strings.TrimSpace(args[2])
		return evalSumIfsOverCollection(coll, valueExprRaw, criteriaExprRaw, vars, registry, path)
	case "AVERAGEIFS":
		if len(args) < 3 {
			return decimal.Zero, &EngineError{Code: "PARSE_ERROR", Path: path, Message: "AVERAGEIFS requires 3 arguments"}
		}
		criteriaExprRaw := strings.TrimSpace(args[2])
		return evalAverageIfsOverCollection(coll, valueExprRaw, criteriaExprRaw, vars, registry, path)
	case "MINIFS":
		if len(args) < 3 {
			return decimal.Zero, &EngineError{Code: "PARSE_ERROR", Path: path, Message: "MINIFS requires 3 arguments"}
		}
		criteriaExprRaw := strings.TrimSpace(args[2])
		return evalMinIfsOverCollection(coll, valueExprRaw, criteriaExprRaw, vars, registry, path)
	case "MAXIFS":
		if len(args) < 3 {
			return decimal.Zero, &EngineError{Code: "PARSE_ERROR", Path: path, Message: "MAXIFS requires 3 arguments"}
		}
		criteriaExprRaw := strings.TrimSpace(args[2])
		return evalMaxIfsOverCollection(coll, valueExprRaw, criteriaExprRaw, vars, registry, path)
	}
	return decimal.Zero, &EngineError{Code: "UNKNOWN_FUNCTION", Path: path, Message: fmt.Sprintf("unknown aggregate function %q", fnName)}
}

// evalScalarArg evaluates a non-collection argument to a decimal.
func evalScalarArg(arg string, vars map[string]any, registry map[string]domain.VariableDef, path string) (decimal.Decimal, error) {
	arg = strings.TrimSpace(arg)
	// Check if it's a plain variable reference.
	if key := extractVarKey(arg); key != "" {
		if v, ok := vars[key]; ok {
			return toDecimal(v)
		}
		return decimal.Zero, &EngineError{Code: "MISSING_REQUIRED_VAR", Path: path, Message: fmt.Sprintf("variable %q not found", key)}
	}
	// Try as a numeric literal.
	if d, err := decimal.NewFromString(arg); err == nil {
		return d, nil
	}
	// Evaluate as a sub-expression (e.g., aggregate result).
	if ContainsAggregate(arg) {
		return evalExprWithAggregates(arg, vars, registry, path)
	}
	// Evaluate as an arithmetic expression.
	normalised := NormalizeExpr(arg)
	env := newExprEnv(vars)
	return runFormulaExpr(normalised, env, path)
}

// evalSumOverCollection sums the valueExpr over all records.
func evalSumOverCollection(coll []map[string]any, valueExprRaw string, vars map[string]any, registry map[string]domain.VariableDef, path string) (decimal.Decimal, error) {
	sum := decimal.Zero
	for _, record := range coll {
		v, err := evalRecordExpr(valueExprRaw, record, vars, registry, path)
		if err != nil {
			return decimal.Zero, err
		}
		sum = sum.Add(v)
	}
	return sum, nil
}

// evalAverageOverCollection computes the mean of valueExpr over all records.
func evalAverageOverCollection(coll []map[string]any, valueExprRaw string, vars map[string]any, registry map[string]domain.VariableDef, path string) (decimal.Decimal, error) {
	if len(coll) == 0 {
		return decimal.Zero, &EngineError{Code: "EMPTY_AGGREGATE", Message: "AVERAGE over empty collection"}
	}
	sum := decimal.Zero
	count := 0
	for _, record := range coll {
		v, err := evalRecordExpr(valueExprRaw, record, vars, registry, path)
		if err != nil {
			return decimal.Zero, err
		}
		sum = sum.Add(v)
		count++
	}
	return sum.DivRound(decimal.NewFromInt(int64(count)), int32(DecimalScale)), nil
}

// evalMinOverCollection returns the minimum valueExpr over all records.
func evalMinOverCollection(coll []map[string]any, valueExprRaw string, vars map[string]any, registry map[string]domain.VariableDef, path string) (decimal.Decimal, error) {
	if len(coll) == 0 {
		return decimal.Zero, &EngineError{Code: "EMPTY_AGGREGATE", Message: "MIN over empty collection"}
	}
	var minVal decimal.Decimal
	first := true
	for _, record := range coll {
		v, err := evalRecordExpr(valueExprRaw, record, vars, registry, path)
		if err != nil {
			return decimal.Zero, err
		}
		if first || v.LessThan(minVal) {
			minVal = v
			first = false
		}
	}
	return minVal, nil
}

// evalMaxOverCollection returns the maximum valueExpr over all records.
func evalMaxOverCollection(coll []map[string]any, valueExprRaw string, vars map[string]any, registry map[string]domain.VariableDef, path string) (decimal.Decimal, error) {
	if len(coll) == 0 {
		return decimal.Zero, &EngineError{Code: "EMPTY_AGGREGATE", Message: "MAX over empty collection"}
	}
	var maxVal decimal.Decimal
	first := true
	for _, record := range coll {
		v, err := evalRecordExpr(valueExprRaw, record, vars, registry, path)
		if err != nil {
			return decimal.Zero, err
		}
		if first || v.GreaterThan(maxVal) {
			maxVal = v
			first = false
		}
	}
	return maxVal, nil
}

// evalSumIfsOverCollection sums valueExpr over records where criteriaExpr is true.
func evalSumIfsOverCollection(coll []map[string]any, valueExprRaw, criteriaExprRaw string, vars map[string]any, registry map[string]domain.VariableDef, path string) (decimal.Decimal, error) {
	sum := decimal.Zero
	for _, record := range coll {
		ok, err := evalRecordBoolExpr(criteriaExprRaw, record, vars, registry, path)
		if err != nil {
			return decimal.Zero, err
		}
		if !ok {
			continue
		}
		v, err := evalRecordExpr(valueExprRaw, record, vars, registry, path)
		if err != nil {
			return decimal.Zero, err
		}
		sum = sum.Add(v)
	}
	return sum, nil
}

// evalAverageIfsOverCollection computes the mean of valueExpr over matching records.
func evalAverageIfsOverCollection(coll []map[string]any, valueExprRaw, criteriaExprRaw string, vars map[string]any, registry map[string]domain.VariableDef, path string) (decimal.Decimal, error) {
	sum := decimal.Zero
	count := 0
	for _, record := range coll {
		ok, err := evalRecordBoolExpr(criteriaExprRaw, record, vars, registry, path)
		if err != nil {
			return decimal.Zero, err
		}
		if !ok {
			continue
		}
		v, err := evalRecordExpr(valueExprRaw, record, vars, registry, path)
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

// evalMinIfsOverCollection returns the minimum valueExpr over matching records.
func evalMinIfsOverCollection(coll []map[string]any, valueExprRaw, criteriaExprRaw string, vars map[string]any, registry map[string]domain.VariableDef, path string) (decimal.Decimal, error) {
	var minVal decimal.Decimal
	first := true
	for _, record := range coll {
		ok, err := evalRecordBoolExpr(criteriaExprRaw, record, vars, registry, path)
		if err != nil {
			return decimal.Zero, err
		}
		if !ok {
			continue
		}
		v, err := evalRecordExpr(valueExprRaw, record, vars, registry, path)
		if err != nil {
			return decimal.Zero, err
		}
		if first || v.LessThan(minVal) {
			minVal = v
			first = false
		}
	}
	if first {
		return decimal.Zero, &EngineError{Code: "EMPTY_AGGREGATE", Message: "MINIFS matched zero records"}
	}
	return minVal, nil
}

// evalMaxIfsOverCollection returns the maximum valueExpr over matching records.
func evalMaxIfsOverCollection(coll []map[string]any, valueExprRaw, criteriaExprRaw string, vars map[string]any, registry map[string]domain.VariableDef, path string) (decimal.Decimal, error) {
	var maxVal decimal.Decimal
	first := true
	for _, record := range coll {
		ok, err := evalRecordBoolExpr(criteriaExprRaw, record, vars, registry, path)
		if err != nil {
			return decimal.Zero, err
		}
		if !ok {
			continue
		}
		v, err := evalRecordExpr(valueExprRaw, record, vars, registry, path)
		if err != nil {
			return decimal.Zero, err
		}
		if first || v.GreaterThan(maxVal) {
			maxVal = v
			first = false
		}
	}
	if first {
		return decimal.Zero, &EngineError{Code: "EMPTY_AGGREGATE", Message: "MAXIFS matched zero records"}
	}
	return maxVal, nil
}

// ─── Record expression evaluation ────────────────────────────────────────────

// evalRecordExpr evaluates an arithmetic expression over a single record.
// Field references of the form #.field are replaced with the record's value.
func evalRecordExpr(exprRaw string, record map[string]any, vars map[string]any, registry map[string]domain.VariableDef, path string) (decimal.Decimal, error) {
	// Replace #.field with the record's value for that field.
	expanded, err := expandRecordExpr(exprRaw, record, path)
	if err != nil {
		return decimal.Zero, err
	}
	// Normalise and evaluate as a formula.
	normalised := NormalizeExpr(expanded)
	env := newExprEnv(vars)
	return runFormulaExpr(normalised, env, path)
}

// evalRecordBoolExpr evaluates a boolean expression over a single record.
func evalRecordBoolExpr(exprRaw string, record map[string]any, vars map[string]any, registry map[string]domain.VariableDef, path string) (bool, error) {
	expanded, err := expandRecordExpr(exprRaw, record, path)
	if err != nil {
		return false, err
	}
	// Handle AND/OR composite criteria.
	expanded = strings.ReplaceAll(expanded, " AND ", " && ")
	expanded = strings.ReplaceAll(expanded, " and ", " && ")
	expanded = strings.ReplaceAll(expanded, " OR ", " || ")
	expanded = strings.ReplaceAll(expanded, " or ", " || ")

	normalised := NormalizeExpr(expanded)
	env := newExprEnv(vars)
	return runConditionExpr(normalised, env, path)
}

// hashFieldRegex matches #.fieldname inside aggregate expressions.
var hashFieldRegex = regexp.MustCompile(`#\.([A-Za-z_][A-Za-z0-9_]*)`)

// expandRecordExpr replaces #.field references with their decimal/string values.
func expandRecordExpr(exprRaw string, record map[string]any, path string) (string, error) {
	var expandErr error
	result := hashFieldRegex.ReplaceAllStringFunc(exprRaw, func(m string) string {
		fieldName := m[2:] // strip "#."
		val, ok := record[fieldName]
		if !ok {
			expandErr = &EngineError{
				Code:    "UNKNOWN_FIELD",
				Path:    path,
				Message: fmt.Sprintf("field %q not found in record", fieldName),
			}
			return "0"
		}
		switch v := val.(type) {
		case decimal.Decimal:
			s := v.StringFixed(DecimalScale)
			s = strings.TrimRight(s, "0")
			s = strings.TrimRight(s, ".")
			if s == "" || s == "-" {
				return "0"
			}
			return s
		case float64:
			d := decimal.NewFromFloat(v)
			s := d.StringFixed(DecimalScale)
			s = strings.TrimRight(s, "0")
			s = strings.TrimRight(s, ".")
			if s == "" || s == "-" {
				return "0"
			}
			return s
		case string:
			escaped := strings.ReplaceAll(v, `\`, `\\`)
			escaped = strings.ReplaceAll(escaped, `"`, `\"`)
			return `"` + escaped + `"`
		case int:
			return fmt.Sprintf("%d", v)
		case int64:
			return fmt.Sprintf("%d", v)
		default:
			return fmt.Sprintf("%v", v)
		}
	})
	if expandErr != nil {
		return "", expandErr
	}
	return result, nil
}

// ─── Utilities ────────────────────────────────────────────────────────────────

// extractVarKey extracts the variable key from a {key} placeholder.
var varKeyRegex = regexp.MustCompile(`^\{([A-Za-z_][A-Za-z0-9_]*)\}$`)

func extractVarKey(s string) string {
	s = strings.TrimSpace(s)
	m := varKeyRegex.FindStringSubmatch(s)
	if len(m) == 2 {
		return m[1]
	}
	return ""
}

// splitAggregateArgs splits the comma-separated arguments of an aggregate call.
// Respects parenthesis nesting AND string literals so commas inside strings or
// nested function calls are not treated as argument separators.
//
// e.g. SUMIFS({coll}, #.amount, #.tag == "a,b") splits into three arguments
// even though the third argument contains a comma inside the string "a,b".
func splitAggregateArgs(argsStr string) ([]string, error) {
	var args []string
	depth := 0
	inString := false
	var stringQuote byte
	start := 0

	for i := 0; i < len(argsStr); i++ {
		ch := argsStr[i]
		if inString {
			// Respect backslash escapes so `"a\"b"` doesn't terminate early.
			if ch == '\\' && i+1 < len(argsStr) {
				i++ // skip the next char verbatim
				continue
			}
			if ch == stringQuote {
				inString = false
			}
			continue
		}
		switch ch {
		case '"', '\'':
			inString = true
			stringQuote = ch
		case '(':
			depth++
		case ')':
			depth--
			if depth < 0 {
				return nil, fmt.Errorf("unbalanced parentheses in aggregate args")
			}
		case ',':
			if depth == 0 {
				args = append(args, argsStr[start:i])
				start = i + 1
			}
		}
	}
	if inString {
		return nil, fmt.Errorf("unterminated string literal in aggregate args")
	}
	if depth != 0 {
		return nil, fmt.Errorf("unbalanced parentheses in aggregate args")
	}
	args = append(args, argsStr[start:])
	return args, nil
}

// toRecordList coerces the raw variable value to []map[string]any.
func toRecordList(raw any, varKey, path string) ([]map[string]any, error) {
	switch x := raw.(type) {
	case []map[string]any:
		return x, nil
	case []any:
		result := make([]map[string]any, len(x))
		for i, item := range x {
			m, ok := item.(map[string]any)
			if !ok {
				return nil, &EngineError{
					Code:    "TYPE_MISMATCH",
					Path:    path,
					Message: fmt.Sprintf("record_list variable %q: element %d is %T, expected object", varKey, i, item),
				}
			}
			result[i] = m
		}
		return result, nil
	case nil:
		return nil, nil
	}
	return nil, &EngineError{
		Code:    "TYPE_MISMATCH",
		Path:    path,
		Message: fmt.Sprintf("variable %q is not a record_list (got %T)", varKey, raw),
	}
}

// CoerceVars converts the raw payload vars map into a properly typed map.
// Float variables (and float fields in record_list) are converted to decimal.Decimal.
// Array string variables are coerced to []string.
// Missing required variables return an error.
func CoerceVars(
	payload map[string]any,
	registry map[string]domain.VariableDef,
) (map[string]any, error) {
	result := make(map[string]any, len(registry))

	// Apply defaults first.
	for key, vd := range registry {
		if vd.Default != nil {
			result[key] = vd.Default
		}
	}

	// Apply payload values.
	for key, val := range payload {
		result[key] = val
	}

	// Coerce and check required.
	var missingKeys []string
	for key, vd := range registry {
		rawVal, present := result[key]
		if !present || rawVal == nil {
			if vd.Required {
				missingKeys = append(missingKeys, key)
			}
			continue
		}

		coerced, err := coerceValue(rawVal, vd, key)
		if err != nil {
			return nil, err
		}
		result[key] = coerced
	}

	if len(missingKeys) > 0 {
		return nil, &EngineError{
			Code:    "MISSING_REQUIRED_VAR",
			Message: fmt.Sprintf("missing required variables: %s", strings.Join(missingKeys, ", ")),
		}
	}
	return result, nil
}

func coerceValue(raw any, vd domain.VariableDef, key string) (any, error) {
	switch vd.Type {
	case domain.VarTypeFloat:
		// Enum check: if the variable is an enum, verify the value is in the option set.
		if vd.IsEnum && len(vd.Options) > 0 {
			coerced, err := resolveEnumValue(raw, vd, key)
			if err != nil {
				return nil, err
			}
			return toDecimalSafe(coerced, key)
		}
		return toDecimalSafe(raw, key)

	case domain.VarTypeString:
		if vd.IsEnum && len(vd.Options) > 0 {
			return resolveEnumValue(raw, vd, key)
		}
		s, ok := raw.(string)
		if !ok {
			return nil, &EngineError{
				Code:    "TYPE_MISMATCH",
				Message: fmt.Sprintf("variable %q: expected string, got %T", key, raw),
			}
		}
		return s, nil

	case domain.VarTypeArrayString:
		return coerceArrayString(raw, key)

	case domain.VarTypeRecordList:
		return coerceRecordList(raw, vd, key)
	}
	return raw, nil
}

func toDecimalSafe(raw any, key string) (decimal.Decimal, error) {
	d, err := toDecimal(raw)
	if err != nil {
		return decimal.Zero, &EngineError{
			Code:    "TYPE_MISMATCH",
			Message: fmt.Sprintf("variable %q: cannot convert to decimal: %v", key, err),
		}
	}
	return d, nil
}

func coerceArrayString(raw any, key string) ([]string, error) {
	switch x := raw.(type) {
	case []string:
		return x, nil
	case []any:
		result := make([]string, len(x))
		for i, item := range x {
			s, ok := item.(string)
			if !ok {
				return nil, &EngineError{
					Code:    "TYPE_MISMATCH",
					Message: fmt.Sprintf("variable %q: array element %d is not a string", key, i),
				}
			}
			result[i] = s
		}
		return result, nil
	case nil:
		return []string{}, nil
	}
	return nil, &EngineError{
		Code:    "TYPE_MISMATCH",
		Message: fmt.Sprintf("variable %q: expected array_string, got %T", key, raw),
	}
}

func coerceRecordList(raw any, vd domain.VariableDef, key string) ([]map[string]any, error) {
	recs, err := toRecordList(raw, key, "")
	if err != nil {
		return nil, err
	}
	// Coerce each record's fields against the declared schema in vd.Fields.
	// Fields declared in vd.Fields are typed; any field NOT in the declared
	// schema is left as-is (forward-compat with payloads that carry extra
	// data — the aggregator simply won't reference it).
	declaredType := make(map[string]domain.VarType, len(vd.Fields))
	for _, f := range vd.Fields {
		declaredType[f.Key] = f.Type
	}
	result := make([]map[string]any, len(recs))
	for i, rec := range recs {
		coerced := make(map[string]any, len(rec))
		for k, v := range rec {
			ft, ok := declaredType[k]
			if !ok {
				// Undeclared field — pass through verbatim.
				coerced[k] = v
				continue
			}
			switch ft {
			case domain.VarTypeFloat:
				d, err := toDecimal(v)
				if err != nil {
					return nil, &EngineError{
						Code: "TYPE_MISMATCH",
						Message: fmt.Sprintf(
							"variable %q: record[%d].%s is declared float but the supplied value %v (%T) is not numeric",
							key, i, k, v, v,
						),
					}
				}
				coerced[k] = d
			case domain.VarTypeString:
				s, ok := v.(string)
				if !ok {
					return nil, &EngineError{
						Code: "TYPE_MISMATCH",
						Message: fmt.Sprintf(
							"variable %q: record[%d].%s is declared string but the supplied value %v (%T) is not a string",
							key, i, k, v, v,
						),
					}
				}
				coerced[k] = s
			default:
				// Other types not declared as legal record fields by SPEC §7.4,
				// but tolerate them by passing through if the validator allows.
				coerced[k] = v
			}
		}
		result[i] = coerced
	}
	return result, nil
}

// resolveEnumValue looks up an enum value given either the option key or value.
// Returns the option value (or the original if it directly matches a value).
func resolveEnumValue(raw any, vd domain.VariableDef, key string) (any, error) {
	// First try direct value match.
	for _, opt := range vd.Options {
		if optionValuesEqual(raw, opt.Value) {
			return opt.Value, nil
		}
	}
	// Try key match (convenience: caller sent the label).
	if rawStr, ok := raw.(string); ok {
		for _, opt := range vd.Options {
			if opt.Key == rawStr {
				return opt.Value, nil
			}
		}
	}
	return nil, &EngineError{
		Code:    "ENUM_VALUE_NOT_FOUND",
		Message: fmt.Sprintf("variable %q: value %v is not a valid enum option", key, raw),
	}
}

// optionValuesEqual matches a candidate value `a` against an enum option's
// declared value `b`. Two cases qualify as a match:
//
//  1. Both sides are strings and bytewise equal — used for enum_string.
//  2. Both sides parse as decimals and are numerically equal — used for
//     enum_float, including the common case where the caller serialised the
//     value as a string ("130") instead of a JSON number.
//
// We *do not* match a numeric `a` against a string `b` unless `b` is itself a
// numeric string; that's covered by case 2 because toDecimal accepts strings.
func optionValuesEqual(a, b any) bool {
	// Case 1: both strings → exact string match.
	if aStr, aIsStr := a.(string); aIsStr {
		if bStr, bIsStr := b.(string); bIsStr {
			return aStr == bStr
		}
		// `a` is a string but `b` isn't — fall through to numeric coercion
		// so "130" can match float64(130) for enum_float convenience.
	}

	// Case 2: numeric comparison via decimal. Handles mixed
	// int/int64/float64/decimal and numeric strings on either side.
	ad, err1 := toDecimal(a)
	bd, err2 := toDecimal(b)
	if err1 == nil && err2 == nil {
		return ad.Equal(bd)
	}
	return false
}
