package integration

import (
	"encoding/json"
	"errors"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"

	"github.com/mekari/calculation-engine/server/internal/api"
	"github.com/mekari/calculation-engine/server/internal/domain"
	"github.com/mekari/calculation-engine/server/internal/engine"
	"github.com/mekari/calculation-engine/server/internal/validator"
)

// evaluate runs the latest published version against the payload.
func (h *Handler) evaluate(w http.ResponseWriter, r *http.Request) {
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
	row, err := h.DB.Q.GetLatestPublishedByKey(r.Context(), key)
	if errors.Is(err, pgx.ErrNoRows) {
		api.WriteNotFound(w, "rule not found")
		return
	}
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	// Load variables for this definition.
	varRows, err := h.DB.Q.ListVariablesByDefinitionWithOptions(r.Context(), row.DefID)
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	// Bulk-fetch record fields for any record_list variables.
	fieldsByVarID, err := h.loadRecordFieldsForOptionRows(r, varRows)
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	// Build the variable registry (with options and record fields).
	varDefs := buildVariableDefs(varRows, fieldsByVarID)
	registry := validator.BuildRegistry(varDefs)

	// FR-10, §10: apply case-type defaults if req.CaseType is set.
	// Precedence: defaults from registry → case-type values → explicit payload (last wins).
	if req.CaseType != "" {
		ctVals, err := h.DB.Q.GetCaseTypeWithValues(r.Context(), req.CaseType)
		if err != nil {
			api.WriteInternal(w, err)
			return
		}
		if len(ctVals) == 0 {
			// No rows means the key doesn't exist.
			api.WriteError(w, http.StatusUnprocessableEntity, "UNKNOWN_CASE_TYPE",
				"case type '"+req.CaseType+"' not found", nil)
			return
		}
		// Merge case-type values into payload (payload overrides case-type values).
		for _, ctv := range ctVals {
			if _, already := req.Variables[ctv.VarKey]; !already {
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
