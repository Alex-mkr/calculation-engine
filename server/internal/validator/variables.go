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
	CodeInvalidKey           = "INVALID_KEY"
	CodeInvalidName          = "INVALID_NAME"
	CodeInvalidType          = "INVALID_TYPE"
	CodeEmptyEnum            = "EMPTY_ENUM"
	CodeOptionsNotAllowed    = "OPTIONS_NOT_ALLOWED"
	CodeInvalidOptionKey     = "INVALID_OPTION_KEY"
	CodeDuplicateOptionKey   = "DUPLICATE_OPTION_KEY"
	CodeOptionValueType      = "OPTION_VALUE_TYPE"
	CodeDuplicateOptionValue = "DUPLICATE_OPTION_VALUE"
	CodeDefaultType          = "DEFAULT_TYPE"
	CodeImmutableField       = "IMMUTABLE_FIELD"
	CodeInvalidArrayItem     = "INVALID_ARRAY_ITEM_TYPE"
	CodeInvalidJSON          = "INVALID_JSON"
	CodeMissingField         = "MISSING_FIELD"
	CodeEnumOnRecordList     = "ENUM_ON_RECORD_LIST"
	CodeFieldsRequired       = "FIELDS_REQUIRED"
	CodeFieldsNotAllowed     = "FIELDS_NOT_ALLOWED"
	CodeInvalidFieldKey      = "INVALID_FIELD_KEY"
	CodeDuplicateFieldKey    = "DUPLICATE_FIELD_KEY"
	CodeInvalidFieldType     = "INVALID_FIELD_TYPE"
	CodeInvalidDescription   = "INVALID_DESCRIPTION"
	CodeMissingElements      = "MISSING_ELEMENTS"
	CodeInvalidElement       = "INVALID_ELEMENT"
	CodeDuplicateElement     = "DUPLICATE_ELEMENT"
	CodeElementsNotAllowed   = "ELEMENTS_NOT_ALLOWED"
)

const (
	// maxNameLen — generous so non-English labels fit; rejects unbounded blobs.
	maxNameLen = 200
	// maxOptionKeyLen — option labels (e.g. "Premium tier"); 200 matches name.
	maxOptionKeyLen = 200
	// maxKeyLen — Postgres identifier soft limit (63) keeps SQL log lines tidy
	// and gives the UI a predictable column width.
	maxKeyLen = 63
	// maxDescriptionLen — long enough for a meaningful description but not unbounded.
	maxDescriptionLen = 2000
)

// keyRegex enforces snake_case-ish identifiers: must start with a letter,
// then letters/digits/underscores.
var keyRegex = regexp.MustCompile(`^[a-z][a-z0-9_]{0,62}$`)

// fieldKeyRegex matches the same shape as variable keys; record fields are
// referenced inside aggregates as `#.field_key`.
var fieldKeyRegex = regexp.MustCompile(`^[a-z][a-z0-9_]{0,62}$`)

// FieldDTO mirrors domain.RecordField on the wire.
type FieldDTO struct {
	Key  string         `json:"key"`
	Type domain.VarType `json:"type"`
}

// CreateRequest is the wire-level shape for POST /v1/variables. Handlers must
// json.Unmarshal into this struct (not into domain.VariableDef) so the
// transport DTO and the domain stay independent.
type CreateRequest struct {
	Key            string         `json:"key"`
	Name           string         `json:"name"`
	Description    string         `json:"description"`
	Type           domain.VarType `json:"type"`
	Required       bool           `json:"required"`
	Default        any            `json:"default,omitempty"`
	DefaultPresent bool           `json:"-"`
	IsEnum         bool           `json:"isEnum"`
	Options        []OptionDTO    `json:"options"`
	Fields         []FieldDTO     `json:"fields"` // only valid for record_list
	Elements       []string       `json:"elements"` // only valid for array_string
}

