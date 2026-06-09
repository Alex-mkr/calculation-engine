package config

import (
	"encoding/json"
	"errors"
	"net/http"

	"github.com/jackc/pgx/v5"

	"github.com/mekari/calculation-engine/server/internal/api"
	"github.com/mekari/calculation-engine/server/internal/domain"
	"github.com/mekari/calculation-engine/server/internal/validator"
)

// validateTree handles POST /definitions/{id}/validate.
// Runs save-time validation on the provided rule tree without persisting anything.
func (h *DefinitionsHandler) validateTree(w http.ResponseWriter, r *http.Request) {
	defID, ok := parseUUIDParam(r, "id")
	if !ok {
		api.WriteNotFound(w, "definition not found")
		return
	}

	def, err := h.DB.Q.GetDefinitionByID(r.Context(), defID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			api.WriteNotFound(w, "definition not found")
			return
		}
		api.WriteInternal(w, err)
		return
	}

	var req ValidateRequest
	if err := decodeDefJSON(r.Body, &req); err != nil {
		api.WriteBadJSON(w, "request body is not valid JSON")
		return
	}
	if len(req.RuleTree) == 0 || string(req.RuleTree) == "null" {
		api.WriteJSON(w, http.StatusOK, ValidateResponse{
			Valid:  false,
			Errors: []api.FieldError{{Path: "ruleTree", Code: "MISSING_FIELD", Message: "ruleTree is required"}},
		})
		return
	}

	var rootNode domain.RuleNode
	if err := json.Unmarshal(req.RuleTree, &rootNode); err != nil {
		api.WriteJSON(w, http.StatusOK, ValidateResponse{
			Valid:  false,
			Errors: []api.FieldError{{Path: "ruleTree", Code: "INVALID_JSON", Message: "ruleTree is not valid JSON"}},
		})
		return
	}

	// Load variable registry from the definition's own variables.
	varDefs, err := h.loadDefinitionVariables(r, def.ID)
	if err != nil {
		api.WriteInternal(w, err)
		return
	}
	registry := validator.BuildRegistry(varDefs)

	treeErrs := validator.ValidateRuleTree(&rootNode, registry)
	if len(treeErrs) > 0 {
		api.WriteJSON(w, http.StatusOK, ValidateResponse{
			Valid:  false,
			Errors: defValidatorToAPIErrors(treeErrs),
		})
		return
	}

	api.WriteJSON(w, http.StatusOK, ValidateResponse{Valid: true})
}
