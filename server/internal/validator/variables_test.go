package validator_test

import (
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/mekari/calculation-engine/server/internal/domain"
	"github.com/mekari/calculation-engine/server/internal/validator"
)

func TestValidateCreate_Positive(t *testing.T) {
	t.Parallel()

	cases := []struct {
		name string
		req  validator.CreateRequest
	}{
		{
			name: "plain string variable, no enum, no default",
			req: validator.CreateRequest{
				Key: "tier", Name: "Customer Tier", Type: domain.VarTypeString,
				Required: true, IsEnum: false,
			},
		},
		{
			name: "plain float variable with default 5",
			req: validator.CreateRequest{
				Key: "quantity", Name: "Quantity", Type: domain.VarTypeFloat,
				Required: false, Default: float64(5), DefaultPresent: true,
			},
		},
		{
			name: "plain float variable with fractional default 1.5",
			req: validator.CreateRequest{
				Key: "rate", Name: "Rate", Type: domain.VarTypeFloat,
				Required: false, Default: float64(1.5), DefaultPresent: true,
			},
		},
		{
			name: "float variable with explicit null default",
			req: validator.CreateRequest{
				Key: "quantity", Name: "Quantity", Type: domain.VarTypeFloat,
				Required: false, Default: nil, DefaultPresent: true,
			},
		},
		{
			name: "array_string variable with elements",
			req: validator.CreateRequest{
				Key: "tags", Name: "Tags", Type: domain.VarTypeArrayString,
				Required: false, Elements: []string{"flood", "fire", "wind"},
			},
		},
		{
			name: "enum string with two options",
			req: validator.CreateRequest{
				Key: "tier", Name: "Tier", Type: domain.VarTypeString,
				Required: true, IsEnum: true,
				Options: []validator.OptionDTO{
					{Key: "Premium", Value: "premium"},
					{Key: "Standard", Value: "standard"},
				},
			},
		},
		{
			name: "enum float with two options",
			req: validator.CreateRequest{
				Key: "region", Name: "Region", Type: domain.VarTypeFloat,
				Required: true, IsEnum: true,
				Options: []validator.OptionDTO{
					{Key: "Metro", Value: float64(130)},
					{Key: "Urban", Value: float64(110)},
				},
			},
		},
		{
			name: "enum array_string with two list-valued options",
			req: validator.CreateRequest{
				Key: "tag_set", Name: "Tag Set", Type: domain.VarTypeArrayString,
				Required: true, IsEnum: true,
				Options: []validator.OptionDTO{
					{Key: "Gold tags", Value: []any{"gold", "vip"}},
					{Key: "Bronze tags", Value: []any{"bronze"}},
				},
				Elements: []string{"gold", "vip", "bronze"},
			},
		},
		{
			name: "record_list with float + string fields",
			req: validator.CreateRequest{
				Key: "vehicles", Name: "Vehicles", Type: domain.VarTypeRecordList,
				Required: true,
				Fields: []validator.FieldDTO{
					{Key: "value", Type: domain.VarTypeFloat},
					{Key: "region", Type: domain.VarTypeFloat},
					{Key: "coverage", Type: domain.VarTypeString},
				},
			},
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			errs := validator.ValidateCreate(&tc.req)
			assert.Empty(t, errs, "expected no validation errors, got %#v", errs)
		})
	}
}

