// Package domain holds the core business types for the calculation engine.
// Types here are persistence-agnostic and transport-agnostic: handlers parse a
// DTO and construct a domain value; the data layer persists it. Validation
// rules belong in internal/validator, not here.
package domain

// VarType is the declared data type of a variable. Mirrors SPEC §7.4 / FR-17
// and FR-23. BUSINESS_CASE.md is the authority for the closed set.
type VarType string

const (
	VarTypeString      VarType = "string"
	VarTypeFloat       VarType = "float"
	VarTypeArrayString VarType = "array_string"
	VarTypeRecordList  VarType = "record_list"
)

// AllVarTypes is the closed set of valid variable types — used by the validator
// for the "INVALID_TYPE" check and by tests as an enumeration source.
var AllVarTypes = []VarType{VarTypeString, VarTypeFloat, VarTypeArrayString, VarTypeRecordList}

// IsValid reports whether the receiver is one of the declared variable types.
func (t VarType) IsValid() bool {
	switch t {
	case VarTypeString, VarTypeFloat, VarTypeArrayString, VarTypeRecordList:
		return true
	}
	return false
}

// EnumOption is one entry in a variable's enumeration list (FR-18).
//
// Key   — human label shown in UIs and returned by the External Integration
//
//	rule-detail endpoint (FR-22).
//
// Value — the value used in evaluation. Type must match the parent variable's
//
//	VarType (string / float / []string for array_string).
type EnumOption struct {
	Key   string `json:"key"`
	Value any    `json:"value"`
}

// RecordField declares one field of each record in a record_list, so aggregate
// expressions over the collection can be type-checked at save time.
type RecordField struct {
	Key  string  `json:"key"`
	Type VarType `json:"type"` // 'string' | 'float'
}

// VariableDef is the domain representation of one variable.
//
// DefaultPresent distinguishes "no default supplied" (omit on render) from
// "default explicitly set to JSON null" (render as null). Without it the two
// states collapse into a single nil Default and the round-trip is lossy.
//
// Description is free text (max 2000 chars) authored by the rule designer.
//
// Elements is the closed set of allowed string values for an array_string
// variable (shown as the "elements" list in the mockup's Variables tab).
// It is non-empty if and only if Type == VarTypeArrayString. For all other
// types it must be nil/empty. The validator enforces this invariant at
// save time.
type VariableDef struct {
	ID             string        // empty until persisted; UUID on read
	DefinitionID   string        // owning definition; immutable after create
	Key            string        // immutable after create; ^[a-z][a-z0-9_]{0,62}$
	Name           string        // 1..200 chars
	Description    string        // free text up to 2000 chars
	Type           VarType       // immutable after create
	Required       bool          // resolution semantics — see SPEC §10
	Default        any           // typed per Type; nil if not set or explicit null
	DefaultPresent bool          // see comment above
	IsEnum         bool          // true ⇒ Options non-empty
	Options        []EnumOption  // ordered by sort_order; empty unless IsEnum
	Fields         []RecordField // ordered by sort_order; empty unless Type == record_list
	Elements       []string      // non-empty iff Type == VarTypeArrayString; the allowed element values
	CreatedAt      string        // RFC3339; rendered for clients but not authored
}
