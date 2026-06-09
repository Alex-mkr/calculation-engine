package config

import (
	"net/http"

	"github.com/go-chi/chi/v5"

	"github.com/mekari/calculation-engine/server/internal/db"
)

// Deps bundles the dependencies the Configuration API needs.
type Deps struct {
	DB *db.DB
}

// NewRouter constructs a chi.Router for the Configuration API. The returned
// router is rooted at "/" — the caller mounts it under "/v1" (or wherever).
func NewRouter(deps Deps) http.Handler {
	r := chi.NewRouter()
	NewDefinitionsHandler(deps.DB).Mount(r)
	NewCaseTypesHandler(deps.DB).Mount(r)
	return r
}
