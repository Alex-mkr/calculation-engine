package integration

import (
	"net/http"

	"github.com/mekari/calculation-engine/server/internal/api"
)

// listRules returns all published rules.
func (h *Handler) listRules(w http.ResponseWriter, r *http.Request) {
	rows, err := h.DB.Q.ListPublishedRules(r.Context())
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	rules := make([]RuleSummary, len(rows))
	for i, row := range rows {
		rules[i] = RuleSummary{
			Key:         row.Key,
			Name:        row.Name,
			Description: row.Description,
			CompanyID:   row.CompanyID,
			Version:     row.Version,
		}
	}
	api.WriteJSON(w, http.StatusOK, RuleListResponse{Rules: rules})
}
