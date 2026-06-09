package config

import (
	"encoding/json"
	"errors"
	"net/http"

	"github.com/jackc/pgx/v5"

	"github.com/mekari/calculation-engine/server/internal/api"
	"github.com/mekari/calculation-engine/server/internal/db/gen"
	"github.com/mekari/calculation-engine/server/internal/domain"
	"github.com/mekari/calculation-engine/server/internal/validator"
)

// updateDraft handles PUT /definitions/{id}/draft.
// The request body carries only the ruleTree; the variable registry is loaded
// from the definition's own variables (via definition_id FK).
func (h *DefinitionsHandler) updateDraft(w http.ResponseWriter, r *http.Request) {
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

	var req UpdateDraftRequest
	if err := decodeDefJSON(r.Body, &req); err != nil {
		api.WriteBadJSON(w, "request body is not valid JSON")
		return
	}
	if len(req.RuleTree) == 0 || string(req.RuleTree) == "null" {
		api.WriteValidationFailed(w, []api.FieldError{{Path: "ruleTree", Code: "MISSING_FIELD", Message: "ruleTree is required"}})
		return
	}

	var rootNode domain.RuleNode
	if err := json.Unmarshal(req.RuleTree, &rootNode); err != nil {
		api.WriteValidationFailed(w, []api.FieldError{{Path: "ruleTree", Code: "INVALID_JSON", Message: "ruleTree is not valid JSON"}})
		return
	}

	// Load variable registry from this definition's own variables.
	varDefs, err := h.loadDefinitionVariables(r, def.ID)
	if err != nil {
		api.WriteInternal(w, err)
		return
	}
	registry := validator.BuildRegistry(varDefs)

	treeErrs := validator.ValidateRuleTree(&rootNode, registry)
	if len(treeErrs) > 0 {
		api.WriteValidationFailed(w, defValidatorToAPIErrors(treeErrs))
		return
	}

	referencedVars := validator.ExtractReferencedVars(&rootNode)

	tx, err := h.DB.Pool.Begin(r.Context())
	if err != nil {
		api.WriteInternal(w, err)
		return
	}
	defer func() { _ = tx.Rollback(r.Context()) }()
	qtx := h.DB.Q.WithTx(tx)

	draftVer, err := qtx.GetDraftVersion(r.Context(), def.ID)
	if errors.Is(err, pgx.ErrNoRows) {
		nextVer, err2 := qtx.GetNextVersionNumber(r.Context(), def.ID)
		if err2 != nil {
			api.WriteInternal(w, err2)
			return
		}
		draftVer, err = qtx.CreateDraftVersion(r.Context(), gen.CreateDraftVersionParams{
			DefinitionID:   def.ID,
			Version:        nextVer,
			RuleTree:       req.RuleTree,
			ReferencedVars: referencedVars,
		})
		if err != nil {
			api.WriteInternal(w, err)
			return
		}
	} else if err != nil {
		api.WriteInternal(w, err)
		return
	} else {
		draftVer, err = qtx.UpdateDraftRuleTree(r.Context(), gen.UpdateDraftRuleTreeParams{
			ID:             draftVer.ID,
			RuleTree:       req.RuleTree,
			ReferencedVars: referencedVars,
		})
		if err != nil {
			api.WriteInternal(w, err)
			return
		}
	}

	if err := tx.Commit(r.Context()); err != nil {
		api.WriteInternal(w, err)
		return
	}

	api.WriteJSON(w, http.StatusOK, versionToResponse(draftVer))
}
