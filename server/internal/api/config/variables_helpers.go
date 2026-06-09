package config

import (
	"encoding/json"

	"github.com/mekari/calculation-engine/server/internal/db/gen"
	"github.com/mekari/calculation-engine/server/internal/domain"
	"github.com/mekari/calculation-engine/server/internal/validator"
)

// buildVarResponseFromCreate assembles a VariableResponse from a CreateVariableRow
// and a slice of validator.OptionDTO (used right after create when we already
// have the DTO options in memory).
func buildVarResponseFromCreate(row gen.CreateVariableRow, opts []validator.OptionDTO) (VariableResponse, error) {
	respOpts := make([]OptionResponse, 0, len(opts))
	for _, opt := range opts {
		val, err := json.Marshal(opt.Value)
		if err != nil {
			return VariableResponse{}, err
		}
		respOpts = append(respOpts, OptionResponse{Key: opt.Key, Value: val})
	}
	var elements []string
	if len(row.ElementValues) > 0 && string(row.ElementValues) != "null" {
		_ = json.Unmarshal(row.ElementValues, &elements)
	}
	def := row.DefaultValue
	if len(def) == 0 {
		def = []byte("null")
	}
	createdAt := ""
	if row.CreatedAt.Valid {
		createdAt = row.CreatedAt.Time.UTC().Format("2006-01-02T15:04:05.000000Z")
	}
	if elements == nil {
		elements = []string{}
	}
	return VariableResponse{
		ID:          uuidString(row.ID),
		Key:         row.Key,
		Name:        row.Name,
		Description: row.Description,
		Type:        domain.VarType(row.ValueType),
		Required:    row.Required,
		Default:     json.RawMessage(def),
		IsEnum:      row.IsEnum,
		Options:     respOpts,
		Elements:    elements,
		Fields:      []FieldResponse{},
		CreatedAt:   createdAt,
	}, nil
}

// buildVarResponseFromUpdate assembles a VariableResponse from an UpdateVariableRow
// and a slice of validator.OptionDTO.
func buildVarResponseFromUpdate(row gen.UpdateVariableRow, opts []validator.OptionDTO) (VariableResponse, error) {
	respOpts := make([]OptionResponse, 0, len(opts))
	for _, opt := range opts {
		val, err := json.Marshal(opt.Value)
		if err != nil {
			return VariableResponse{}, err
		}
		respOpts = append(respOpts, OptionResponse{Key: opt.Key, Value: val})
	}
	var elements []string
	if len(row.ElementValues) > 0 && string(row.ElementValues) != "null" {
		_ = json.Unmarshal(row.ElementValues, &elements)
	}
	def := row.DefaultValue
	if len(def) == 0 {
		def = []byte("null")
	}
	createdAt := ""
	if row.CreatedAt.Valid {
		createdAt = row.CreatedAt.Time.UTC().Format("2006-01-02T15:04:05.000000Z")
	}
	if elements == nil {
		elements = []string{}
	}
	return VariableResponse{
		ID:          uuidString(row.ID),
		Key:         row.Key,
		Name:        row.Name,
		Description: row.Description,
		Type:        domain.VarType(row.ValueType),
		Required:    row.Required,
		Default:     json.RawMessage(def),
		IsEnum:      row.IsEnum,
		Options:     respOpts,
		Elements:    elements,
		Fields:      []FieldResponse{},
		CreatedAt:   createdAt,
	}, nil
}

// buildVarResponseFromGen assembles a VariableResponse from DB rows (used for
// list/get where options are loaded separately from the DB).
func buildVarResponseFromGen(row gen.ListVariablesByDefinitionRow, opts []gen.VariableOption) (VariableResponse, error) {
	respOpts := make([]OptionResponse, 0, len(opts))
	for _, opt := range opts {
		val := opt.OptionValue
		if len(val) == 0 {
			val = []byte("null")
		}
		respOpts = append(respOpts, OptionResponse{Key: opt.OptionKey, Value: json.RawMessage(val)})
	}
	return assembleVarResponseFromRow(row, respOpts)
}

