package integration

import (
	"encoding/json"
	"errors"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"

	"github.com/mekari/calculation-engine/server/internal/api"
	"github.com/mekari/calculation-engine/server/internal/api/eval"
	"github.com/mekari/calculation-engine/server/internal/engine"
)

// evaluate runs the latest published version against the payload.
// The actual pipeline (load variables, coerce, evaluate) is shared with the
// config evaluate-preview endpoint via eval.Run. The integration response
// adds ruleVersion, which is surface-specific.
func (h *Handler) evaluate(w http.ResponseWriter, r *http.Request) {
	key := chi.URLParam(r, "key")
	if key == "" {
		api.WriteNotFound(w, "rule not found")
		return
	}

	var req eval.Request
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		api.WriteBadJSON(w, "request body is not valid JSON")
		return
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

	result, ok := eval.Run(r.Context(), w, h.DB, eval.VersionSource{
		RuleTree:   row.RuleTree,
		DefID:      row.DefID,
		VersionNum: row.Version,
	}, req)
	if !ok {
		// eval.Run already wrote the error response.
		return
	}

	api.WriteJSON(w, http.StatusOK, &integrationEvaluateResponse{
		Value:       result.Value.StringFixed(2),
		RuleVersion: row.Version,
		Trace:       result.Trace,
	})
}

// integrationEvaluateResponse is the response shape for the integration
// evaluate endpoint. It extends the shared eval.Result with ruleVersion.
type integrationEvaluateResponse struct {
	Value       string        `json:"value"`
	RuleVersion int32         `json:"ruleVersion"`
	Trace       *engine.Trace `json:"trace,omitempty"`
}