// UpdateRequest is the wire-level shape for PUT /v1/variables/{id}. key and
// type are still accepted (we want to detect an attempt to change them and
// return IMMUTABLE_FIELD instead of silently dropping the value), but the
// validator and the handler treat them as read-only.
type UpdateRequest struct {
	Key            string         `json:"key"`
	KeyPresent     bool           `json:"-"`
	Name           string         `json:"name"`
	Description    string         `json:"description"`
	Type           domain.VarType `json:"type"`
	TypePresent    bool           `json:"-"`
	Required       bool           `json:"required"`
	Default        any            `json:"default,omitempty"`
	DefaultPresent bool           `json:"-"`
	IsEnum         bool           `json:"isEnum"`
	Options        []OptionDTO    `json:"options"`
	Fields         []FieldDTO     `json:"fields"`
	Elements       []string       `json:"elements"` // only valid for array_string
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
	errs = append(errs, validateDescription(req.Description, "description")...)
	errs = append(errs, validateType(req.Type, "type")...)

	// If type is invalid, downstream type-dependent checks would be noisy and
	// misleading. Skip them — the author fixes the root cause first.
	if !req.Type.IsValid() {
		return errs
	}

	errs = append(errs, validateRecordList(req.Type, req.IsEnum, req.Fields, "fields")...)
	errs = append(errs, validateEnumConsistency(req.Type, req.IsEnum, req.Options, "options")...)
	errs = append(errs, validateOptions(req.Type, req.IsEnum, req.Options, "options")...)
	errs = append(errs, validateDefault(req.Type, req.Default, req.DefaultPresent, "default")...)
	errs = append(errs, validateElements(req.Type, req.Elements, "elements")...)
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

	errs = append(errs, validateName(req.Name, "name")...)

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

	effectiveType := existing.Type
	errs = append(errs, validateDescription(req.Description, "description")...)
	errs = append(errs, validateRecordList(effectiveType, req.IsEnum, req.Fields, "fields")...)
	errs = append(errs, validateEnumConsistency(effectiveType, req.IsEnum, req.Options, "options")...)
	errs = append(errs, validateOptions(effectiveType, req.IsEnum, req.Options, "options")...)
	errs = append(errs, validateDefault(effectiveType, req.Default, req.DefaultPresent, "default")...)
	errs = append(errs, validateElements(effectiveType, req.Elements, "elements")...)
	return errs
}

func validateKey(key, path string) []FieldError {
	if key == "" {
		return []FieldError{{Path: path, Code: CodeInvalidKey, Message: "Key is required. Use snake_case: lowercase letters, digits, and underscores, starting with a letter (e.g. \"my_variable\")."}}
	}
	if utf8.RuneCountInString(key) > maxKeyLen {
		return []FieldError{{
			Path:    path,
			Code:    CodeInvalidKey,
			Message: fmt.Sprintf("Key is %d characters long; maximum is %d. Use snake_case (e.g. \"my_variable\").", utf8.RuneCountInString(key), maxKeyLen),
		}}
	}
	if !keyRegex.MatchString(key) {
		return []FieldError{{
			Path:    path,
			Code:    CodeInvalidKey,
			Message: fmt.Sprintf("Key %q is invalid. Use snake_case: lowercase letters, digits, and underscores, starting with a letter (e.g. \"my_variable\"). Max 63 characters.", key),
		}}
	}
	return nil
}

func validateName(name, path string) []FieldError {
	trimmed := strings.TrimSpace(name)
	if trimmed == "" {
		return []FieldError{{Path: path, Code: CodeInvalidName, Message: "Name is required (1–200 characters)."}}
	}
	if utf8.RuneCountInString(trimmed) > maxNameLen {
		return []FieldError{{
			Path:    path,
			Code:    CodeInvalidName,
			Message: fmt.Sprintf("Name is %d characters; maximum is %d.", utf8.RuneCountInString(trimmed), maxNameLen),
		}}
	}
	return nil
}

func validateType(t domain.VarType, path string) []FieldError {
	if t == "" {
		return []FieldError{{Path: path, Code: CodeInvalidType, Message: "Type is required. Choose one of: \"string\", \"float\", \"array_string\", or \"record_list\"."}}
	}
	if !t.IsValid() {
		return []FieldError{{
			Path:    path,
			Code:    CodeInvalidType,
			Message: fmt.Sprintf("Type %q is not supported. Choose one of: \"string\", \"float\", \"array_string\", or \"record_list\".", string(t)),
		}}
	}
	return nil
}

