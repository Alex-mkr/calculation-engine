package config

import (
	"errors"
	"net/http"

	"github.com/jackc/pgx/v5"

	"github.com/mekari/calculation-engine/server/internal/api"
)

// deleteDefinition handles DELETE /v1/definitions/{id}.
// Performs a hard delete; the schema's ON DELETE CASCADE removes all child
// rows (definition_version, variable, variable_option, record_field, etc.)
// automatically. Returns 204 on success; 404 when the row does not exist.
func (h *DefinitionsHandler) deleteDefinition(w http.ResponseWriter, r *http.Request) {
	defID, ok := parseUUIDParam(r, "id")
	if !ok {
		api.WriteNotFound(w, "definition not found")
		return
	}

	// Verify the definition exists before attempting the delete so we can
	// return 404 vs. 204 reliably (DeleteDefinition returns rowsAffected which
	// would also work, but checking first produces a cleaner error message).
	if _, err := h.DB.Q.GetDefinitionByID(r.Context(), defID); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			api.WriteNotFound(w, "definition not found")
			return
		}
		api.WriteInternal(w, err)
		return
	}

	rowsAffected, err := h.DB.Q.DeleteDefinition(r.Context(), defID)
	if err != nil {
		api.WriteInternal(w, err)
		return
	}
	if rowsAffected == 0 {
		// Race: another request deleted it between our GET and DELETE.
		api.WriteNotFound(w, "definition not found")
		return
	}

	w.WriteHeader(http.StatusNoContent)
}
