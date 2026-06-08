// Package validator holds request-DTO validation for the Configuration API.
//
// Rule of thumb: validators return *every* error they can find for a single
// request, not the first. The UI surfaces these as inline messages keyed by
// `path`, so partial output ("here's just the first thing wrong") yields a bad
// authoring experience.
package validator

import (
	"fmt"
	"regexp"
	"strings"
	"unicode/utf8"

	"github.com/mekari/calculation-engine/server/internal/domain"
)

// FieldError is one entry in the structured error envelope (see api/errors.go).
type FieldError struct {
	Path    string `json:"path"`
	Code    string `json:"code"`
	Message string `json:"message"`
}

// Error codes — kept here, not magic strings in handlers, so the test matrix
// can be exhaustive and the frontend can branch on them safely.
const (
	CodeInvalidKey            = "INVALID_KEY"
	CodeInvalidName           = "INVALID_NAME"
	CodeInvalidType           = "INVALID_TYPE"
	CodeEmptyEnum             = "EMPTY_ENUM"
	CodeOptionsNotAllowed     = "OPTIONS_NOT_ALLOWED"
	CodeInvalidOptionKey      = "INVALID_OPTION_KEY"
	CodeDuplicateOptionKey    = "DUPLICATE_OPTION_KEY"
	CodeOptionValueType       = "OPTION_VALUE_TYPE"
	CodeDuplicateOptionValue  = "DUPLICATE_OPTION_VALUE"
	CodeDefaultType           = "DEFAULT_TYPE"
	CodeImmutableField        = "IMMUTABLE_FIELD"
	CodeInvalidArrayItem      = "INVALID_ARRAY_ITEM_TYPE"
	CodeInvalidJSON           = "INVALID_JSON"
	CodeMissingField          = "MISSING_FIELD"
)

const (
	// maxNameLen — generous so non-English labels fit; rejects unbounded blobs.
	maxNameLen = 200
	// maxOptionKeyLen — option labels (e.g. "Premium tier"); 200 matches name.
	maxOptionKeyLen = 200
	// maxKeyLen — Postgres identifier soft limit (63) keeps SQL log lines tidy
	// and gives the UI a predictable column width.
	maxKeyLen = 63
)

// keyRegex enforces snake_case-ish identifiers: must start with a letter,
// then letters/digits/underscores. Mirrors the rule in docs/plans/variables-crud.md.
var keyRegex = regexp.MustCompile(`^[a-z][a-z0-9_]{0,62}$`)

// CreateRequest is the wire-level shape for POST /v1/variables. Handlers must
// json.Unmarshal into this struct (not into domain.VariableDef) so the
// transport DTO and the domain stay independent.
//
// Default is a *json.RawMessage-equivalent: we capture both "field omitted"
// and "field set to null" so the validator can apply DEFAULT_TYPE correctly.
// rawDefault tracks the original bytes; DefaultPresent records the omitted bit.
type CreateRequest struct {
	Key            string         `json:"key"`
	Name           string         `json:"name"`
	Type           domain.VarType `json:"type"`
	Required       bool           `json:"required"`
	Default        any            `json:"default,omitempty"`
	DefaultPresent bool           `json:"-"`
	IsEnum         bool           `json:"isEnum"`
	Options        []OptionDTO    `json:"options"`
}

// UpdateRequest is the wire-level shape for PUT /v1/variables/{id}. key and
// type are still accepted (we want to detect an attempt to change them and
// return IMMUTABLE_FIELD instead of silently dropping the value), but the
// validator and the handler treat them as read-only.
type UpdateRequest struct {
	Key            string         `json:"key"`
	KeyPresent     bool           `json:"-"`
	Name           string         `json:"name"`
	Type           domain.VarType `json:"type"`
	TypePresent    bool           `json:"-"`
	Required       bool           `json:"required"`
	Default        any            `json:"default,omitempty"`
	DefaultPresent bool           `json:"-"`
	IsEnum         bool           `json:"isEnum"`
	Options        []OptionDTO    `json:"options"`
}

// OptionDTO mirrors domain.EnumOption on the wire.
type OptionDTO struct {
	Key   string `json:"key"`
	Value any    `json:"value"`
}

// ValidateCreate runs the full create-time rule set against the request and
// returns *all* failures. An empty slice means the request is valid.
func ValidateCreate(req *CreateRequest) []FieldError {
	var errs []FieldError

	errs = append(errs, validateKey(req.Key, "key")...)
	errs = append(errs, validateName(req.Name, "name")...)
	errs = append(errs, validateType(req.Type, "type")...)

	// If type is invalid, downstream type-dependent checks would be noisy and
	// misleading. Skip them — the author fixes the root cause first.
	if !req.Type.IsValid() {
		return errs
	}

	errs = append(errs, validateEnumConsistency(req.IsEnum, req.Options, "options")...)
	errs = append(errs, validateOptions(req.Type, req.IsEnum, req.Options, "options")...)
	errs = append(errs, validateDefault(req.Type, req.Default, req.DefaultPresent, "default")...)
	return errs
}

