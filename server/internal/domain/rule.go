// Package domain — rule tree types. Mirrors SPEC §7.
// These types are persistence-agnostic and transport-agnostic. They are serialised
// to/from JSONB in definition_version.rule_tree and validated by internal/validator.
package domain

import (
	"encoding/json"
	"fmt"
)

// RuleKind identifies which branch of the RuleNode tagged union is active.
type RuleKind string

const (
	KindFormula     RuleKind = "formula"
	KindFormulaRef  RuleKind = "formula_ref"
	KindConditional RuleKind = "conditional"
)

// CondKind identifies which branch of the Condition tagged union is active.
type CondKind string

const (
	CondKindComparison CondKind = "comparison"
	CondKindGroup      CondKind = "group"
)

// RuleNode is the recursive tagged union that forms the rule tree.
// Exactly one of Formula / FormulaRef / Conditional must be set, selected by Kind.
type RuleNode struct {
	Kind        RuleKind     `json:"kind"`
	Formula     *FormulaBody `json:"formula,omitempty"`
	FormulaRef  *string      `json:"formulaRef,omitempty"`
	Conditional *Conditional `json:"conditional,omitempty"`
}

// FormulaBody holds a leaf arithmetic expression.
type FormulaBody struct {
	// Expr is the raw user-authored formula, e.g. "({var_a} * {var_b})^2".
	// Variable placeholders are written as {key}; the compiler normalises them.
	Expr string `json:"expr"`
}

// Conditional is an ordered list of branches plus a required else body.
type Conditional struct {
	Branches []Branch  `json:"branches"`
	Else     *RuleNode `json:"else"`
}

// Branch is one (condition → body) pair inside a Conditional.
type Branch struct {
	Condition Condition `json:"condition"`
	Body      RuleNode  `json:"body"`
}

// Condition is the recursive tagged union for boolean expressions.
type Condition struct {
	Kind       CondKind      `json:"kind"`
	Comparison *Comparison   `json:"comparison,omitempty"`
	Group      *LogicalGroup `json:"group,omitempty"`
}

// Comparison is a leaf condition: left op right.
// Op is one of: ==  !=  <  <=  >  >=  IN  IS
type Comparison struct {
	Left  Operand `json:"left"`
	Op    string  `json:"op"`
	Right Operand `json:"right"`
}

// LogicalGroup combines child conditions with AND or OR.
type LogicalGroup struct {
	Op       string      `json:"op"`       // "AND" | "OR"
	Children []Condition `json:"children"` // must be non-empty
}

// Operand is one side of a Comparison: a variable reference, a single literal,
// or a literal list (for IN/IS right-hand sides).
//
// Exactly one of Var / Lit / Lits should be non-nil; validation enforces this.
// Lit holds float64 (for numeric) or string literals as decoded from JSON.
// Lits holds []any where each element is float64 or string.
type Operand struct {
	Var  *string `json:"var,omitempty"`
	Lit  *any    `json:"lit,omitempty"`
	Lits *[]any  `json:"lits,omitempty"`
}

// ─── Validate ────────────────────────────────────────────────────────────────

// Validate returns structural FieldErrors for this node (recursive).
// path is the JSON-pointer-ish path prefix, e.g. "conditional.branches[0].body".
// Registry is not checked here — that belongs to validator.ValidateRuleTree.
func (n *RuleNode) Validate(path string) []FieldError {
	if n == nil {
		return []FieldError{{Path: path, Code: "MISSING_NODE", Message: "rule node is required"}}
	}
	var set int
	if n.Formula != nil {
		set++
	}
	if n.FormulaRef != nil {
		set++
	}
	if n.Conditional != nil {
		set++
	}
	if set != 1 {
		return []FieldError{{
			Path:    path + ".kind",
			Code:    "INVALID_RULE_NODE",
			Message: fmt.Sprintf("exactly one of formula/formulaRef/conditional must be set, got %d", set),
		}}
	}
	switch n.Kind {
	case KindFormula:
		if n.Formula == nil {
			return []FieldError{{Path: path, Code: "INVALID_RULE_NODE", Message: "kind is 'formula' but formula field is missing"}}
		}
		if n.Formula.Expr == "" {
			return []FieldError{{Path: path + ".formula.expr", Code: "MISSING_FIELD", Message: "formula.expr is required"}}
		}
	case KindFormulaRef:
		if n.FormulaRef == nil || *n.FormulaRef == "" {
			return []FieldError{{Path: path + ".formulaRef", Code: "MISSING_FIELD", Message: "formulaRef is required"}}
		}
	case KindConditional:
		if n.Conditional == nil {
			return []FieldError{{Path: path, Code: "INVALID_RULE_NODE", Message: "kind is 'conditional' but conditional field is missing"}}
		}
		return n.Conditional.validate(path + ".conditional")
	case "":
		return []FieldError{{Path: path + ".kind", Code: "MISSING_FIELD", Message: "kind is required"}}
	default:
		return []FieldError{{Path: path + ".kind", Code: "INVALID_RULE_NODE",
			Message: fmt.Sprintf("unknown kind %q; must be formula, formulaRef, or conditional", n.Kind)}}
	}
	return nil
}

