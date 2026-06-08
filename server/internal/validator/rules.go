package validator

import (
	"fmt"
	"strings"

	"github.com/mekari/calculation-engine/server/internal/domain"
	"github.com/mekari/calculation-engine/server/internal/engine"
)

// Rule tree validation error codes.
const (
	CodeUnknownVariable    = "UNKNOWN_VARIABLE"
	CodeTypeError          = "TYPE_ERROR"
	CodeOperatorNotAllowed = "OPERATOR_NOT_ALLOWED"
	CodeEnumValueNotInSet  = "ENUM_VALUE_NOT_IN_SET"
	CodeCycle              = "CYCLE"
	CodeMissingElse        = "MISSING_ELSE"
	CodeEmptyBranches      = "EMPTY_BRANCHES"
	CodeInvalidNodeKind    = "INVALID_NODE_KIND"
	CodeCompileError       = "COMPILE_ERROR"
	CodeMaxDepth           = "MAX_DEPTH"
)

const maxTreeDepth = 20

// ValidateRuleTree runs the six-step save-time validation against a rule tree.
// registry is the set of variables declared for this definition.
// Returns all validation errors found (never stops at the first).
func ValidateRuleTree(node *domain.RuleNode, registry map[string]domain.VariableDef) []FieldError {
	if node == nil {
		return []FieldError{{Path: "root", Code: CodeInvalidNodeKind, Message: "rule tree is nil"}}
	}
	var errs []FieldError
	// Step 1-2: normalize + compile check (done inside evalNode visitor).
	// Step 3: reference check + step 4: type/operator check combined in walkNode.
	// Step 5: cycle detection (formulaRef graph) — not implemented for beta
	//         since formulaRef resolution requires DB access; handled at publish handler level.
	errs = append(errs, walkNode(node, registry, "root", 0)...)
	return errs
}

func walkNode(node *domain.RuleNode, registry map[string]domain.VariableDef, path string, depth int) []FieldError {
	if depth > maxTreeDepth {
		return []FieldError{{Path: path, Code: CodeMaxDepth, Message: fmt.Sprintf("nesting depth exceeds maximum %d", maxTreeDepth)}}
	}
	switch node.Kind {
	case domain.KindFormula:
		if node.Formula == nil {
			return []FieldError{{Path: path + ".formula", Code: CodeInvalidNodeKind, Message: "formula node missing formula body"}}
		}
		return validateFormula(node.Formula.Expr, registry, path+".formula")
	case domain.KindFormulaRef:
		if node.FormulaRef == nil || *node.FormulaRef == "" {
			return []FieldError{{Path: path + ".formulaRef", Code: CodeInvalidNodeKind, Message: "formula_ref node missing formulaRef value"}}
		}
		return nil // resolved at publish time; not validated here
	case domain.KindConditional:
		if node.Conditional == nil {
			return []FieldError{{Path: path + ".conditional", Code: CodeInvalidNodeKind, Message: "conditional node missing conditional body"}}
		}
		return walkConditional(node.Conditional, registry, path+".conditional", depth)
	case "":
		return []FieldError{{Path: path, Code: CodeInvalidNodeKind, Message: "rule node kind is empty"}}
	default:
		return []FieldError{{Path: path, Code: CodeInvalidNodeKind, Message: fmt.Sprintf("unknown rule node kind %q", node.Kind)}}
	}
}

func walkConditional(cond *domain.Conditional, registry map[string]domain.VariableDef, path string, depth int) []FieldError {
	var errs []FieldError

	if len(cond.Branches) == 0 {
		errs = append(errs, FieldError{Path: path + ".branches", Code: CodeEmptyBranches, Message: "conditional must have at least one branch"})
	}
	for i, branch := range cond.Branches {
		bp := fmt.Sprintf("%s.branches[%d]", path, i)
		errs = append(errs, walkCondition(branch.Condition, registry, bp+".condition")...)
		errs = append(errs, walkNode(&branch.Body, registry, bp+".body", depth+1)...)
	}

	if cond.Else == nil {
		errs = append(errs, FieldError{Path: path + ".else", Code: CodeMissingElse, Message: "conditional must have an else branch"})
	} else {
		errs = append(errs, walkNode(cond.Else, registry, path+".else", depth+1)...)
	}
	return errs
}