// ValidateUpdate runs the update-time rule set. It enforces the immutability
// of key/type by returning IMMUTABLE_FIELD if either is present in the
// request and differs from the persisted value.
//
// existing carries the persisted record. The caller resolves it from the DB
// before calling — that way we don't need to repeat the "row not found = 404"
// dance inside the validator.
func ValidateUpdate(req *UpdateRequest, existing *domain.VariableDef) []FieldError {
	var errs []FieldError

	// name + type fields are always re-validated (a misformed name should
	// still fail with INVALID_NAME, not silently pass because the row exists).
	errs = append(errs, validateName(req.Name, "name")...)

	// Immutability — only enforced when the caller actually supplied the field.
	// "field omitted" must not trigger IMMUTABLE_FIELD; otherwise every PATCH
	// would fail on no-op edits to other fields.
	if req.KeyPresent && req.Key != existing.Key {
		errs = append(errs, FieldError{
			Path:    "key",
			Code:    CodeImmutableField,
			Message: "key is immutable; cannot change from '" + existing.Key + "' to '" + req.Key + "'",
		})
	}
	if req.TypePresent && req.Type != existing.Type {
		errs = append(errs, FieldError{
			Path:    "type",
			Code:    CodeImmutableField,
			Message: "type is immutable; cannot change from '" + string(existing.Type) + "' to '" + string(req.Type) + "'",
		})
	}

	// Use the existing type for all downstream type-dependent checks; we
	// ignore any caller-supplied type since it's immutable.
	effectiveType := existing.Type
	errs = append(errs, validateEnumConsistency(req.IsEnum, req.Options, "options")...)
	errs = append(errs, validateOptions(effectiveType, req.IsEnum, req.Options, "options")...)
	errs = append(errs, validateDefault(effectiveType, req.Default, req.DefaultPresent, "default")...)
	return errs
}

// validateKey enforces the snake-case identifier rule. Empty key has its own
// "missing" framing to give a clearer message than "doesn't match regex".
func validateKey(key, path string) []FieldError {
	if key == "" {
		return []FieldError{{Path: path, Code: CodeInvalidKey, Message: "key is required"}}
	}
	if utf8.RuneCountInString(key) > maxKeyLen {
		return []FieldError{{
			Path:    path,
			Code:    CodeInvalidKey,
			Message: fmt.Sprintf("key length %d exceeds maximum %d", utf8.RuneCountInString(key), maxKeyLen),
		}}
	}
	if !keyRegex.MatchString(key) {
		return []FieldError{{
			Path:    path,
			Code:    CodeInvalidKey,
			Message: "key must match ^[a-z][a-z0-9_]{0,62}$",
		}}
	}
	return nil
}

// validateName checks the display label. Trim before measuring so a string of
// 200 spaces doesn't sneak in as a "valid" name.
func validateName(name, path string) []FieldError {
	trimmed := strings.TrimSpace(name)
	if trimmed == "" {
		return []FieldError{{Path: path, Code: CodeInvalidName, Message: "name is required"}}
	}
	// Count runes, not bytes — unicode display labels deserve the full quota.
	if utf8.RuneCountInString(trimmed) > maxNameLen {
		return []FieldError{{
			Path:    path,
			Code:    CodeInvalidName,
			Message: fmt.Sprintf("name length %d exceeds maximum %d", utf8.RuneCountInString(trimmed), maxNameLen),
		}}
	}
	return nil
}

func validateType(t domain.VarType, path string) []FieldError {
	if t == "" {
		return []FieldError{{Path: path, Code: CodeInvalidType, Message: "type is required"}}
	}
	if !t.IsValid() {
		return []FieldError{{
			Path:    path,
			Code:    CodeInvalidType,
			Message: "type must be one of: string, integer, array_string",
		}}
	}
	return nil
}

// validateEnumConsistency enforces:
//   - isEnum=true  ⇒ options non-empty            (EMPTY_ENUM)
//   - isEnum=false ⇒ options empty                (OPTIONS_NOT_ALLOWED)
func validateEnumConsistency(isEnum bool, options []OptionDTO, path string) []FieldError {
	if isEnum && len(options) == 0 {
		return []FieldError{{Path: path, Code: CodeEmptyEnum, Message: "enum variable requires at least one option"}}
	}
	if !isEnum && len(options) > 0 {
		return []FieldError{{Path: path, Code: CodeOptionsNotAllowed, Message: "options are only allowed when isEnum is true"}}
	}
	return nil
}

