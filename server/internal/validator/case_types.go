package validator

// CaseType DTOs and validation for POST/PUT /v1/case-types.
//
// Error codes:
//   INVALID_KEY           — key missing or fails regex
//   INVALID_NAME          — name empty or > 200 chars
//   INVALID_VAR_KEY       — values[i].varKey empty or fails regex
//   INVALID_VALUE_TYPE    — values[i].valueType not in {float, string, bool, array_string}
//   VALUE_TYPE_MISMATCH   — values[i].value incompatible with declared valueType
//   DUPLICATE_VAR_KEY     — two values share the same varKey
//   IMMUTABLE_FIELD       — caller supplied key on PUT and it differs from persisted value

import (
	"fmt"
	"strings"
	"unicode/utf8"
)

// CaseType-specific error codes (in addition to the shared codes in variables.go).
const (
	CodeInvalidVarKey     = "INVALID_VAR_KEY"
	CodeInvalidValueType  = "INVALID_VALUE_TYPE"
	CodeValueTypeMismatch = "VALUE_TYPE_MISMATCH"
	CodeDuplicateVarKey   = "DUPLICATE_VAR_KEY"
)

// validCaseTypeValueTypes is the closed set of accepted valueType strings in case_type_value.
var validCaseTypeValueTypes = map[string]bool{
	"float":        true,
	"string":       true,
	"bool":         true,
	"array_string": true,
}

// CaseTypeValueDTO is one entry in the values array on create/update.
type CaseTypeValueDTO struct {
	VarKey    string `json:"varKey"`
	ValueType string `json:"valueType"`
	Value     any    `json:"value"`
}

// CaseTypeCreateRequest is the wire-level shape for POST /v1/case-types.
type CaseTypeCreateRequest struct {
	Key    string             `json:"key"`
	Name   string             `json:"name"`
	Values []CaseTypeValueDTO `json:"values"`
}

// CaseTypeUpdateRequest is the wire-level shape for PUT /v1/case-types/{id}.
// Key is accepted so the validator can reject an attempt to change it.
type CaseTypeUpdateRequest struct {
	Key      string             `json:"key"`
	KeyPresent bool             `json:"-"` // true if caller sent the key field
	Name     string             `json:"name"`
	Values   []CaseTypeValueDTO `json:"values"`
}

// ValidateCaseTypeCreate validates a create request. Returns all errors found.
func ValidateCaseTypeCreate(req *CaseTypeCreateRequest) []FieldError {
	var errs []FieldError
	errs = append(errs, validateKey(req.Key, "key")...)
	errs = append(errs, validateName(req.Name, "name")...)
	errs = append(errs, validateCaseTypeValues(req.Values, "values")...)
	return errs
}

// ValidateCaseTypeUpdate validates an update request.
// existingKey is the persisted key — used to detect IMMUTABLE_FIELD violations.
func ValidateCaseTypeUpdate(req *CaseTypeUpdateRequest, existingKey string) []FieldError {
	var errs []FieldError

	if req.KeyPresent && req.Key != existingKey {
		errs = append(errs, FieldError{
			Path:    "key",
			Code:    CodeImmutableField,
			Message: fmt.Sprintf("key is immutable; cannot change from %q to %q", existingKey, req.Key),
		})
	}

	errs = append(errs, validateName(req.Name, "name")...)
	errs = append(errs, validateCaseTypeValues(req.Values, "values")...)
	return errs
}

// validateCaseTypeValues checks every value entry for key, type, value consistency,
// and duplicate varKey.
func validateCaseTypeValues(values []CaseTypeValueDTO, basePath string) []FieldError {
	var errs []FieldError
	seen := make(map[string]int, len(values))

	for i, v := range values {
		path := fmt.Sprintf("%s[%d]", basePath, i)

		// Validate varKey.
		trimmedKey := strings.TrimSpace(v.VarKey)
		if trimmedKey == "" {
			errs = append(errs, FieldError{
				Path:    path + ".varKey",
				Code:    CodeInvalidVarKey,
				Message: "varKey is required",
			})
		} else if utf8.RuneCountInString(trimmedKey) > maxKeyLen {
			errs = append(errs, FieldError{
				Path:    path + ".varKey",
				Code:    CodeInvalidVarKey,
				Message: fmt.Sprintf("varKey length %d exceeds maximum %d", utf8.RuneCountInString(trimmedKey), maxKeyLen),
			})
		} else if !keyRegex.MatchString(trimmedKey) {
			errs = append(errs, FieldError{
				Path:    path + ".varKey",
				Code:    CodeInvalidVarKey,
				Message: "varKey must match ^[a-z][a-z0-9_]{0,62}$",
			})
		} else if prev, ok := seen[trimmedKey]; ok {
			errs = append(errs, FieldError{
				Path:    path + ".varKey",
				Code:    CodeDuplicateVarKey,
				Message: fmt.Sprintf("varKey %q duplicates values[%d].varKey", trimmedKey, prev),
			})
		} else {
			seen[trimmedKey] = i
		}

		// Validate valueType.
		if !validCaseTypeValueTypes[v.ValueType] {
			errs = append(errs, FieldError{
				Path:    path + ".valueType",
				Code:    CodeInvalidValueType,
				Message: fmt.Sprintf("valueType must be one of: float, string, bool, array_string; got %q", v.ValueType),
			})
			// Can't type-check the value without a valid type; skip.
			continue
		}

		// Type-check the value.
		if v.Value == nil {
			// null is allowed — it means "no value set"; skip further checks.
			continue
		}
		if !caseTypeValueMatchesType(v.ValueType, v.Value) {
			errs = append(errs, FieldError{
				Path:    path + ".value",
				Code:    CodeValueTypeMismatch,
				Message: fmt.Sprintf("value type does not match declared valueType %q", v.ValueType),
			})
		}
	}
	return errs
}

// caseTypeValueMatchesType checks whether v is compatible with the given valueType string.
// This mirrors valueMatchesType in variables.go for the overlapping types.
func caseTypeValueMatchesType(valueType string, v any) bool {
	switch valueType {
	case "string":
		_, ok := v.(string)
		return ok
	case "float":
		switch n := v.(type) {
		case float64:
			if n != n { // NaN
				return false
			}
			return true
		case int, int32, int64:
			return true
		}
		return false
	case "bool":
		_, ok := v.(bool)
		return ok
	case "array_string":
		arr, ok := v.([]any)
		if !ok {
			return false
		}
		for _, item := range arr {
			if _, ok := item.(string); !ok {
				return false
			}
		}
		return true
	}
	return false
}