func walkCondition(cond domain.Condition, registry map[string]domain.VariableDef, path string) []FieldError {
	switch cond.Kind {
	case domain.CondKindComparison:
		if cond.Comparison == nil {
			return []FieldError{{Path: path, Code: CodeInvalidNodeKind, Message: "comparison condition missing comparison"}}
		}
		return validateComparison(*cond.Comparison, registry, path)
	case domain.CondKindGroup:
		if cond.Group == nil {
			return []FieldError{{Path: path, Code: CodeInvalidNodeKind, Message: "group condition missing group"}}
		}
		return walkGroup(*cond.Group, registry, path)
	case "":
		return []FieldError{{Path: path, Code: CodeInvalidNodeKind, Message: "condition kind is empty"}}
	default:
		return []FieldError{{Path: path, Code: CodeInvalidNodeKind, Message: fmt.Sprintf("unknown condition kind %q", cond.Kind)}}
	}
}

func walkGroup(g domain.LogicalGroup, registry map[string]domain.VariableDef, path string) []FieldError {
	var errs []FieldError
	if g.Op != "AND" && g.Op != "OR" {
		errs = append(errs, FieldError{Path: path + ".op", Code: CodeInvalidNodeKind, Message: fmt.Sprintf("logical group op must be AND or OR, got %q", g.Op)})
	}
	if len(g.Children) == 0 {
		errs = append(errs, FieldError{Path: path + ".children", Code: CodeEmptyBranches, Message: "logical group must have at least one child"})
	}
	for i, child := range g.Children {
		errs = append(errs, walkCondition(child, registry, fmt.Sprintf("%s.children[%d]", path, i))...)
	}
	return errs
}

// validateFormula validates a formula expression string:
// 1. Checks all {var} references exist in the registry.
// 2. Checks variables used in arithmetic are float (not string/array_string).
// 3. Attempts to compile the normalised expression via expr-lang.
func validateFormula(expr string, registry map[string]domain.VariableDef, path string) []FieldError {
	var errs []FieldError

	// Extract all {var} references.
	refs := extractVarRefs(expr)
	for _, ref := range refs {
		vd, ok := registry[ref]
		if !ok {
			errs = append(errs, FieldError{
				Path:    path,
				Code:    CodeUnknownVariable,
				Message: fmt.Sprintf("Variable %q is not in this rule's registry. Add it to the rule's variables before referencing it in the formula.", ref),
			})
			continue
		}
		if vd.Type == domain.VarTypeArrayString {
			errs = append(errs, FieldError{
				Path:    path,
				Code:    CodeOperatorNotAllowed,
				Message: fmt.Sprintf("Variable %q is an array_string and cannot be used in arithmetic. Use it in a condition with IN or IS instead.", ref),
			})
		} else if vd.Type == domain.VarTypeString {
			errs = append(errs, FieldError{
				Path:    path,
				Code:    CodeOperatorNotAllowed,
				Message: fmt.Sprintf("Variable %q is a string and cannot be used in arithmetic. Use it in a condition with == or != instead.", ref),
			})
		} else if vd.Type == domain.VarTypeRecordList {
			if !engine.ContainsAggregate(expr) {
				errs = append(errs, FieldError{
					Path:    path,
					Code:    CodeOperatorNotAllowed,
					Message: fmt.Sprintf("Variable %q is a record_list and can only be used inside aggregate functions (SUM, AVERAGE, MIN, MAX, SUMIFS, AVERAGEIFS, MINIFS, MAXIFS).", ref),
				})
			}
		}
	}

	// If there are reference errors, skip compilation (it would fail noisily).
	if len(errs) > 0 {
		return errs
	}

	// Aggregate formulas (SUM, AVERAGE, SUMIFS, …) are evaluated procedurally at
	// runtime: #.field references are expanded per-record before expr-lang sees
	// the expression. Attempting to compile them here would fail because expr-lang
	// does not understand the #.field syntax. Skip compilation for these; any
	// structural errors will surface at evaluation time.
	if engine.ContainsAggregate(expr) {
		return errs
	}

	// Build a minimal fake registry (just types) and try to compile.
	_, compErr := engine.CompileFormula(expr)
	if compErr != nil {
		errs = append(errs, FieldError{
			Path:    path,
			Code:    CodeCompileError,
			Message: compErr.Error(),
		})
	}
	return errs
}