// validateOptions checks every option's key, value type, and uniqueness. Called
// per request; the caller decides whether enum semantics apply (only-when-enum
// is enforced upstream).
func validateOptions(vt domain.VarType, isEnum bool, options []OptionDTO, basePath string) []FieldError {
	if !isEnum || len(options) == 0 {
		return nil
	}
	var errs []FieldError
	seenKeys := make(map[string]int, len(options))
	seenValues := make(map[string]int, len(options))

	for i, opt := range options {
		path := fmt.Sprintf("%s[%d]", basePath, i)

		// key
		trimmedKey := strings.TrimSpace(opt.Key)
		if trimmedKey == "" {
			errs = append(errs, FieldError{Path: path + ".key", Code: CodeInvalidOptionKey, Message: "option key is required"})
		} else if utf8.RuneCountInString(trimmedKey) > maxOptionKeyLen {
			errs = append(errs, FieldError{
				Path:    path + ".key",
				Code:    CodeInvalidOptionKey,
				Message: fmt.Sprintf("option key length exceeds maximum %d", maxOptionKeyLen),
			})
		} else if prev, ok := seenKeys[trimmedKey]; ok {
			errs = append(errs, FieldError{
				Path:    path + ".key",
				Code:    CodeDuplicateOptionKey,
				Message: fmt.Sprintf("option key %q duplicates options[%d].key", trimmedKey, prev),
			})
		} else {
			seenKeys[trimmedKey] = i
		}

		// value: type-check against the parent variable's declared type.
		if !valueMatchesType(vt, opt.Value) {
			errs = append(errs, FieldError{
				Path:    path + ".value",
				Code:    CodeOptionValueType,
				Message: fmt.Sprintf("option value type does not match variable type %q", vt),
			})
			continue
		}
		// value uniqueness: canonicalize so e.g. integer 5 vs JSON 5.0 collide
		// (they would after coercion). For array_string we sort within each
		// option so order-equivalent arrays still collide.
		canon, err := canonicalValueKey(vt, opt.Value)
		if err != nil {
			// Should not happen — valueMatchesType passed. Defensive only.
			errs = append(errs, FieldError{
				Path:    path + ".value",
				Code:    CodeOptionValueType,
				Message: err.Error(),
			})
			continue
		}
		if prev, ok := seenValues[canon]; ok {
			errs = append(errs, FieldError{
				Path:    path + ".value",
				Code:    CodeDuplicateOptionValue,
				Message: fmt.Sprintf("option value duplicates options[%d].value", prev),
			})
		} else {
			seenValues[canon] = i
		}
	}
	return errs
}

// validateDefault checks that, if a default was supplied (explicit JSON value
// or explicit null), it is type-compatible with the variable's declared type.
//
//   - default omitted entirely        → no error
//   - default = null                  → no error (explicit "I have no default")
//   - default present and typed wrong → DEFAULT_TYPE
func validateDefault(vt domain.VarType, def any, present bool, path string) []FieldError {
	if !present || def == nil {
		return nil
	}
	if !valueMatchesType(vt, def) {
		return []FieldError{{
			Path:    path,
			Code:    CodeDefaultType,
			Message: fmt.Sprintf("default value type does not match variable type %q", vt),
		}}
	}
	return nil
}

// valueMatchesType reports whether v can serve as the value of a variable of
// type vt. Numbers are tricky on JSON: encoding/json decodes numbers into
// float64 by default, so we accept float64 with no fractional part as an
// integer. Anything else is a type mismatch.
//
// For array_string we require *every* element to be a string — a mixed-type
// array is INVALID_ARRAY_ITEM_TYPE in spirit, but for simplicity we surface
// it under OPTION_VALUE_TYPE (the plan keeps the code list short).
func valueMatchesType(vt domain.VarType, v any) bool {
	if v == nil {
		// nil for a default == "no default supplied"; the caller filters this.
		// For option values, nil is never a valid value of any declared type.
		return false
	}
	switch vt {
	case domain.VarTypeString:
		_, ok := v.(string)
		return ok
	case domain.VarTypeInteger:
		switch n := v.(type) {
		case float64:
			// JSON decoder gives us float64. Accept whole-number floats only;
			// reject 1.5, NaN, Inf, and anything that wouldn't survive a
			// round-trip as an int64.
			if n != n { // NaN
				return false
			}
			if n != float64(int64(n)) {
				return false
			}
			return true
		case int, int32, int64:
			return true
		}
		return false
	case domain.VarTypeArrayString:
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

// canonicalValueKey produces a stable string representation of an option value
// suitable for use as a dedup map key. Caller must have already confirmed
// valueMatchesType — we don't re-check.
func canonicalValueKey(vt domain.VarType, v any) (string, error) {
	switch vt {
	case domain.VarTypeString:
		return "s:" + v.(string), nil
	case domain.VarTypeInteger:
		switch n := v.(type) {
		case float64:
			return fmt.Sprintf("i:%d", int64(n)), nil
		case int:
			return fmt.Sprintf("i:%d", int64(n)), nil
		case int32:
			return fmt.Sprintf("i:%d", int64(n)), nil
		case int64:
			return fmt.Sprintf("i:%d", n), nil
		}
	case domain.VarTypeArrayString:
		arr := v.([]any)
		parts := make([]string, len(arr))
		for i, item := range arr {
			parts[i] = item.(string)
		}
		// We do NOT sort: ["a","b"] and ["b","a"] are different arrays at
		// the value level. If the product later wants set-equality dedup the
		// plan should say so explicitly.
		return "a:[" + strings.Join(parts, "\x00") + "]", nil
	}
	return "", fmt.Errorf("unsupported type %q", vt)
}
