package config

import (
	"encoding/json"
	"errors"
	"net/http"

	"github.com/jackc/pgx/v5"

	"github.com/mekari/calculation-engine/server/internal/api"
	"github.com/mekari/calculation-engine/server/internal/api/eval"
	"github.com/mekari/calculation-engine/server/internal/engine"
)

// previewEvaluateResponse is the response shape for evaluate-preview.
// It mirrors the integration evaluate response but omits ruleVersion (the
// draft has no stable version number the caller needs to pin).
type previewEvaluateResponse struct {
	Value string        `json:"value"`
	Trace *engine.Trace `json:"trace,omitempty"`
}

// evaluatePreview handles POST /v1/definitions/{id}/evaluate-preview.
// It loads the definition's current DRAFT version (not the latest published
// version) and runs the same evaluation pipeline as the integration evaluate
// endpoint. This lets the UI Evaluate tab preview unsaved logic.
//
// 422 NO_DRAFT_VERSION is returned when the definition has no draft.
// All other engine errors (missing variable, division by zero, etc.) are
// returned as 422 with the engine's error code, matching the integration API.
func (h *DefinitionsHandler) evaluatePreview(w http.ResponseWriter, r *http.Request) {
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
		api.WriteError(w, http.StatusUnprocessableEntity, "NO_DRAFT_VERSION",
			"This rule has no draft to preview. Edit the rule logic first.", nil)
		return
	}
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	var req eval.Request
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		api.WriteBadJSON(w, "request body is not valid JSON")
		return
	}

	result, ok := eval.Run(r.Context(), w, h.DB, eval.VersionSource{
		RuleTree:   draft.RuleTree,
		DefID:      def.ID,
		VersionNum: draft.Version,
	}, req)
	if !ok {
		// eval.Run already wrote the error response.
		return
	}

	api.WriteJSON(w, http.StatusOK, &previewEvaluateResponse{
		Value: result.Value.StringFixed(2),
		Trace: result.Trace,
	})
}