// validateComparison validates a comparison:
// - Left operand variable exists in registry.
// - Operator is valid for the variable's type.
// - Right operand literal is type-compatible with the variable.
// - For enum variables, literal must be one of the declared option values.
func validateComparison(cmp domain.Comparison, registry map[string]domain.VariableDef, path string) []FieldError {
	var errs []FieldError

	// Validate left operand variable reference.
	if cmp.Left.Var == nil {
		errs = append(errs, FieldError{Path: path + ".left", Code: CodeInvalidNodeKind, Message: "comparison left operand must be a variable reference"})
		return errs
	}
	varKey := *cmp.Left.Var
	vd, ok := registry[varKey]
	if !ok {
		errs = append(errs, FieldError{
			Path:    path + ".left",
			Code:    CodeUnknownVariable,
			Message: fmt.Sprintf("Variable %q is not in this rule's registry. Add it to the rule's variables before referencing it in the condition.", varKey),
		})
		return errs
	}

	// Validate operator for variable type.
	errs = append(errs, validateOperatorForType(cmp.Op, vd.Type, varKey, path+".op")...)
	if len(errs) > 0 {
		return errs
	}

	// Validate right operand type compatibility.
	switch cmp.Op {
	case "IN", "IS":
		// Right side must be a literal or literal list of strings.
		if cmp.Right.Lits != nil {
			for i, lit := range *cmp.Right.Lits {
				litPath := fmt.Sprintf("%s.right.lits[%d]", path, i)
				if _, ok := lit.(string); !ok {
					errs = append(errs, FieldError{
						Path:    litPath,
						Code:    CodeTypeError,
						Message: fmt.Sprintf("IN/IS literal must be a string, got %T", lit),
					})
				}
			}
		} else if cmp.Right.Lit != nil {
			if _, ok := (*cmp.Right.Lit).(string); !ok {
				errs = append(errs, FieldError{
					Path:    path + ".right.lit",
					Code:    CodeTypeError,
					Message: fmt.Sprintf("IN/IS literal must be a string, got %T", *cmp.Right.Lit),
				})
			}
		} else {
			errs = append(errs, FieldError{Path: path + ".right", Code: CodeInvalidNodeKind, Message: "IN/IS right operand must be a literal or literal list"})
		}
		return errs
	default:
		// Scalar comparison: right must be a single literal.
		if cmp.Right.Lit == nil {
			errs = append(errs, FieldError{
				Path:    path + ".right",
				Code:    CodeInvalidNodeKind,
				Message: fmt.Sprintf("comparison right operand must be a literal for operator %q", cmp.Op),
			})
			return errs
		}
		errs = append(errs, validateLiteralType(*cmp.Right.Lit, vd, path+".right.lit")...)
	}
	return errs
}

// validateOperatorForType checks that the operator is valid for the variable's type.
// string: == != only
// float: == != < <= > >=
// array_string: IN IS only; nothing else
// record_list: no direct operators
func validateOperatorForType(op string, vt domain.VarType, varKey, path string) []FieldError {
	switch vt {
	case domain.VarTypeString:
		if op != "==" && op != "!=" {
			return []FieldError{{
				Path:    path,
				Code:    CodeOperatorNotAllowed,
				Message: fmt.Sprintf("Operator %q is not valid for string variable %q. Use == or !=.", op, varKey),
			}}
		}
	case domain.VarTypeFloat:
		switch op {
		case "==", "!=", "<", "<=", ">", ">=":
		default:
			return []FieldError{{
				Path:    path,
				Code:    CodeOperatorNotAllowed,
				Message: fmt.Sprintf("Operator %q is not valid for float variable %q. Use ==, !=, <, <=, >, or >=.", op, varKey),
			}}
		}
	case domain.VarTypeArrayString:
		if op != "IN" && op != "IS" {
			return []FieldError{{
				Path:    path,
				Code:    CodeOperatorNotAllowed,
				Message: fmt.Sprintf("Operator %q is not valid for array_string variable %q. Use IN (matches any of) or IS (contains all of).", op, varKey),
			}}
		}
	case domain.VarTypeRecordList:
		return []FieldError{{
			Path:    path,
			Code:    CodeOperatorNotAllowed,
			Message: fmt.Sprintf("Variable %q is a record_list and cannot be used directly in a condition. Use it inside an aggregate function (SUMIFS, MINIFS, …) that returns a number, then compare that number.", varKey),
		}}
	}
	return nil
}