// validateRecordList enforces:
//   - record_list  ⇒ fields non-empty AND isEnum=false  (FIELDS_REQUIRED, ENUM_ON_RECORD_LIST)
//   - other types  ⇒ fields empty                       (FIELDS_NOT_ALLOWED)
func validateRecordList(vt domain.VarType, isEnum bool, fields []FieldDTO, basePath string) []FieldError {
	if vt == domain.VarTypeRecordList {
		var errs []FieldError
		if isEnum {
			errs = append(errs, FieldError{
				Path:    "isEnum",
				Code:    CodeEnumOnRecordList,
				Message: "record_list variables cannot be enumerated. Uncheck \"is enum\" or change the type.",
			})
		}
		if len(fields) == 0 {
			errs = append(errs, FieldError{
				Path:    basePath,
				Code:    CodeFieldsRequired,
				Message: "record_list variables require at least one field. Add a field with a key (e.g. \"amount\") and a type (\"string\" or \"float\").",
			})
			return errs
		}
		seen := make(map[string]int, len(fields))
		for i, f := range fields {
			path := fmt.Sprintf("%s[%d]", basePath, i)
			trimmed := strings.TrimSpace(f.Key)
			if trimmed == "" {
				errs = append(errs, FieldError{Path: path + ".key", Code: CodeInvalidFieldKey, Message: "Field key is required. Use snake_case (e.g. \"amount\")."})
			} else if !fieldKeyRegex.MatchString(trimmed) {
				errs = append(errs, FieldError{Path: path + ".key", Code: CodeInvalidFieldKey, Message: fmt.Sprintf("Field key %q is invalid. Use snake_case: lowercase letters, digits, and underscores, starting with a letter.", trimmed)})
			} else if prev, ok := seen[trimmed]; ok {
				errs = append(errs, FieldError{
					Path:    path + ".key",
					Code:    CodeDuplicateFieldKey,
					Message: fmt.Sprintf("Field key %q is already used at fields[%d]. Each field needs a unique key.", trimmed, prev),
				})
			} else {
				seen[trimmed] = i
			}
			if f.Type != domain.VarTypeString && f.Type != domain.VarTypeFloat {
				errs = append(errs, FieldError{
					Path:    path + ".type",
					Code:    CodeInvalidFieldType,
					Message: fmt.Sprintf("Field type %q is not supported. Choose \"string\" or \"float\".", string(f.Type)),
				})
			}
		}
		return errs
	}
	if len(fields) > 0 {
		return []FieldError{{
			Path:    basePath,
			Code:    CodeFieldsNotAllowed,
			Message: "Fields are only allowed when type is \"record_list\". Remove the fields array or change the type to \"record_list\".",
		}}
	}
	return nil
}