func (c *Conditional) validate(path string) []FieldError {
	var errs []FieldError
	if len(c.Branches) == 0 {
		errs = append(errs, FieldError{Path: path + ".branches", Code: "MISSING_FIELD", Message: "conditional requires at least one branch"})
	}
	for i, b := range c.Branches {
		bp := fmt.Sprintf("%s.branches[%d]", path, i)
		errs = append(errs, b.Condition.validate(bp+".condition")...)
		errs = append(errs, b.Body.Validate(bp+".body")...)
	}
	if c.Else == nil {
		errs = append(errs, FieldError{Path: path + ".else", Code: "MISSING_FIELD", Message: "conditional requires an else branch"})
	} else {
		errs = append(errs, c.Else.Validate(path+".else")...)
	}
	return errs
}

func (c *Condition) validate(path string) []FieldError {
	switch c.Kind {
	case CondKindComparison:
		if c.Comparison == nil {
			return []FieldError{{Path: path, Code: "INVALID_CONDITION", Message: "kind is 'comparison' but comparison field is missing"}}
		}
		return c.Comparison.validate(path + ".comparison")
	case CondKindGroup:
		if c.Group == nil {
			return []FieldError{{Path: path, Code: "INVALID_CONDITION", Message: "kind is 'group' but group field is missing"}}
		}
		return c.Group.validate(path + ".group")
	case "":
		return []FieldError{{Path: path + ".kind", Code: "MISSING_FIELD", Message: "condition kind is required"}}
	default:
		return []FieldError{{Path: path + ".kind", Code: "INVALID_CONDITION",
			Message: fmt.Sprintf("unknown condition kind %q", c.Kind)}}
	}
}

func (cmp *Comparison) validate(path string) []FieldError {
	var errs []FieldError
	if cmp.Op == "" {
		errs = append(errs, FieldError{Path: path + ".op", Code: "MISSING_FIELD", Message: "comparison op is required"})
	}
	leftSet := 0
	if cmp.Left.Var != nil {
		leftSet++
	}
	if cmp.Left.Lit != nil {
		leftSet++
	}
	if cmp.Left.Lits != nil {
		leftSet++
	}
	if leftSet != 1 {
		errs = append(errs, FieldError{Path: path + ".left", Code: "INVALID_OPERAND",
			Message: "operand must have exactly one of var/lit/lits"})
	}
	rightSet := 0
	if cmp.Right.Var != nil {
		rightSet++
	}
	if cmp.Right.Lit != nil {
		rightSet++
	}
	if cmp.Right.Lits != nil {
		rightSet++
	}
	if rightSet != 1 {
		errs = append(errs, FieldError{Path: path + ".right", Code: "INVALID_OPERAND",
			Message: "operand must have exactly one of var/lit/lits"})
	}
	return errs
}

func (g *LogicalGroup) validate(path string) []FieldError {
	var errs []FieldError
	if g.Op != "AND" && g.Op != "OR" {
		errs = append(errs, FieldError{Path: path + ".op", Code: "INVALID_LOGICAL_OP",
			Message: fmt.Sprintf("logical group op must be AND or OR, got %q", g.Op)})
	}
	if len(g.Children) < 2 {
		errs = append(errs, FieldError{Path: path + ".children", Code: "MISSING_FIELD",
			Message: "logical group requires at least 2 children"})
	}
	for i, child := range g.Children {
		errs = append(errs, child.validate(fmt.Sprintf("%s.children[%d]", path, i))...)
	}
	return errs
}

// FieldError is a structural validation error with a path, code, and message.
// This mirrors validator.FieldError but lives in domain to avoid an import cycle
// (validator imports domain; domain must not import validator).
type FieldError struct {
	Path    string `json:"path"`
	Code    string `json:"code"`
	Message string `json:"message"`
}

// MarshalJSON for Operand to handle the *any correctly.
func (o Operand) MarshalJSON() ([]byte, error) {
	m := make(map[string]any)
	if o.Var != nil {
		m["var"] = *o.Var
	}
	if o.Lit != nil {
		m["lit"] = *o.Lit
	}
	if o.Lits != nil {
		m["lits"] = *o.Lits
	}
	return json.Marshal(m)
}

// UnmarshalJSON for Operand to handle *any correctly.
func (o *Operand) UnmarshalJSON(data []byte) error {
	var m map[string]json.RawMessage
	if err := json.Unmarshal(data, &m); err != nil {
		return err
	}
	if raw, ok := m["var"]; ok {
		var s string
		if err := json.Unmarshal(raw, &s); err != nil {
			return fmt.Errorf("operand.var: %w", err)
		}
		o.Var = &s
	}
	if raw, ok := m["lit"]; ok {
		var v any
		if err := json.Unmarshal(raw, &v); err != nil {
			return fmt.Errorf("operand.lit: %w", err)
		}
		o.Lit = &v
	}
	if raw, ok := m["lits"]; ok {
		var vs []any
		if err := json.Unmarshal(raw, &vs); err != nil {
			return fmt.Errorf("operand.lits: %w", err)
		}
		o.Lits = &vs
	}
	return nil
}
