package integration

import (
	"encoding/json"
	"errors"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"

	"github.com/mekari/calculation-engine/server/internal/api"
)

// getRuleDetail returns the latest published version's rule tree and variable metadata.
func (h *Handler) getRuleDetail(w http.ResponseWriter, r *http.Request) {
	key := chi.URLParam(r, "key")
	if key == "" {
		api.WriteNotFound(w, "rule not found")
		return
	}

	row, err := h.DB.Q.GetLatestPublishedByKey(r.Context(), key)
	if errors.Is(err, pgx.ErrNoRows) {
		api.WriteNotFound(w, "rule not found")
		return
	}
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	varRows, err := h.DB.Q.ListVariablesByDefinitionWithOptions(r.Context(), row.DefID)
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	fieldsByVarID, err := h.loadRecordFieldsForOptionRows(r, varRows)
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	varDetails := buildVariableDetails(varRows, fieldsByVarID)

	ruleTree := json.RawMessage(row.RuleTree)
	if len(ruleTree) == 0 {
		ruleTree = json.RawMessage("{}")
	}

	api.WriteJSON(w, http.StatusOK, RuleDetailResponse{
		Key:         row.Key,
		Name:        row.Name,
		Description: row.Description,
		CompanyID:   row.CompanyID,
		Version:     row.Version,
		RuleTree:    ruleTree,
		Variables:   varDetails,
	})
}