func TestValidateCreate_Negative(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name     string
		req      validator.CreateRequest
		wantCode string
		wantPath string
	}{
		{
			name:     "empty key",
			req:      validator.CreateRequest{Key: "", Name: "n", Type: domain.VarTypeString},
			wantCode: validator.CodeInvalidKey, wantPath: "key",
		},
		{
			name:     "key with leading digit",
			req:      validator.CreateRequest{Key: "1tier", Name: "n", Type: domain.VarTypeString},
			wantCode: validator.CodeInvalidKey, wantPath: "key",
		},
		{
			name:     "key with uppercase",
			req:      validator.CreateRequest{Key: "Tier", Name: "n", Type: domain.VarTypeString},
			wantCode: validator.CodeInvalidKey, wantPath: "key",
		},
		{
			name:     "key with dash",
			req:      validator.CreateRequest{Key: "tier-id", Name: "n", Type: domain.VarTypeString},
			wantCode: validator.CodeInvalidKey, wantPath: "key",
		},
		{
			name:     "key 64 chars (too long)",
			req:      validator.CreateRequest{Key: "a" + strings.Repeat("b", 63), Name: "n", Type: domain.VarTypeString},
			wantCode: validator.CodeInvalidKey, wantPath: "key",
		},
		{
			name:     "empty name",
			req:      validator.CreateRequest{Key: "tier", Name: "", Type: domain.VarTypeString},
			wantCode: validator.CodeInvalidName, wantPath: "name",
		},
		{
			name:     "whitespace-only name",
			req:      validator.CreateRequest{Key: "tier", Name: "   ", Type: domain.VarTypeString},
			wantCode: validator.CodeInvalidName, wantPath: "name",
		},
		{
			name:     "name 201 chars",
			req:      validator.CreateRequest{Key: "tier", Name: strings.Repeat("x", 201), Type: domain.VarTypeString},
			wantCode: validator.CodeInvalidName, wantPath: "name",
		},
		{
			name:     "missing type",
			req:      validator.CreateRequest{Key: "tier", Name: "n", Type: ""},
			wantCode: validator.CodeInvalidType, wantPath: "type",
		},
		{
			name:     "unknown type",
			req:      validator.CreateRequest{Key: "tier", Name: "n", Type: "datetime"},
			wantCode: validator.CodeInvalidType, wantPath: "type",
		},
		{
			name:     "old integer type rejected",
			req:      validator.CreateRequest{Key: "tier", Name: "n", Type: "integer"},
			wantCode: validator.CodeInvalidType, wantPath: "type",
		},
		{
			name: "enum requires at least one option",
			req: validator.CreateRequest{
				Key: "tier", Name: "n", Type: domain.VarTypeString,
				IsEnum: true, Options: nil,
			},
			wantCode: validator.CodeEmptyEnum, wantPath: "options",
		},
		{
			name: "options not allowed when isEnum=false",
			req: validator.CreateRequest{
				Key: "tier", Name: "n", Type: domain.VarTypeString, IsEnum: false,
				Options: []validator.OptionDTO{{Key: "k", Value: "v"}},
			},
			wantCode: validator.CodeOptionsNotAllowed, wantPath: "options",
		},
		{
			name: "empty option key",
			req: validator.CreateRequest{
				Key: "tier", Name: "n", Type: domain.VarTypeString, IsEnum: true,
				Options: []validator.OptionDTO{{Key: "", Value: "v"}},
			},
			wantCode: validator.CodeInvalidOptionKey, wantPath: "options[0].key",
		},
		{
			name: "duplicate option key",
			req: validator.CreateRequest{
				Key: "tier", Name: "n", Type: domain.VarTypeString, IsEnum: true,
				Options: []validator.OptionDTO{
					{Key: "Same", Value: "a"},
					{Key: "Same", Value: "b"},
				},
			},
			wantCode: validator.CodeDuplicateOptionKey, wantPath: "options[1].key",
		},
		{
			name: "duplicate option value (string)",
			req: validator.CreateRequest{
				Key: "tier", Name: "n", Type: domain.VarTypeString, IsEnum: true,
				Options: []validator.OptionDTO{
					{Key: "A", Value: "same"},
					{Key: "B", Value: "same"},
				},
			},
			wantCode: validator.CodeDuplicateOptionValue, wantPath: "options[1].value",
		},
		{
			name: "duplicate option value (float)",
			req: validator.CreateRequest{
				Key: "tier", Name: "n", Type: domain.VarTypeFloat, IsEnum: true,
				Options: []validator.OptionDTO{
					{Key: "A", Value: float64(1.5)},
					{Key: "B", Value: float64(1.5)},
				},
			},
			wantCode: validator.CodeDuplicateOptionValue, wantPath: "options[1].value",
		},
		{
			name: "option value type mismatch (string variable, float value)",
			req: validator.CreateRequest{
				Key: "tier", Name: "n", Type: domain.VarTypeString, IsEnum: true,
				Options: []validator.OptionDTO{{Key: "A", Value: float64(1)}},
			},
			wantCode: validator.CodeOptionValueType, wantPath: "options[0].value",
		},
		{
			name: "option value type mismatch (float variable, string value)",
			req: validator.CreateRequest{
				Key: "tier", Name: "n", Type: domain.VarTypeFloat, IsEnum: true,
				Options: []validator.OptionDTO{{Key: "A", Value: "one"}},
			},
			wantCode: validator.CodeOptionValueType, wantPath: "options[0].value",
		},
		{
			name: "option value type mismatch (array_string variable, scalar value)",
			req: validator.CreateRequest{
				Key: "tags", Name: "n", Type: domain.VarTypeArrayString, IsEnum: true,
				Options: []validator.OptionDTO{{Key: "A", Value: "gold"}},
			},
			wantCode: validator.CodeOptionValueType, wantPath: "options[0].value",
		},
		{
			name: "option value type mismatch (array_string with non-string element)",
			req: validator.CreateRequest{
				Key: "tags", Name: "n", Type: domain.VarTypeArrayString, IsEnum: true,
				Options: []validator.OptionDTO{{Key: "A", Value: []any{"gold", float64(2)}}},
			},
			wantCode: validator.CodeOptionValueType, wantPath: "options[0].value",
		},
		{
			name: "default type mismatch (string variable, float default)",
			req: validator.CreateRequest{
				Key: "tier", Name: "n", Type: domain.VarTypeString,
				Default: float64(1), DefaultPresent: true,
			},
			wantCode: validator.CodeDefaultType, wantPath: "default",
		},
		{
			name: "default type mismatch (float variable, string default)",
			req: validator.CreateRequest{
				Key: "qty", Name: "n", Type: domain.VarTypeFloat,
				Default: "five", DefaultPresent: true,
			},
			wantCode: validator.CodeDefaultType, wantPath: "default",
		},
		{
			name: "default type mismatch (array_string, scalar default)",
			req: validator.CreateRequest{
				Key: "tags", Name: "n", Type: domain.VarTypeArrayString,
				Default: "gold", DefaultPresent: true,
			},
			wantCode: validator.CodeDefaultType, wantPath: "default",
		},
		{
			name: "default not allowed (record_list)",
			req: validator.CreateRequest{
				Key: "rl", Name: "n", Type: domain.VarTypeRecordList,
				Fields:  []validator.FieldDTO{{Key: "amount", Type: domain.VarTypeFloat}},
				Default: []any{}, DefaultPresent: true,
			},
			wantCode: validator.CodeDefaultType, wantPath: "default",
		},
		{
			name: "record_list missing fields",
			req: validator.CreateRequest{
				Key: "rl", Name: "n", Type: domain.VarTypeRecordList,
			},
			wantCode: validator.CodeFieldsRequired, wantPath: "fields",
		},
		{
			name: "record_list cannot be enum",
			req: validator.CreateRequest{
				Key: "rl", Name: "n", Type: domain.VarTypeRecordList,
				Fields: []validator.FieldDTO{{Key: "amount", Type: domain.VarTypeFloat}},
				IsEnum: true,
			},
			wantCode: validator.CodeEnumOnRecordList, wantPath: "isEnum",
		},
		{
			name: "fields not allowed on non-record_list",
			req: validator.CreateRequest{
				Key: "tier", Name: "n", Type: domain.VarTypeString,
				Fields: []validator.FieldDTO{{Key: "amount", Type: domain.VarTypeFloat}},
			},
			wantCode: validator.CodeFieldsNotAllowed, wantPath: "fields",
		},
		{
			name: "record_list invalid field type",
			req: validator.CreateRequest{
				Key: "rl", Name: "n", Type: domain.VarTypeRecordList,
				Fields: []validator.FieldDTO{{Key: "amount", Type: "array_string"}},
			},
			wantCode: validator.CodeInvalidFieldType, wantPath: "fields[0].type",
		},
		{
			name: "record_list duplicate field key",
			req: validator.CreateRequest{
				Key: "rl", Name: "n", Type: domain.VarTypeRecordList,
				Fields: []validator.FieldDTO{
					{Key: "amount", Type: domain.VarTypeFloat},
					{Key: "amount", Type: domain.VarTypeString},
				},
			},
			wantCode: validator.CodeDuplicateFieldKey, wantPath: "fields[1].key",
		},
		{
			name: "record_list invalid field key",
			req: validator.CreateRequest{
				Key: "rl", Name: "n", Type: domain.VarTypeRecordList,
				Fields: []validator.FieldDTO{{Key: "Amount-1", Type: domain.VarTypeFloat}},
			},
			wantCode: validator.CodeInvalidFieldKey, wantPath: "fields[0].key",
		},
		// ── description ────────────────────────────────────────────────────────
		{
			name: "description over 2000 chars",
			req: validator.CreateRequest{
				Key: "tier", Name: "n", Type: domain.VarTypeString,
				Description: strings.Repeat("x", 2001),
			},
			wantCode: validator.CodeInvalidDescription, wantPath: "description",
		},
		// ── elements ───────────────────────────────────────────────────────────
		{
			name: "array_string missing elements",
			req: validator.CreateRequest{
				Key: "tags", Name: "n", Type: domain.VarTypeArrayString,
			},
			wantCode: validator.CodeMissingElements, wantPath: "elements",
		},
		{
			name: "array_string empty elements slice",
			req: validator.CreateRequest{
				Key: "tags", Name: "n", Type: domain.VarTypeArrayString,
				Elements: []string{},
			},
			wantCode: validator.CodeMissingElements, wantPath: "elements",
		},
		{
			name: "array_string element empty string",
			req: validator.CreateRequest{
				Key: "tags", Name: "n", Type: domain.VarTypeArrayString,
				Elements: []string{"flood", ""},
			},
			wantCode: validator.CodeInvalidElement, wantPath: "elements[1]",
		},
		{
			name: "array_string element whitespace-only",
			req: validator.CreateRequest{
				Key: "tags", Name: "n", Type: domain.VarTypeArrayString,
				Elements: []string{"flood", "   "},
			},
			wantCode: validator.CodeInvalidElement, wantPath: "elements[1]",
		},
		{
			name: "array_string duplicate elements",
			req: validator.CreateRequest{
				Key: "tags", Name: "n", Type: domain.VarTypeArrayString,
				Elements: []string{"flood", "fire", "flood"},
			},
			wantCode: validator.CodeDuplicateElement, wantPath: "elements[2]",
		},
		{
			name: "elements not allowed on non-array_string (string type)",
			req: validator.CreateRequest{
				Key: "tier", Name: "n", Type: domain.VarTypeString,
				Elements: []string{"a", "b"},
			},
			wantCode: validator.CodeElementsNotAllowed, wantPath: "elements",
		},
		{
			name: "elements not allowed on float type",
			req: validator.CreateRequest{
				Key: "rate", Name: "n", Type: domain.VarTypeFloat,
				Elements: []string{"1.0"},
			},
			wantCode: validator.CodeElementsNotAllowed, wantPath: "elements",
		},
		{
			name: "elements not allowed on record_list type",
			req: validator.CreateRequest{
				Key: "rl", Name: "n", Type: domain.VarTypeRecordList,
				Fields:   []validator.FieldDTO{{Key: "amount", Type: domain.VarTypeFloat}},
				Elements: []string{"a"},
			},
			wantCode: validator.CodeElementsNotAllowed, wantPath: "elements",
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			errs := validator.ValidateCreate(&tc.req)
			require.NotEmpty(t, errs, "expected validation errors")
			assert.True(t, containsCode(errs, tc.wantCode),
				"expected code %q, got %v", tc.wantCode, errs)
			if tc.wantPath != "" {
				assert.True(t, containsPath(errs, tc.wantPath),
					"expected path %q, got %v", tc.wantPath, errs)
			}
		})
	}
}