func validateEnumConsistency(vt domain.VarType, isEnum bool, options []OptionDTO, path string) []FieldError {
	if vt == domain.VarTypeRecordList {
		if isEnum || len(options) > 0 {
			return []FieldError{{Path: path, Code: CodeOptionsNotAllowed, Message: "record_list variables cannot have enum options. Remove options and uncheck \"is enum\"."}}
		}
		return nil
	}
	if isEnum && len(options) == 0 {
		return []FieldError{{Path: path, Code: CodeEmptyEnum, Message: "Enum variables require at least one option. Add an option with a label (key) and a value, or uncheck \"is enum\"."}}
	}
	if !isEnum && len(options) > 0 {
		return []FieldError{{Path: path, Code: CodeOptionsNotAllowed, Message: "Options are only allowed when \"is enum\" is enabled. Either enable \"is enum\" or remove the options array."}}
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

		trimmedKey := strings.TrimSpace(opt.Key)
		if trimmedKey == "" {
			errs = append(errs, FieldError{Path: path + ".key", Code: CodeInvalidOptionKey, Message: "Option label is required."})
		} else if utf8.RuneCountInString(trimmedKey) > maxOptionKeyLen {
			errs = append(errs, FieldError{
				Path:    path + ".key",
				Code:    CodeInvalidOptionKey,
				Message: fmt.Sprintf("Option label is too long (max %d characters).", maxOptionKeyLen),
			})
		} else if prev, ok := seenKeys[trimmedKey]; ok {
			errs = append(errs, FieldError{
				Path:    path + ".key",
				Code:    CodeDuplicateOptionKey,
				Message: fmt.Sprintf("Option label %q is already used at options[%d]. Each label must be unique.", trimmedKey, prev),
			})
		} else {
			seenKeys[trimmedKey] = i
		}

		if !valueMatchesType(vt, opt.Value) {
			errs = append(errs, FieldError{
				Path:    path + ".value",
				Code:    CodeOptionValueType,
				Message: optionValueTypeMessage(vt, opt.Value),
			})
			continue
		}
		canon, err := canonicalValueKey(vt, opt.Value)
		if err != nil {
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
				Message: fmt.Sprintf("Option value duplicates options[%d].value. Each option needs a unique value.", prev),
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
	if vt == domain.VarTypeRecordList {
		return []FieldError{{
			Path:    path,
			Code:    CodeDefaultType,
			Message: "record_list variables cannot have a default value. Records are supplied in the request payload.",
		}}
	}
	if !valueMatchesType(vt, def) {
		return []FieldError{{
			Path:    path,
			Code:    CodeDefaultType,
			Message: defaultTypeMessage(vt, def),
		}}
	}
	return nil
}

// expectedTypeHint renders a human-friendly hint for a declared variable type.
// Used by both default-value and option-value error messages so the operator
// always sees the same vocabulary.
func expectedTypeHint(vt domain.VarType) string {
	switch vt {
	case domain.VarTypeString:
		return "a string (e.g. \"premium\")"
	case domain.VarTypeFloat:
		return "a number (e.g. 1.5 or 200)"
	case domain.VarTypeArrayString:
		return "an array of strings (e.g. [\"gold\", \"vip\"])"
	case domain.VarTypeRecordList:
		return "an array of objects with declared fields"
	}
	return string(vt)
}

func gotTypeHint(v any) string {
	switch v.(type) {
	case string:
		return "a string"
	case float64, int, int32, int64:
		return "a number"
	case bool:
		return "a boolean"
	case []any:
		return "an array"
	case map[string]any:
		return "an object"
	case nil:
		return "null"
	}
	return "an unsupported value"
}

func defaultTypeMessage(vt domain.VarType, v any) string {
	return fmt.Sprintf("Default value does not match the variable's type. Expected %s; got %s.", expectedTypeHint(vt), gotTypeHint(v))
}

func optionValueTypeMessage(vt domain.VarType, v any) string {
	return fmt.Sprintf("Option value does not match the variable's type. Expected %s; got %s.", expectedTypeHint(vt), gotTypeHint(v))
}

// valueMatchesType reports whether v can serve as the value of a variable of
// type vt. JSON-decoded numbers arrive as float64; both whole and fractional
// values are accepted for VarTypeFloat. For array_string we require every
// element to be a string.
func valueMatchesType(vt domain.VarType, v any) bool {
	if v == nil {
		return false
	}
	switch vt {
	case domain.VarTypeString:
		_, ok := v.(string)
		return ok
	case domain.VarTypeFloat:
		switch n := v.(type) {
		case float64:
			// Reject NaN/Inf to keep arithmetic safe downstream.
			if n != n {
				return false
			}
			if n > 1e308 || n < -1e308 {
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
	case domain.VarTypeRecordList:
		// record_list is never used as a literal value (no defaults, no enum).
		return false
	}
	return false
}

// validateDescription checks that description does not exceed the max length.
// The field is optional (empty string is fine); only an over-length value is
// an error. Leading/trailing whitespace is preserved (user intent).
func validateDescription(desc, path string) []FieldError {
	if utf8.RuneCountInString(desc) > maxDescriptionLen {
		return []FieldError{{
			Path:    path,
			Code:    CodeInvalidDescription,
			Message: fmt.Sprintf("Description is %d characters; maximum is %d.", utf8.RuneCountInString(desc), maxDescriptionLen),
		}}
	}
	return nil
}

// validateElements enforces:
//   - array_string  ⇒ elements must be present and non-empty; each element must
//     be a non-empty string; no duplicates.
//   - other types   ⇒ elements must be absent/empty (ELEMENTS_NOT_ALLOWED).
func validateElements(vt domain.VarType, elements []string, basePath string) []FieldError {
	if vt == domain.VarTypeArrayString {
		if len(elements) == 0 {
			return []FieldError{{
				Path:    basePath,
				Code:    CodeMissingElements,
				Message: "array_string variables require at least one element. Add the allowed string values (e.g. [\"flood\", \"fire\"]).",
			}}
		}
		var errs []FieldError
		seen := make(map[string]int, len(elements))
		for i, el := range elements {
			path := fmt.Sprintf("%s[%d]", basePath, i)
			if strings.TrimSpace(el) == "" {
				errs = append(errs, FieldError{
					Path:    path,
					Code:    CodeInvalidElement,
					Message: "Element must be a non-empty string.",
				})
				continue
			}
			if prev, ok := seen[el]; ok {
				errs = append(errs, FieldError{
					Path:    path,
					Code:    CodeDuplicateElement,
					Message: fmt.Sprintf("Element %q is already used at elements[%d]. Each element must be unique.", el, prev),
				})
			} else {
				seen[el] = i
			}
		}
		return errs
	}
	if len(elements) > 0 {
		return []FieldError{{
			Path:    basePath,
			Code:    CodeElementsNotAllowed,
			Message: "elements are only allowed when type is \"array_string\". Remove the elements array or change the type to \"array_string\".",
		}}
	}
	return nil
}

// canonicalValueKey produces a stable string representation of an option value
// suitable for use as a dedup map key. Caller must have already confirmed
// valueMatchesType — we don't re-check.
func canonicalValueKey(vt domain.VarType, v any) (string, error) {
	switch vt {
	case domain.VarTypeString:
		return "s:" + v.(string), nil
	case domain.VarTypeFloat:
		switch n := v.(type) {
		case float64:
			return fmt.Sprintf("f:%.17g", n), nil
		case int:
			return fmt.Sprintf("f:%.17g", float64(n)), nil
		case int32:
			return fmt.Sprintf("f:%.17g", float64(n)), nil
		case int64:
			return fmt.Sprintf("f:%.17g", float64(n)), nil
		}
	case domain.VarTypeArrayString:
		arr := v.([]any)
		parts := make([]string, len(arr))
		for i, item := range arr {
			parts[i] = item.(string)
		}
		return "a:[" + strings.Join(parts, "\x00") + "]", nil
	}
	return "", fmt.Errorf("unsupported type %q", vt)
}
