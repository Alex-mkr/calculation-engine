package config

import (
	"net/http"

	"github.com/go-chi/chi/v5"

	"github.com/mekari/calculation-engine/server/internal/db"
	"github.com/mekari/calculation-engine/server/internal/tenancy"
)

// Deps bundles the dependencies the Configuration API needs.
type Deps struct {
	DB *db.DB
}

// NewRouter constructs a chi.Router for the Configuration API. The returned
// router is rooted at "/" — the caller mounts it under "/v1" (or wherever).
//
// Every route is wrapped in tenancy.Middleware so company_id is always present
// in the request context by the time a handler runs. Routes that bypass
// tenancy (none today) would be registered before this middleware.
func NewRouter(deps Deps) http.Handler {
	r := chi.NewRouter()
	r.Use(tenancy.Middleware)
	NewVariablesHandler(deps.DB).Mount(r)
	NewDefinitionsHandler(deps.DB).Mount(r)
	NewCaseTypesHandler(deps.DB).Mount(r)
	return r
}
