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

// publish handles POST /definitions/{id}/publish.
// Validates the current draft, then atomically marks it published.
func (h *DefinitionsHandler) publish(w http.ResponseWriter, r *http.Request) {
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

	draft, err := h.DB.Q.GetDraftVersion(r.Context(), def.ID)
	if errors.Is(err, pgx.ErrNoRows) {
		api.WriteError(w, http.StatusConflict, "NO_DRAFT", "no draft version exists to publish", nil)
		return
	}
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	// Load variable registry from the definition's own variables.
	varDefs, err := h.loadDefinitionVariables(r, def.ID)
	if err != nil {
		api.WriteInternal(w, err)
		return
	}
	registry := validator.BuildRegistry(varDefs)

	var rootNode domain.RuleNode
	if err := json.Unmarshal(draft.RuleTree, &rootNode); err != nil {
		api.WriteValidationFailed(w, []api.FieldError{{Path: "ruleTree", Code: "INVALID_JSON", Message: "draft rule tree is not valid JSON"}})
		return
	}

	treeErrs := validator.ValidateRuleTree(&rootNode, registry)
	if len(treeErrs) > 0 {
		api.WriteValidationFailed(w, defValidatorToAPIErrors(treeErrs))
		return
	}

	// Atomically publish. Returns ErrNoRows if someone else already published.
	published, err := h.DB.Q.PublishDraftVersion(r.Context(), draft.ID)
	if errors.Is(err, pgx.ErrNoRows) {
		api.WriteError(w, http.StatusConflict, "NO_DRAFT", "draft no longer available; publish may have raced", nil)
		return
	}
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	api.WriteJSON(w, http.StatusOK, versionToResponse(published))
}
