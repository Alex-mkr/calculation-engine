// Package integration implements the External Integration API (SPEC §14.2).
//
// Three endpoints (FR-21):
//   GET  /v1/integration/rules               — list published rules
//   GET  /v1/integration/rules/{key}         — get rule detail with variables
//   POST /v1/integration/rules/{key}/evaluate — evaluate against a payload
//
// All endpoints are scoped to the company_id from the tenancy middleware.
// Cross-company reads return 404 (not 403) to prevent existence leaks.
package integration

import (
	"encoding/json"
	"errors"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/mekari/calculation-engine/server/internal/api"
	"github.com/mekari/calculation-engine/server/internal/db"
	"github.com/mekari/calculation-engine/server/internal/db/gen"
	"github.com/mekari/calculation-engine/server/internal/domain"
	"github.com/mekari/calculation-engine/server/internal/engine"
	"github.com/mekari/calculation-engine/server/internal/tenancy"
	"github.com/mekari/calculation-engine/server/internal/validator"
)

// ─── Response types ───────────────────────────────────────────────────────────

// RuleListResponse is the shape for GET /v1/integration/rules (§14.2/1).
type RuleListResponse struct {
	Rules []RuleSummary `json:"rules"`
}

// RuleSummary is one entry in the list response.
type RuleSummary struct {
	Key     string `json:"key"`
	Name    string `json:"name"`
	Version int32  `json:"version"`
}

// RuleDetailResponse is the shape for GET /v1/integration/rules/{key} (§14.2/2).
type RuleDetailResponse struct {
	Key       string             `json:"key"`
	Name      string             `json:"name"`
	Version   int32              `json:"version"`
	RuleTree  json.RawMessage    `json:"ruleTree"`
	Variables []VariableDetail   `json:"variables"`
}

// VariableDetail is one variable's detail returned in the rule-detail endpoint.
type VariableDetail struct {
	Key      string              `json:"key"`
	Name     string              `json:"name"`
	Type     domain.VarType      `json:"type"`
	Required bool                `json:"required"`
	IsEnum   bool                `json:"isEnum"`
	Options  []OptionDetail      `json:"options,omitempty"`
	Fields   []FieldDetail       `json:"fields,omitempty"`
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
	r.Use(tenancy.Middleware)
	h := NewHandler(database)
	r.Get("/rules", h.listRules)
	r.Get("/rules/{key}", h.getRuleDetail)
	r.Post("/rules/{key}/evaluate", h.evaluate)
	return r
}

// ─── listRules ────────────────────────────────────────────────────────────────

// listRules returns all published rules for the calling company.
func (h *Handler) listRules(w http.ResponseWriter, r *http.Request) {
	companyID, err := tenancy.CompanyIDFrom(r.Context())
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	rows, err := h.DB.Q.ListPublishedRulesByCompany(r.Context(), companyID)
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	rules := make([]RuleSummary, len(rows))
	for i, row := range rows {
		rules[i] = RuleSummary{
			Key:     row.Key,
			Name:    row.Name,
			Version: row.Version,
		}
	}
	api.WriteJSON(w, http.StatusOK, RuleListResponse{Rules: rules})
}

// ─── getRuleDetail ────────────────────────────────────────────────────────────

