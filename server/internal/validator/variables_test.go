package validator_test

import (
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/mekari/calculation-engine/server/internal/domain"
	"github.com/mekari/calculation-engine/server/internal/validator"
)

// TestValidateCreate_Positive walks each variable type along the happy path so
// any future change to validator wiring blows up loudly if it silently rejects
// a previously-accepted shape.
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
			name: "plain integer variable with default 5",
			req: validator.CreateRequest{
				Key: "quantity", Name: "Quantity", Type: domain.VarTypeInteger,
				Required: false, Default: float64(5), DefaultPresent: true,
			},
		},
		{
			name: "integer variable with explicit null default",
			req: validator.CreateRequest{
				Key: "quantity", Name: "Quantity", Type: domain.VarTypeInteger,
				Required: false, Default: nil, DefaultPresent: true,
			},
		},
		{
			name: "array_string variable",
			req: validator.CreateRequest{
				Key: "tags", Name: "Tags", Type: domain.VarTypeArrayString,
				Required: false,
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
			name: "enum integer with two options",
			req: validator.CreateRequest{
				Key: "tier_id", Name: "Tier ID", Type: domain.VarTypeInteger,
				Required: true, IsEnum: true,
				Options: []validator.OptionDTO{
					{Key: "Gold", Value: float64(1)},
					{Key: "Silver", Value: float64(2)},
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

// TestValidateCreate_Negative is one row per error code from the plan's table.
// If you add an error code to validator.variables.go, add a row here.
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
			name: "duplicate option value (integer)",
			req: validator.CreateRequest{
				Key: "tier", Name: "n", Type: domain.VarTypeInteger, IsEnum: true,
				Options: []validator.OptionDTO{
					{Key: "A", Value: float64(1)},
					{Key: "B", Value: float64(1)},
				},
			},
			wantCode: validator.CodeDuplicateOptionValue, wantPath: "options[1].value",
		},
		{
			name: "option value type mismatch (string variable, int value)",
			req: validator.CreateRequest{
				Key: "tier", Name: "n", Type: domain.VarTypeString, IsEnum: true,
				Options: []validator.OptionDTO{{Key: "A", Value: float64(1)}},
			},
			wantCode: validator.CodeOptionValueType, wantPath: "options[0].value",
		},
		{
			name: "option value type mismatch (integer variable, string value)",
			req: validator.CreateRequest{
				Key: "tier", Name: "n", Type: domain.VarTypeInteger, IsEnum: true,
				Options: []validator.OptionDTO{{Key: "A", Value: "one"}},
			},
			wantCode: validator.CodeOptionValueType, wantPath: "options[0].value",
		},
		{
			name: "option value type mismatch (integer variable, 1.5)",
			req: validator.CreateRequest{
				Key: "tier", Name: "n", Type: domain.VarTypeInteger, IsEnum: true,
				Options: []validator.OptionDTO{{Key: "A", Value: float64(1.5)}},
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
			name: "default type mismatch (string variable, int default)",
			req: validator.CreateRequest{
				Key: "tier", Name: "n", Type: domain.VarTypeString,
				Default: float64(1), DefaultPresent: true,
			},
			wantCode: validator.CodeDefaultType, wantPath: "default",
		},
		{
			name: "default type mismatch (integer variable, string default)",
			req: validator.CreateRequest{
				Key: "qty", Name: "n", Type: domain.VarTypeInteger,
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

// TestValidateCreate_Edge collects the boundary conditions called out in the
// plan: unicode names, exactly-at-limit values, large enum lists, default-null
// vs default-omitted distinction.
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
			Key:  "a" + strings.Repeat("b", 62), // 1 + 62 = 63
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
		// Critical regression check: omitting "default" must not trigger a
		// type check. DefaultPresent=false short-circuits the rule.
		req := validator.CreateRequest{
			Key: "tier", Name: "n", Type: domain.VarTypeInteger,
			Default: nil, DefaultPresent: false,
		}
		assert.Empty(t, validator.ValidateCreate(&req))
	})

	t.Run("default explicit null is accepted across types", func(t *testing.T) {
		for _, vt := range domain.AllVarTypes {
			req := validator.CreateRequest{
				Key: "v", Name: "n", Type: vt,
				Default: nil, DefaultPresent: true,
			}
			assert.Empty(t, validator.ValidateCreate(&req), "type=%s", vt)
		}
	})

	t.Run("integer default as JSON-decoded float64 with no fraction accepted", func(t *testing.T) {
		req := validator.CreateRequest{
			Key: "qty", Name: "n", Type: domain.VarTypeInteger,
			Default: float64(42), DefaultPresent: true,
		}
		assert.Empty(t, validator.ValidateCreate(&req))
	})

	t.Run("array_string default empty list accepted", func(t *testing.T) {
		req := validator.CreateRequest{
			Key: "tags", Name: "n", Type: domain.VarTypeArrayString,
			Default: []any{}, DefaultPresent: true,
		}
		assert.Empty(t, validator.ValidateCreate(&req))
	})

	t.Run("multiple errors surfaced in one pass", func(t *testing.T) {
		req := validator.CreateRequest{
			Key: "1bad", Name: "", Type: "",
		}
		errs := validator.ValidateCreate(&req)
		// key + name + type all flagged at once.
		assert.True(t, containsCode(errs, validator.CodeInvalidKey))
		assert.True(t, containsCode(errs, validator.CodeInvalidName))
		assert.True(t, containsCode(errs, validator.CodeInvalidType))
		assert.GreaterOrEqual(t, len(errs), 3)
	})
}

// TestValidateUpdate_Immutable confirms that the validator treats key/type as
// immutable when the caller supplies them.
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
			Name: "Customer Tier", Type: domain.VarTypeInteger, TypePresent: true,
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
			Options: []validator.OptionDTO{{Key: "Bad", Value: float64(1)}}, // int into a string var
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

// intToStr is a tiny strconv-free helper to keep test imports minimal.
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
