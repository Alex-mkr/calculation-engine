// Package integration implements the External Integration API (SPEC §14.2).
//
// Three endpoints (FR-21):
//   GET  /v1/integration/rules               — list published rules
//   GET  /v1/integration/rules/{key}         — get rule detail with variables
//   POST /v1/integration/rules/{key}/evaluate — evaluate against a payload
//
// Tenancy has been removed: no X-Company-Id header, no company_id filtering.
package integration

import (
	"encoding/json"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/mekari/calculation-engine/server/internal/db"
	"github.com/mekari/calculation-engine/server/internal/db/gen"
	"github.com/mekari/calculation-engine/server/internal/domain"
	"github.com/mekari/calculation-engine/server/internal/engine"
)

// ─── Response types ───────────────────────────────────────────────────────────

// RuleListResponse is the shape for GET /v1/integration/rules (§14.2/1).
type RuleListResponse struct {
	Rules []RuleSummary `json:"rules"`
}

// RuleSummary is one entry in the list response.
type RuleSummary struct {
	Key         string `json:"key"`
	Name        string `json:"name"`
	Description string `json:"description"`
	CompanyID   string `json:"companyId"`
	Version     int32  `json:"version"`
}

// RuleDetailResponse is the shape for GET /v1/integration/rules/{key} (§14.2/2).
type RuleDetailResponse struct {
	Key         string           `json:"key"`
	Name        string           `json:"name"`
	Description string           `json:"description"`
	CompanyID   string           `json:"companyId"`
	Version     int32            `json:"version"`
	RuleTree    json.RawMessage  `json:"ruleTree"`
	Variables   []VariableDetail `json:"variables"`
}

// VariableDetail is one variable's detail returned in the rule-detail endpoint.
type VariableDetail struct {
	Key         string         `json:"key"`
	Name        string         `json:"name"`
	Description string         `json:"description"`
	Type        domain.VarType `json:"type"`
	Required    bool           `json:"required"`
	IsEnum      bool           `json:"isEnum"`
	Options     []OptionDetail `json:"options,omitempty"`
	Fields      []FieldDetail  `json:"fields,omitempty"`
	Elements    []string       `json:"elements,omitempty"`
}

// FieldDetail is one field in a record_list variable.
type FieldDetail struct {
	Key  string         `json:"key"`
	Type domain.VarType `json:"type"`
}

// OptionDetail is one enum option in the variable detail.
type OptionDetail struct {
	Key   string          `json:"key"`
	Value json.RawMessage `json:"value"`
}

// EvaluateRequest is the wire shape for POST /v1/integration/rules/{key}/evaluate.
type EvaluateRequest struct {
	CaseType  string         `json:"caseType"`
	Variables map[string]any `json:"variables"`
	Trace     bool           `json:"trace"`
}

// EvaluateResponse is the response for the evaluate endpoint (§14.2/3).
type EvaluateResponse struct {
	Value       string        `json:"value"`
	RuleVersion int32         `json:"ruleVersion"`
	Trace       *engine.Trace `json:"trace,omitempty"`
}

// ─── Handler ──────────────────────────────────────────────────────────────────

// Handler holds the External Integration API handler.
type Handler struct {
	DB *db.DB
}

// NewHandler constructs the handler.
func NewHandler(database *db.DB) *Handler {
	return &Handler{DB: database}
}

// NewRouter builds a chi.Router for the integration surface.
// The caller mounts it under /v1/integration.
func NewRouter(database *db.DB) http.Handler {
	r := chi.NewRouter()
	h := NewHandler(database)
	r.Get("/rules", h.listRules)
	r.Get("/rules/{key}", h.getRuleDetail)
	r.Post("/rules/{key}/evaluate", h.evaluate)
	return r
}

// ─── helpers ──────────────────────────────────────────────────────────────────

// loadRecordFieldsForOptionRows bulk-fetches record fields for all record_list
// variables in the rows slice. Returns a map from variable ID string →
// []gen.VariableRecordField.
func (h *Handler) loadRecordFieldsForOptionRows(r *http.Request, rows []gen.ListVariablesByDefinitionWithOptionsRow) (map[string][]gen.VariableRecordField, error) {
	var ids []pgtype.UUID
	seen := make(map[pgtype.UUID]bool)
	for _, row := range rows {
		if row.ValueType == string(domain.VarTypeRecordList) {
			if !seen[row.ID] {
				ids = append(ids, row.ID)
				seen[row.ID] = true
			}
		}
	}
	if len(ids) == 0 {
		return map[string][]gen.VariableRecordField{}, nil
	}

	fields, err := h.DB.Q.ListRecordFieldsForVariables(r.Context(), ids)
	if err != nil {
		return nil, err
	}

	byID := make(map[string][]gen.VariableRecordField, len(ids))
	for _, f := range fields {
		key := uuidString(f.VariableID)
		byID[key] = append(byID[key], f)
	}
	return byID, nil
}