func TestValidateCreate_Edge(t *testing.T) {
	t.Parallel()

	t.Run("unicode in name accepted", func(t *testing.T) {
		req := validator.CreateRequest{
			Key: "tier", Name: "客户等级 — Crème brûlée 😀", Type: domain.VarTypeString,
		}
		assert.Empty(t, validator.ValidateCreate(&req))
	})

	t.Run("key exactly 63 chars is accepted", func(t *testing.T) {
		req := validator.CreateRequest{
			Key:  "a" + strings.Repeat("b", 62),
			Name: "n", Type: domain.VarTypeString,
		}
		require.Equal(t, 63, len(req.Key))
		assert.Empty(t, validator.ValidateCreate(&req))
	})

	t.Run("key with trailing underscore is accepted", func(t *testing.T) {
		req := validator.CreateRequest{Key: "tier_", Name: "n", Type: domain.VarTypeString}
		assert.Empty(t, validator.ValidateCreate(&req))
	})

	t.Run("name exactly 200 chars accepted", func(t *testing.T) {
		req := validator.CreateRequest{
			Key: "tier", Name: strings.Repeat("x", 200), Type: domain.VarTypeString,
		}
		assert.Empty(t, validator.ValidateCreate(&req))
	})

	t.Run("single-option enum accepted", func(t *testing.T) {
		req := validator.CreateRequest{
			Key: "tier", Name: "n", Type: domain.VarTypeString, IsEnum: true,
			Options: []validator.OptionDTO{{Key: "Only", Value: "only"}},
		}
		assert.Empty(t, validator.ValidateCreate(&req))
	})

	t.Run("500-option enum accepted", func(t *testing.T) {
		opts := make([]validator.OptionDTO, 500)
		for i := range opts {
			opts[i] = validator.OptionDTO{
				Key:   "opt_" + intToStr(i),
				Value: "val_" + intToStr(i),
			}
		}
		req := validator.CreateRequest{
			Key: "tier", Name: "n", Type: domain.VarTypeString, IsEnum: true, Options: opts,
		}
		assert.Empty(t, validator.ValidateCreate(&req))
	})

	t.Run("default omitted is NOT a default-type error", func(t *testing.T) {
		req := validator.CreateRequest{
			Key: "tier", Name: "n", Type: domain.VarTypeFloat,
			Default: nil, DefaultPresent: false,
		}
		assert.Empty(t, validator.ValidateCreate(&req))
	})

	t.Run("default explicit null is accepted on non-record_list", func(t *testing.T) {
		for _, vt := range []domain.VarType{domain.VarTypeString, domain.VarTypeFloat} {
			req := validator.CreateRequest{
				Key: "v", Name: "n", Type: vt,
				Default: nil, DefaultPresent: true,
			}
			assert.Empty(t, validator.ValidateCreate(&req), "type=%s", vt)
		}
		// array_string also accepts explicit null default, but requires elements.
		reqArr := validator.CreateRequest{
			Key: "v", Name: "n", Type: domain.VarTypeArrayString,
			Default: nil, DefaultPresent: true,
			Elements: []string{"a", "b"},
		}
		assert.Empty(t, validator.ValidateCreate(&reqArr), "type=array_string")
	})

	t.Run("float default as JSON-decoded float64 accepted (both whole and fractional)", func(t *testing.T) {
		for _, v := range []float64{42, 1.5, 0.0001, -3.14} {
			req := validator.CreateRequest{
				Key: "rate", Name: "n", Type: domain.VarTypeFloat,
				Default: v, DefaultPresent: true,
			}
			assert.Empty(t, validator.ValidateCreate(&req), "value=%v", v)
		}
	})

	t.Run("array_string default empty list accepted, elements required", func(t *testing.T) {
		req := validator.CreateRequest{
			Key: "tags", Name: "n", Type: domain.VarTypeArrayString,
			Default: []any{}, DefaultPresent: true,
			Elements: []string{"a", "b"},
		}
		assert.Empty(t, validator.ValidateCreate(&req))
	})

	t.Run("multiple errors surfaced in one pass", func(t *testing.T) {
		req := validator.CreateRequest{
			Key: "1bad", Name: "", Type: "",
		}
		errs := validator.ValidateCreate(&req)
		assert.True(t, containsCode(errs, validator.CodeInvalidKey))
		assert.True(t, containsCode(errs, validator.CodeInvalidName))
		assert.True(t, containsCode(errs, validator.CodeInvalidType))
		assert.GreaterOrEqual(t, len(errs), 3)
	})

	// ── description edge cases ─────────────────────────────────────────────

	t.Run("description empty string is accepted", func(t *testing.T) {
		req := validator.CreateRequest{
			Key: "tier", Name: "n", Type: domain.VarTypeString,
			Description: "",
		}
		assert.Empty(t, validator.ValidateCreate(&req))
	})

	t.Run("description exactly 2000 chars is accepted", func(t *testing.T) {
		req := validator.CreateRequest{
			Key: "tier", Name: "n", Type: domain.VarTypeString,
			Description: strings.Repeat("x", 2000),
		}
		assert.Empty(t, validator.ValidateCreate(&req))
	})

	t.Run("description 2001 chars is rejected", func(t *testing.T) {
		req := validator.CreateRequest{
			Key: "tier", Name: "n", Type: domain.VarTypeString,
			Description: strings.Repeat("x", 2001),
		}
		errs := validator.ValidateCreate(&req)
		assert.True(t, containsCode(errs, validator.CodeInvalidDescription))
	})

	t.Run("description unicode counts runes not bytes", func(t *testing.T) {
		// 2000 multibyte runes — must be valid.
		req := validator.CreateRequest{
			Key: "tier", Name: "n", Type: domain.VarTypeString,
			Description: strings.Repeat("こ", 2000),
		}
		assert.Empty(t, validator.ValidateCreate(&req))
	})

	// ── elements edge cases ────────────────────────────────────────────────

	t.Run("single element is accepted for array_string", func(t *testing.T) {
		req := validator.CreateRequest{
			Key: "tags", Name: "n", Type: domain.VarTypeArrayString,
			Elements: []string{"flood"},
		}
		assert.Empty(t, validator.ValidateCreate(&req))
	})

	t.Run("many elements are accepted for array_string", func(t *testing.T) {
		els := make([]string, 100)
		for i := range els {
			els[i] = "el_" + intToStr(i)
		}
		req := validator.CreateRequest{
			Key: "tags", Name: "n", Type: domain.VarTypeArrayString,
			Elements: els,
		}
		assert.Empty(t, validator.ValidateCreate(&req))
	})

	t.Run("update preserves element requirement for array_string", func(t *testing.T) {
		existing := &domain.VariableDef{Key: "tags", Name: "Tags", Type: domain.VarTypeArrayString}
		req := &validator.UpdateRequest{
			Name:     "Tags Updated",
			Elements: []string{}, // empty — should fail
		}
		errs := validator.ValidateUpdate(req, existing)
		assert.True(t, containsCode(errs, validator.CodeMissingElements))
	})

	t.Run("update accepts valid elements for array_string", func(t *testing.T) {
		existing := &domain.VariableDef{Key: "tags", Name: "Tags", Type: domain.VarTypeArrayString}
		req := &validator.UpdateRequest{
			Name:     "Tags Updated",
			Elements: []string{"flood", "fire"},
		}
		errs := validator.ValidateUpdate(req, existing)
		assert.Empty(t, errs)
	})

	t.Run("update rejects elements on non-array_string", func(t *testing.T) {
		existing := &domain.VariableDef{Key: "tier", Name: "Tier", Type: domain.VarTypeString}
		req := &validator.UpdateRequest{
			Name:     "Tier",
			Elements: []string{"a"},
		}
		errs := validator.ValidateUpdate(req, existing)
		assert.True(t, containsCode(errs, validator.CodeElementsNotAllowed))
	})
}