// buildVarResponseFromGetRow assembles from a GetVariableByIDRow (for single-variable GET).
func buildVarResponseFromGetRow(row gen.GetVariableByIDRow, opts []gen.VariableOption) (VariableResponse, error) {
	respOpts := make([]OptionResponse, 0, len(opts))
	for _, opt := range opts {
		val := opt.OptionValue
		if len(val) == 0 {
			val = []byte("null")
		}
		respOpts = append(respOpts, OptionResponse{Key: opt.OptionKey, Value: json.RawMessage(val)})
	}
	var elements []string
	if len(row.ElementValues) > 0 && string(row.ElementValues) != "null" {
		_ = json.Unmarshal(row.ElementValues, &elements)
	}
	def := row.DefaultValue
	if len(def) == 0 {
		def = []byte("null")
	}
	createdAt := ""
	if row.CreatedAt.Valid {
		createdAt = row.CreatedAt.Time.UTC().Format("2006-01-02T15:04:05.000000Z")
	}
	if elements == nil {
		elements = []string{}
	}
	return VariableResponse{
		ID:          uuidString(row.ID),
		Key:         row.Key,
		Name:        row.Name,
		Description: row.Description,
		Type:        domain.VarType(row.ValueType),
		Required:    row.Required,
		Default:     json.RawMessage(def),
		IsEnum:      row.IsEnum,
		Options:     respOpts,
		Elements:    elements,
		Fields:      []FieldResponse{},
		CreatedAt:   createdAt,
	}, nil
}

func assembleVarResponseFromRow(row gen.ListVariablesByDefinitionRow, opts []OptionResponse) (VariableResponse, error) {
	var elements []string
	if len(row.ElementValues) > 0 && string(row.ElementValues) != "null" {
		_ = json.Unmarshal(row.ElementValues, &elements)
	}
	def := row.DefaultValue
	if len(def) == 0 {
		def = []byte("null")
	}
	createdAt := ""
	if row.CreatedAt.Valid {
		createdAt = row.CreatedAt.Time.UTC().Format("2006-01-02T15:04:05.000000Z")
	}
	if elements == nil {
		elements = []string{}
	}
	return VariableResponse{
		ID:          uuidString(row.ID),
		Key:         row.Key,
		Name:        row.Name,
		Description: row.Description,
		Type:        domain.VarType(row.ValueType),
		Required:    row.Required,
		Default:     json.RawMessage(def),
		IsEnum:      row.IsEnum,
		Options:     opts,
		Elements:    elements,
		CreatedAt:   createdAt,
	}, nil
}

func optionsFromDTO(in []validator.OptionDTO) []validator.OptionDTO {
	return append([]validator.OptionDTO(nil), in...)
}

// defaultToJSON serialises a variable's `default` for the DB column.
//
// Three states must round-trip distinctly:
//
//	present=false        → nil bytes (DB column stays NULL).
//	present=true, val=nil → []byte("null") (explicit JSON null).
//	present=true, val=x   → json.Marshal(x).
func defaultToJSON(val any, present bool) ([]byte, error) {
	if !present {
		return nil, nil
	}
	if val == nil {
		return []byte("null"), nil
	}
	return json.Marshal(val)
}

// elementsToJSON serialises the elements slice for the DB column.
//
// Rules:
//   - non-array_string type, no elements → nil (NULL in DB).
//   - array_string type with elements    → JSON array.
//   - array_string type, no elements     → nil (NULL; validator rejects this but
//     the handler must not panic).
func elementsToJSON(vt domain.VarType, elements []string) ([]byte, error) {
	if vt != domain.VarTypeArrayString || len(elements) == 0 {
		return nil, nil
	}
	return json.Marshal(elements)
}