// buildVariableDetails converts ListVariablesByDefinitionWithOptionsRow slice to
// VariableDetail slice, attaching record fields from the bulk-loaded map.
func buildVariableDetails(rows []gen.ListVariablesByDefinitionWithOptionsRow, fieldsByVarID map[string][]gen.VariableRecordField) []VariableDetail {
	if len(rows) == 0 {
		return []VariableDetail{}
	}

	var result []VariableDetail
	var cur *VariableDetail
	var curIDStr string

	for _, row := range rows {
		idStr := uuidString(row.ID)
		if cur == nil || curIDStr != idStr {
			if cur != nil {
				if rf, ok := fieldsByVarID[curIDStr]; ok {
					for _, f := range rf {
						cur.Fields = append(cur.Fields, FieldDetail{
							Key:  f.FieldKey,
							Type: domain.VarType(f.FieldType),
						})
					}
				}
				result = append(result, *cur)
			}
			var elements []string
			if len(row.ElementValues) > 0 && string(row.ElementValues) != "null" {
				_ = json.Unmarshal(row.ElementValues, &elements)
			}
			vd := VariableDetail{
				Key:         row.Key,
				Name:        row.Name,
				Description: row.Description,
				Type:        domain.VarType(row.ValueType),
				Required:    row.Required,
				IsEnum:      row.IsEnum,
				Elements:    elements,
			}
			cur = &vd
			curIDStr = idStr
		}
		if row.OptionKey.Valid {
			var optVal json.RawMessage
			if len(row.OptionValue) > 0 {
				optVal = json.RawMessage(row.OptionValue)
			} else {
				optVal = json.RawMessage("null")
			}
			cur.Options = append(cur.Options, OptionDetail{
				Key:   row.OptionKey.String,
				Value: optVal,
			})
		}
	}
	if cur != nil {
		if rf, ok := fieldsByVarID[curIDStr]; ok {
			for _, f := range rf {
				cur.Fields = append(cur.Fields, FieldDetail{
					Key:  f.FieldKey,
					Type: domain.VarType(f.FieldType),
				})
			}
		}
		result = append(result, *cur)
	}
	return result
}

// buildVariableDefs converts ListVariablesByDefinitionWithOptionsRow slice to
// []domain.VariableDef, attaching record fields from the bulk-loaded map.
func buildVariableDefs(rows []gen.ListVariablesByDefinitionWithOptionsRow, fieldsByVarID map[string][]gen.VariableRecordField) []domain.VariableDef {
	if len(rows) == 0 {
		return nil
	}

	var result []domain.VariableDef
	var cur *domain.VariableDef
	var curIDStr string

	for _, row := range rows {
		idStr := uuidString(row.ID)
		if cur == nil || curIDStr != idStr {
			if cur != nil {
				if rf, ok := fieldsByVarID[curIDStr]; ok {
					for _, f := range rf {
						cur.Fields = append(cur.Fields, domain.RecordField{
							Key:  f.FieldKey,
							Type: domain.VarType(f.FieldType),
						})
					}
				}
				result = append(result, *cur)
			}
			var def any
			if len(row.DefaultValue) > 0 && string(row.DefaultValue) != "null" {
				_ = json.Unmarshal(row.DefaultValue, &def)
			}
			var elements []string
			if len(row.ElementValues) > 0 && string(row.ElementValues) != "null" {
				_ = json.Unmarshal(row.ElementValues, &elements)
			}
			vd := domain.VariableDef{
				ID:             idStr,
				DefinitionID:   uuidString(row.DefinitionID),
				Key:            row.Key,
				Name:           row.Name,
				Description:    row.Description,
				Type:           domain.VarType(row.ValueType),
				Required:       row.Required,
				Default:        def,
				DefaultPresent: len(row.DefaultValue) > 0,
				IsEnum:         row.IsEnum,
				Elements:       elements,
			}
			cur = &vd
			curIDStr = idStr
		}
		if row.OptionKey.Valid {
			var optVal any
			_ = json.Unmarshal(row.OptionValue, &optVal)
			cur.Options = append(cur.Options, domain.EnumOption{
				Key:   row.OptionKey.String,
				Value: optVal,
			})
		}
	}
	if cur != nil {
		if rf, ok := fieldsByVarID[curIDStr]; ok {
			for _, f := range rf {
				cur.Fields = append(cur.Fields, domain.RecordField{
					Key:  f.FieldKey,
					Type: domain.VarType(f.FieldType),
				})
			}
		}
		result = append(result, *cur)
	}
	return result
}

// uuidString converts a pgtype.UUID to its standard hyphenated hex string.
func uuidString(u pgtype.UUID) string {
	if !u.Valid {
		return ""
	}
	b := u.Bytes
	const hex = "0123456789abcdef"
	out := make([]byte, 36)
	idx := 0
	for i, x := range b {
		if i == 4 || i == 6 || i == 8 || i == 10 {
			out[idx] = '-'
			idx++
		}
		out[idx] = hex[x>>4]
		out[idx+1] = hex[x&0x0f]
		idx += 2
	}
	return string(out)
}
