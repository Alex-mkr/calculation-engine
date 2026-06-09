// Package eval provides the shared evaluate pipeline used by both the
// Configuration API (evaluate-preview against a draft) and the External
// Integration API (evaluate against a published version).
//
// The pipeline covers: load variables → build registry → merge case-type
// defaults → merge payload → coerce → parse rule tree → evaluate.
//
// Neither handler imports the other; they both import this package instead.
// Callers receive a Result and write their own response so they can add
// surface-specific fields (e.g. ruleVersion in the integration response).
package eval

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/shopspring/decimal"

	"github.com/mekari/calculation-engine/server/internal/api"
	"github.com/mekari/calculation-engine/server/internal/db"
	"github.com/mekari/calculation-engine/server/internal/db/gen"
	"github.com/mekari/calculation-engine/server/internal/domain"
	"github.com/mekari/calculation-engine/server/internal/engine"
	"github.com/mekari/calculation-engine/server/internal/validator"
)

// Request is the wire shape for an evaluate call (preview or integration).
type Request struct {
	CaseType  string         `json:"caseType"`
	Variables map[string]any `json:"variables"`
	Trace     bool           `json:"trace"`
}

// Result carries the evaluation output. Callers embed this in their own
// response shape (adding surface-specific fields like ruleVersion).
type Result struct {
	Value decimal.Decimal
	Trace *engine.Trace
}

// VersionSource carries the pre-loaded version row. The caller fetches the
// correct version (draft vs. published) and packages it here.
type VersionSource struct {
	RuleTree   []byte
	DefID      pgtype.UUID
	VersionNum int32
}

// Run executes the full evaluate pipeline against the provided rule-tree and
// variable set. It returns (*Result, true) on success. On any error it writes
// the appropriate HTTP response to w and returns (nil, false); the caller must
// not write anything further.
func Run(
	ctx context.Context,
	w http.ResponseWriter,
	database *db.DB,
	src VersionSource,
	req Request,
) (*Result, bool) {
	if req.Variables == nil {
		req.Variables = map[string]any{}
	}

	// Load variables for this definition (includes options + element_values).
	varRows, err := database.Q.ListVariablesByDefinitionWithOptions(ctx, src.DefID)
	if err != nil {
		api.WriteInternal(w, err)
		return nil, false
	}

	// Bulk-fetch record fields for any record_list variables.
	fieldsByVarID, err := loadRecordFields(ctx, database, varRows)
	if err != nil {
		api.WriteInternal(w, err)
		return nil, false
	}

	// Build the variable registry (with options and record fields).
	varDefs := buildVariableDefs(varRows, fieldsByVarID)
	registry := validator.BuildRegistry(varDefs)

	// FR-10, §10: apply case-type defaults if req.CaseType is set.
	// Precedence: defaults from registry → case-type values → explicit payload (last wins).
	if req.CaseType != "" {
		ctVals, err := database.Q.GetCaseTypeWithValues(ctx, req.CaseType)
		if err != nil {
			api.WriteInternal(w, err)
			return nil, false
		}
		if len(ctVals) == 0 {
			api.WriteError(w, http.StatusUnprocessableEntity, "UNKNOWN_CASE_TYPE",
				fmt.Sprintf("case type %q not found", req.CaseType), nil)
			return nil, false
		}
		// Merge case-type values into payload (payload overrides case-type values).
		// A failed JSON unmarshal here means the case-type row is corrupt — fail
		// loudly so the operator can fix it, rather than evaluating with stale
		// or missing master-data values.
		for _, ctv := range ctVals {
			if _, already := req.Variables[ctv.VarKey]; already {
				continue
			}
			var decoded any
			if err := json.Unmarshal(ctv.Value, &decoded); err != nil {
				api.WriteError(w, http.StatusUnprocessableEntity, "CORRUPT_CASE_TYPE_VALUE",
					fmt.Sprintf("case type %q value for %q is not valid JSON: %v",
						req.CaseType, ctv.VarKey, err),
					nil)
				return nil, false
			}
			req.Variables[ctv.VarKey] = decoded
		}
	}

	// Coerce payload variables.
	coerced, err := engine.CoerceVars(req.Variables, registry)
	if err != nil {
		if ee, ok := err.(*engine.EngineError); ok {
			api.WriteError(w, http.StatusUnprocessableEntity, ee.Code, ee.Message, nil)
			return nil, false
		}
		api.WriteInternal(w, err)
		return nil, false
	}

	// Parse the rule tree. An empty/corrupt rule_tree column shouldn't 500 —
	// surface it as 422 INVALID_RULE_TREE so the caller sees a structured
	// error instead of a generic internal-server-error.
	if len(src.RuleTree) == 0 || string(src.RuleTree) == "null" || string(src.RuleTree) == "{}" {
		api.WriteError(w, http.StatusUnprocessableEntity, "INVALID_RULE_TREE",
			"the rule has no body — save a formula before evaluating", nil)
		return nil, false
	}
	var rootNode domain.RuleNode
	if err := json.Unmarshal(src.RuleTree, &rootNode); err != nil {
		api.WriteError(w, http.StatusUnprocessableEntity, "INVALID_RULE_TREE",
			fmt.Sprintf("stored rule tree is not valid JSON: %v", err), nil)
		return nil, false
	}

	// Evaluate.
	result, err := engine.Evaluate(&rootNode, coerced, registry, engine.EvaluateOptions{
		EnableTrace: req.Trace,
	})
	if err != nil {
		if ee, ok := err.(*engine.EngineError); ok {
			api.WriteError(w, http.StatusUnprocessableEntity, ee.Code, ee.Message, nil)
			return nil, false
		}
		api.WriteInternal(w, err)
		return nil, false
	}

	return &Result{Value: result.Value, Trace: result.Trace}, true
}

// ─── internal helpers ─────────────────────────────────────────────────────────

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

// loadRecordFields bulk-fetches record fields for all record_list variables.
func loadRecordFields(
	ctx context.Context,
	database *db.DB,
	rows []gen.ListVariablesByDefinitionWithOptionsRow,
) (map[string][]gen.VariableRecordField, error) {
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
	fields, err := database.Q.ListRecordFieldsForVariables(ctx, ids)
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

// buildVariableDefs converts ListVariablesByDefinitionWithOptionsRow slice to
// []domain.VariableDef, attaching record fields from the bulk-loaded map.
func buildVariableDefs(
	rows []gen.ListVariablesByDefinitionWithOptionsRow,
	fieldsByVarID map[string][]gen.VariableRecordField,
) []domain.VariableDef {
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