// getRuleDetail returns the latest published version's rule tree and variable metadata.
func (h *Handler) getRuleDetail(w http.ResponseWriter, r *http.Request) {
	companyID, err := tenancy.CompanyIDFrom(r.Context())
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	key := chi.URLParam(r, "key")
	if key == "" {
		api.WriteNotFound(w, "rule not found")
		return
	}

	row, err := h.DB.Q.GetLatestPublishedByKey(r.Context(), gen.GetLatestPublishedByKeyParams{
		Key:       key,
		CompanyID: companyID,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		api.WriteNotFound(w, "rule not found")
		return
	}
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	varRows, err := h.DB.Q.ListVariablesForVersion(r.Context(), row.VersionID)
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	// Bulk-fetch record fields for any record_list variables.
	fieldsByVarID, err := h.loadRecordFieldsForRows(r, varRows)
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	varDetails := buildVariableDetailsWithFields(varRows, fieldsByVarID)

	ruleTree := json.RawMessage(row.RuleTree)
	if len(ruleTree) == 0 {
		ruleTree = json.RawMessage("{}")
	}

	api.WriteJSON(w, http.StatusOK, RuleDetailResponse{
		Key:       row.Key,
		Name:      row.Name,
		Version:   row.Version,
		RuleTree:  ruleTree,
		Variables: varDetails,
	})
}

// ─── evaluate ─────────────────────────────────────────────────────────────────

// evaluate runs the latest published version against the payload.
func (h *Handler) evaluate(w http.ResponseWriter, r *http.Request) {
	companyID, err := tenancy.CompanyIDFrom(r.Context())
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	key := chi.URLParam(r, "key")
	if key == "" {
		api.WriteNotFound(w, "rule not found")
		return
	}

	var req EvaluateRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		api.WriteBadJSON(w, "request body is not valid JSON")
		return
	}
	if req.Variables == nil {
		req.Variables = map[string]any{}
	}

	// Fetch the latest published version.
	row, err := h.DB.Q.GetLatestPublishedByKey(r.Context(), gen.GetLatestPublishedByKeyParams{
		Key:       key,
		CompanyID: companyID,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		api.WriteNotFound(w, "rule not found")
		return
	}
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	// Load variables for this version.
	varRows, err := h.DB.Q.ListVariablesForVersion(r.Context(), row.VersionID)
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	// Bulk-fetch record fields for any record_list variables.
	fieldsByVarID, err := h.loadRecordFieldsForRows(r, varRows)
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	// Build the variable registry (with options and record fields).
	varDefs := buildVariableDefsFromRowsWithFields(varRows, fieldsByVarID)
	registry := validator.BuildRegistry(varDefs)

	// FR-10, §10: apply case-type defaults if req.CaseType is set.
	// Precedence: defaults from registry → case-type values → explicit payload (last wins).
	if req.CaseType != "" {
		ctVals, err := h.DB.Q.GetCaseTypeWithValues(r.Context(), gen.GetCaseTypeWithValuesParams{
			Key:       req.CaseType,
			CompanyID: companyID,
		})
		if err != nil {
			api.WriteInternal(w, err)
			return
		}
		if len(ctVals) == 0 {
			// No rows means the key doesn't exist for this company.
			api.WriteError(w, http.StatusUnprocessableEntity, "UNKNOWN_CASE_TYPE",
				"case type '"+req.CaseType+"' not found", nil)
			return
		}
		// Merge case-type values into payload (payload overrides case-type values).
		for _, ctv := range ctVals {
			if _, already := req.Variables[ctv.VarKey]; !already {
				// Decode the JSONB value to a Go value.
				var decoded any
				if err := json.Unmarshal(ctv.Value, &decoded); err == nil {
					req.Variables[ctv.VarKey] = decoded
				}
			}
		}
	}

	// Coerce payload variables.
	coerced, err := engine.CoerceVars(req.Variables, registry)
	if err != nil {
		if ee, ok := err.(*engine.EngineError); ok {
			api.WriteError(w, http.StatusUnprocessableEntity, ee.Code, ee.Message, nil)
			return
		}
		api.WriteInternal(w, err)
		return
	}

	// Parse the rule tree.
	var rootNode domain.RuleNode
	if err := json.Unmarshal(row.RuleTree, &rootNode); err != nil {
		api.WriteInternal(w, err)
		return
	}

	// Evaluate.
	result, err := engine.Evaluate(&rootNode, coerced, registry, engine.EvaluateOptions{
		EnableTrace: req.Trace,
	})
	if err != nil {
		if ee, ok := err.(*engine.EngineError); ok {
			api.WriteError(w, http.StatusUnprocessableEntity, ee.Code, ee.Message, nil)
			return
		}
		api.WriteInternal(w, err)
		return
	}

	api.WriteJSON(w, http.StatusOK, EvaluateResponse{
		Value:       result.Value.StringFixed(2),
		RuleVersion: row.Version,
		Trace:       result.Trace,
	})
}

// ─── helpers ──────────────────────────────────────────────────────────────────

// loadRecordFieldsForRows bulk-fetches record fields for all record_list variables
// in the rows slice. Returns a map from variable ID string → []gen.VariableRecordField.
func (h *Handler) loadRecordFieldsForRows(r *http.Request, rows []gen.ListVariablesForVersionRow) (map[string][]gen.VariableRecordField, error) {
	// Collect IDs of record_list variables.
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

// buildVariableDetailsWithFields converts ListVariablesForVersionRow slice to VariableDetail slice,
// including record fields from the bulk-loaded map.
func buildVariableDetailsWithFields(rows []gen.ListVariablesForVersionRow, fieldsByVarID map[string][]gen.VariableRecordField) []VariableDetail {
	if len(rows) == 0 {
		return []VariableDetail{}
	}

	var result []VariableDetail
	var cur *VariableDetail
	var curIDStr string

	for _, row := range rows {
		idStr := uuidString(row.ID)
		if cur == nil || cur.Key != row.Key {
			if cur != nil {
				// Attach fields for the previous variable.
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
			vd := VariableDetail{
				Key:      row.Key,
				Name:     row.Name,
				Type:     domain.VarType(row.ValueType),
				Required: row.Required,
				IsEnum:   row.IsEnum,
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

// buildVariableDefsFromRowsWithFields converts ListVariablesForVersionRow slice to []domain.VariableDef,
// including record fields from the bulk-loaded map so the engine can coerce record_list values.
func buildVariableDefsFromRowsWithFields(rows []gen.ListVariablesForVersionRow, fieldsByVarID map[string][]gen.VariableRecordField) []domain.VariableDef {
	if len(rows) == 0 {
		return nil
	}

	var result []domain.VariableDef
	var cur *domain.VariableDef
	var curIDStr string

	for _, row := range rows {
		idStr := uuidString(row.ID)
		if cur == nil || cur.Key != row.Key {
			if cur != nil {
				// Attach fields for the previous variable.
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
			vd := domain.VariableDef{
				ID:             idStr,
				CompanyID:      row.CompanyID,
				Key:            row.Key,
				Name:           row.Name,
				Type:           domain.VarType(row.ValueType),
				Required:       row.Required,
				Default:        def,
				DefaultPresent: len(row.DefaultValue) > 0,
				IsEnum:         row.IsEnum,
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
// Copied from config package — avoids a package-level dependency for a trivial helper.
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