// validateLiteralType checks the literal's type matches the variable's declared type,
// and for enum variables, that the literal is one of the declared option values.
func validateLiteralType(lit any, vd domain.VariableDef, path string) []FieldError {
	switch vd.Type {
	case domain.VarTypeString:
		if _, ok := lit.(string); !ok {
			return []FieldError{{
				Path:    path,
				Code:    CodeTypeError,
				Message: fmt.Sprintf("Comparison literal for string variable %q must be a string. Wrap it in quotes (e.g. \"premium\").", vd.Key),
			}}
		}
		if vd.IsEnum && len(vd.Options) > 0 {
			if !isEnumValue(lit, vd.Options) {
				return []FieldError{{
					Path:    path,
					Code:    CodeEnumValueNotInSet,
					Message: fmt.Sprintf("Literal %q is not one of the declared options for enum variable %q. Allowed values: %s.", lit, vd.Key, enumOptionList(vd.Options)),
				}}
			}
		}
	case domain.VarTypeFloat:
		switch lit.(type) {
		case float64, int, int32, int64:
		default:
			return []FieldError{{
				Path:    path,
				Code:    CodeTypeError,
				Message: fmt.Sprintf("Comparison literal for float variable %q must be numeric (e.g. 1.5).", vd.Key),
			}}
		}
		if vd.IsEnum && len(vd.Options) > 0 {
			if !isEnumValue(lit, vd.Options) {
				return []FieldError{{
					Path:    path,
					Code:    CodeEnumValueNotInSet,
					Message: fmt.Sprintf("Literal %v is not one of the declared options for enum variable %q. Allowed values: %s.", lit, vd.Key, enumOptionList(vd.Options)),
				}}
			}
		}
	}
	return nil
}

// isEnumValue returns true if lit equals the Value of any option in opts.
func isEnumValue(lit any, opts []domain.EnumOption) bool {
	for _, opt := range opts {
		if optionValuesEqualForValidator(lit, opt.Value) {
			return true
		}
	}
	return false
}

// enumOptionList renders the option values as a human-readable list for error
// messages — `"premium", "standard"` for strings, `130, 110, 100` for numbers.
func enumOptionList(opts []domain.EnumOption) string {
	parts := make([]string, len(opts))
	for i, opt := range opts {
		switch v := opt.Value.(type) {
		case string:
			parts[i] = fmt.Sprintf("%q", v)
		default:
			parts[i] = fmt.Sprintf("%v", v)
		}
	}
	return strings.Join(parts, ", ")
}

// optionValuesEqualForValidator compares a comparison literal to an option value
// numerically (for float enums) or by string equality.
func optionValuesEqualForValidator(a, b any) bool {
	if as, ok := a.(string); ok {
		if bs, ok := b.(string); ok {
			return as == bs
		}
		return false
	}
	// Numeric: convert both to float64 for comparison.
	af, aOk := toFloat64(a)
	bf, bOk := toFloat64(b)
	return aOk && bOk && af == bf
}

func toFloat64(v any) (float64, bool) {
	switch x := v.(type) {
	case float64:
		return x, true
	case int:
		return float64(x), true
	case int32:
		return float64(x), true
	case int64:
		return float64(x), true
	}
	return 0, false
}