func TestValidateUpdate_Immutable(t *testing.T) {
	t.Parallel()

	existing := &domain.VariableDef{
		Key:  "tier",
		Name: "Customer Tier",
		Type: domain.VarTypeString,
	}

	t.Run("changing key returns IMMUTABLE_FIELD", func(t *testing.T) {
		req := validator.UpdateRequest{
			Key: "tier_v2", KeyPresent: true,
			Name: "Customer Tier", Type: domain.VarTypeString, TypePresent: true,
		}
		errs := validator.ValidateUpdate(&req, existing)
		require.NotEmpty(t, errs)
		assert.True(t, containsCode(errs, validator.CodeImmutableField))
		assert.True(t, containsPath(errs, "key"))
	})

	t.Run("changing type returns IMMUTABLE_FIELD", func(t *testing.T) {
		req := validator.UpdateRequest{
			Key: "tier", KeyPresent: true,
			Name: "Customer Tier", Type: domain.VarTypeFloat, TypePresent: true,
		}
		errs := validator.ValidateUpdate(&req, existing)
		require.NotEmpty(t, errs)
		assert.True(t, containsCode(errs, validator.CodeImmutableField))
		assert.True(t, containsPath(errs, "type"))
	})

	t.Run("omitting key+type is allowed", func(t *testing.T) {
		req := validator.UpdateRequest{Name: "Customer Tier (renamed)"}
		errs := validator.ValidateUpdate(&req, existing)
		assert.Empty(t, errs)
	})

	t.Run("supplying the same key+type is a no-op", func(t *testing.T) {
		req := validator.UpdateRequest{
			Key: "tier", KeyPresent: true,
			Name: "Customer Tier", Type: domain.VarTypeString, TypePresent: true,
		}
		assert.Empty(t, validator.ValidateUpdate(&req, existing))
	})

	t.Run("update still runs option type checks against existing type", func(t *testing.T) {
		req := validator.UpdateRequest{
			Name: "Customer Tier", IsEnum: true,
			Options: []validator.OptionDTO{{Key: "Bad", Value: float64(1)}},
		}
		errs := validator.ValidateUpdate(&req, existing)
		require.NotEmpty(t, errs)
		assert.True(t, containsCode(errs, validator.CodeOptionValueType))
	})
}

// ─── helpers ────────────────────────────────────────────────────────────────

func containsCode(errs []validator.FieldError, code string) bool {
	for _, e := range errs {
		if e.Code == code {
			return true
		}
	}
	return false
}

func containsPath(errs []validator.FieldError, path string) bool {
	for _, e := range errs {
		if e.Path == path {
			return true
		}
	}
	return false
}

func intToStr(n int) string {
	if n == 0 {
		return "0"
	}
	var (
		buf [16]byte
		idx = len(buf)
		v   = n
		neg bool
	)
	if v < 0 {
		neg = true
		v = -v
	}
	for v > 0 {
		idx--
		buf[idx] = byte('0' + v%10)
		v /= 10
	}
	if neg {
		idx--
		buf[idx] = '-'
	}
	return string(buf[idx:])
}
