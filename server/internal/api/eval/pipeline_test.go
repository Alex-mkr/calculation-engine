package eval

import (
	"testing"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/shopspring/decimal"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/mekari/calculation-engine/server/internal/db/gen"
	"github.com/mekari/calculation-engine/server/internal/domain"
)

// ─── uuidString ──────────────────────────────────────────────────────────────

func TestUUIDString(t *testing.T) {
	var u pgtype.UUID
	require.NoError(t, u.Scan("12345678-1234-5678-1234-567812345678"))
	got := uuidString(u)
	assert.Equal(t, "12345678-1234-5678-1234-567812345678", got)
}

func TestUUIDString_Invalid(t *testing.T) {
	var u pgtype.UUID
	assert.Equal(t, "", uuidString(u))
}

// ─── buildVariableDefs ───────────────────────────────────────────────────────

func TestBuildVariableDefs_Empty(t *testing.T) {
	result := buildVariableDefs(nil, nil)
	assert.Nil(t, result)
}

func TestBuildVariableDefs_SingleFloatVar(t *testing.T) {
	var id pgtype.UUID
	require.NoError(t, id.Scan("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"))
	var defID pgtype.UUID
	require.NoError(t, defID.Scan("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"))

	rows := []gen.ListVariablesByDefinitionWithOptionsRow{
		{
			ID:           id,
			DefinitionID: defID,
			Key:          "price",
			Name:         "Price",
			Description:  "Unit price",
			ValueType:    "float",
			Required:     true,
			IsEnum:       false,
		},
	}
	result := buildVariableDefs(rows, map[string][]gen.VariableRecordField{})
	require.Len(t, result, 1)
	assert.Equal(t, "price", result[0].Key)
	assert.Equal(t, domain.VarTypeFloat, result[0].Type)
	assert.True(t, result[0].Required)
}

func TestBuildVariableDefs_EnumOptions(t *testing.T) {
	var id pgtype.UUID
	require.NoError(t, id.Scan("cccccccc-cccc-cccc-cccc-cccccccccccc"))
	var defID pgtype.UUID
	require.NoError(t, defID.Scan("dddddddd-dddd-dddd-dddd-dddddddddddd"))

	// Two rows for the same variable — one per option.
	rows := []gen.ListVariablesByDefinitionWithOptionsRow{
		{
			ID:           id,
			DefinitionID: defID,
			Key:          "tier",
			Name:         "Tier",
			ValueType:    "string",
			Required:     true,
			IsEnum:       true,
			OptionKey:    pgtype.Text{String: "Gold", Valid: true},
			OptionValue:  []byte(`"gold"`),
		},
		{
			ID:           id,
			DefinitionID: defID,
			Key:          "tier",
			Name:         "Tier",
			ValueType:    "string",
			Required:     true,
			IsEnum:       true,
			OptionKey:    pgtype.Text{String: "Silver", Valid: true},
			OptionValue:  []byte(`"silver"`),
		},
	}
	result := buildVariableDefs(rows, map[string][]gen.VariableRecordField{})
	require.Len(t, result, 1)
	assert.Len(t, result[0].Options, 2)
	assert.Equal(t, "Gold", result[0].Options[0].Key)
	assert.Equal(t, "Silver", result[0].Options[1].Key)
}

func TestBuildVariableDefs_RecordFields(t *testing.T) {
	var id pgtype.UUID
	require.NoError(t, id.Scan("eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee"))
	var defID pgtype.UUID
	require.NoError(t, defID.Scan("ffffffff-ffff-ffff-ffff-ffffffffffff"))
	idStr := uuidString(id)

	rows := []gen.ListVariablesByDefinitionWithOptionsRow{
		{
			ID:           id,
			DefinitionID: defID,
			Key:          "items",
			Name:         "Items",
			ValueType:    "record_list",
			Required:     true,
			IsEnum:       false,
		},
	}
	fieldsByVarID := map[string][]gen.VariableRecordField{
		idStr: {
			{VariableID: id, FieldKey: "amount", FieldType: "float", SortOrder: 0},
			{VariableID: id, FieldKey: "category", FieldType: "string", SortOrder: 1},
		},
	}
	result := buildVariableDefs(rows, fieldsByVarID)
	require.Len(t, result, 1)
	require.Len(t, result[0].Fields, 2)
	assert.Equal(t, "amount", result[0].Fields[0].Key)
	assert.Equal(t, domain.VarTypeFloat, result[0].Fields[0].Type)
	assert.Equal(t, "category", result[0].Fields[1].Key)
	assert.Equal(t, domain.VarTypeString, result[0].Fields[1].Type)
}

func TestBuildVariableDefs_ArrayStringWithElements(t *testing.T) {
	var id pgtype.UUID
	require.NoError(t, id.Scan("11111111-1111-1111-1111-111111111111"))
	var defID pgtype.UUID
	require.NoError(t, defID.Scan("22222222-2222-2222-2222-222222222222"))

	rows := []gen.ListVariablesByDefinitionWithOptionsRow{
		{
			ID:            id,
			DefinitionID:  defID,
			Key:           "addons",
			Name:          "Addons",
			ValueType:     "array_string",
			Required:      false,
			IsEnum:        false,
			ElementValues: []byte(`["roadside","windscreen","flood"]`),
		},
	}
	result := buildVariableDefs(rows, map[string][]gen.VariableRecordField{})
	require.Len(t, result, 1)
	assert.Equal(t, []string{"roadside", "windscreen", "flood"}, result[0].Elements)
}

func TestBuildVariableDefs_DefaultValue(t *testing.T) {
	var id pgtype.UUID
	require.NoError(t, id.Scan("33333333-3333-3333-3333-333333333333"))
	var defID pgtype.UUID
	require.NoError(t, defID.Scan("44444444-4444-4444-4444-444444444444"))

	rows := []gen.ListVariablesByDefinitionWithOptionsRow{
		{
			ID:           id,
			DefinitionID: defID,
			Key:          "rate",
			Name:         "Rate",
			ValueType:    "float",
			Required:     false,
			DefaultValue: []byte(`100`),
		},
	}
	result := buildVariableDefs(rows, map[string][]gen.VariableRecordField{})
	require.Len(t, result, 1)
	assert.NotNil(t, result[0].Default)
	assert.True(t, result[0].DefaultPresent)
}

func TestBuildVariableDefs_NullDefaultValue(t *testing.T) {
	var id pgtype.UUID
	require.NoError(t, id.Scan("55555555-5555-5555-5555-555555555555"))
	var defID pgtype.UUID
	require.NoError(t, defID.Scan("66666666-6666-6666-6666-666666666666"))

	rows := []gen.ListVariablesByDefinitionWithOptionsRow{
		{
			ID:           id,
			DefinitionID: defID,
			Key:          "count",
			Name:         "Count",
			ValueType:    "float",
			Required:     false,
			DefaultValue: []byte(`null`),
		},
	}
	result := buildVariableDefs(rows, map[string][]gen.VariableRecordField{})
	require.Len(t, result, 1)
	assert.Nil(t, result[0].Default)
	// "null" bytes are present but the value is nil.
	assert.True(t, result[0].DefaultPresent)
}

// ─── Result helper ───────────────────────────────────────────────────────────

func TestResult_ValueStringFixed(t *testing.T) {
	r := &Result{Value: decimal.NewFromFloat(8125)}
	assert.Equal(t, "8125.00", r.Value.StringFixed(2))
}