// extractVarRefs returns the set of variable names referenced in an expression
// (looking for {var_name} placeholders).
func extractVarRefs(expr string) []string {
	var refs []string
	seen := make(map[string]bool)
	i := 0
	for i < len(expr) {
		if expr[i] == '{' {
			j := i + 1
			for j < len(expr) && expr[j] != '}' {
				j++
			}
			if j < len(expr) {
				ref := expr[i+1 : j]
				if isValidVarKey(ref) && !seen[ref] {
					refs = append(refs, ref)
					seen[ref] = true
				}
			}
			i = j + 1
		} else {
			i++
		}
	}
	return refs
}

// isValidVarKey validates an identifier name: [a-zA-Z_][a-zA-Z0-9_]*.
func isValidVarKey(s string) bool {
	if len(s) == 0 {
		return false
	}
	for i, ch := range s {
		if i == 0 {
			if !isLetter(ch) && ch != '_' {
				return false
			}
		} else {
			if !isLetter(ch) && !isDigit2(ch) && ch != '_' {
				return false
			}
		}
	}
	return true
}

func isLetter(ch rune) bool {
	return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z')
}

func isDigit2(ch rune) bool {
	return ch >= '0' && ch <= '9'
}

// BuildRegistry converts a list of VariableDef into a keyed map.
func BuildRegistry(vars []domain.VariableDef) map[string]domain.VariableDef {
	reg := make(map[string]domain.VariableDef, len(vars))
	for _, v := range vars {
		reg[v.Key] = v
	}
	return reg
}

// ExtractReferencedVars returns the sorted list of variable keys referenced
// anywhere in the rule tree (formulas + conditions).
func ExtractReferencedVars(node *domain.RuleNode) []string {
	seen := make(map[string]bool)
	collectVarRefs(node, seen)
	keys := make([]string, 0, len(seen))
	for k := range seen {
		keys = append(keys, k)
	}
	// Deterministic order.
	sortStrings(keys)
	return keys
}

func collectVarRefs(node *domain.RuleNode, seen map[string]bool) {
	if node == nil {
		return
	}
	switch node.Kind {
	case domain.KindFormula:
		if node.Formula != nil {
			for _, ref := range extractVarRefs(node.Formula.Expr) {
				seen[ref] = true
			}
		}
	case domain.KindConditional:
		if node.Conditional == nil {
			return
		}
		for _, branch := range node.Conditional.Branches {
			collectConditionRefs(branch.Condition, seen)
			collectVarRefs(&branch.Body, seen)
		}
		if node.Conditional.Else != nil {
			collectVarRefs(node.Conditional.Else, seen)
		}
	}
}

func collectConditionRefs(cond domain.Condition, seen map[string]bool) {
	switch cond.Kind {
	case domain.CondKindComparison:
		if cond.Comparison != nil && cond.Comparison.Left.Var != nil {
			seen[*cond.Comparison.Left.Var] = true
		}
	case domain.CondKindGroup:
		if cond.Group != nil {
			for _, child := range cond.Group.Children {
				collectConditionRefs(child, seen)
			}
		}
	}
}

func sortStrings(ss []string) {
	// Insertion sort — deterministic, stable, fine for small slices.
	for i := 1; i < len(ss); i++ {
		for j := i; j > 0 && ss[j] < ss[j-1]; j-- {
			ss[j], ss[j-1] = ss[j-1], ss[j]
		}
	}
}

// ValidateExpressionRefs checks that all {var} references in a raw expression
// are present in the registry. Used for quick expression-level checks without
// full tree validation.
func ValidateExpressionRefs(expr string, registry map[string]domain.VariableDef) []FieldError {
	var errs []FieldError
	for _, ref := range extractVarRefs(expr) {
		if _, ok := registry[ref]; !ok {
			errs = append(errs, FieldError{
				Path:    "expr",
				Code:    CodeUnknownVariable,
				Message: fmt.Sprintf("variable %q not in registry", ref),
			})
		}
	}
	return errs
}

// containsIgnoreCase checks if a string contains a substring, case-insensitive.
func containsIgnoreCase(s, sub string) bool {
	return strings.Contains(strings.ToLower(s), strings.ToLower(sub))
}

// suppress unused import warning — strings is used above
var _ = containsIgnoreCase
