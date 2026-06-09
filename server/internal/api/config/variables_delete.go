package config

import (
	"errors"
	"net/http"

	"github.com/jackc/pgx/v5"

	"github.com/mekari/calculation-engine/server/internal/api"
	"github.com/mekari/calculation-engine/server/internal/db/gen"
)

func (h *VariablesHandler) delete(w http.ResponseWriter, r *http.Request) {
	defID, ok := parseUUIDParam(r, "definitionId")
	if !ok {
		api.WriteNotFound(w, "variable not found")
		return
	}
	varID, ok := parseUUIDParam(r, "varId")
	if !ok {
		api.WriteNotFound(w, "variable not found")
		return
	}

	row, err := h.DB.Q.GetVariableByID(r.Context(), gen.GetVariableByIDParams{ID: varID, DefinitionID: defID})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			api.WriteNotFound(w, "variable not found")
			return
		}
		api.WriteInternal(w, err)
		return
	}

	// Variables are now owned directly by a definition via FK (no join table).
	// Deletion is always permitted — published versions retain the rule tree as JSONB
	// and will fail validation only if the rule is re-edited after the variable is gone.
	affected, err := h.DB.Q.DeleteVariable(r.Context(), gen.DeleteVariableParams{ID: row.ID, DefinitionID: defID})
	if err != nil {
		api.WriteInternal(w, err)
		return
	}
	if affected == 0 {
		api.WriteNotFound(w, "variable not found")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
