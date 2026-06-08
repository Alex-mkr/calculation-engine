// Package tenancy centralizes the company_id boundary for the configuration API.
//
// Backend-engineer agent rule #1: "Tenancy default-deny." Every handler that
// touches tenant data must read company_id from this package — never from a
// request body, never from a query parameter, never from a derived header
// computed by the caller. For the beta we trust the X-Company-Id request
// header; when real auth lands, swap the middleware to extract company_id
// from the auth principal and nothing downstream changes.
package tenancy

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
)

// HeaderCompanyID is the wire-level header name carrying the caller's tenant.
const HeaderCompanyID = "X-Company-Id"

// MaxCompanyIDLength caps the header value at a sane bound so a 64KB header
// can't fan out into a 64KB database WHERE clause. Real company IDs are short.
const MaxCompanyIDLength = 256

// ErrNoCompanyID is returned by CompanyIDFrom when no tenant is attached to
// the context. Handlers that reach this state are programming errors — the
// middleware should have rejected the request earlier.
var ErrNoCompanyID = errors.New("tenancy: no company_id on context")

type ctxKey struct{}

// WithCompanyID returns ctx augmented with the given tenant. Exported for tests
// that bypass HTTP and exercise handlers directly.
func WithCompanyID(ctx context.Context, companyID string) context.Context {
	return context.WithValue(ctx, ctxKey{}, companyID)
}

// CompanyIDFrom returns the tenant attached by Middleware, or ErrNoCompanyID
// if absent. Handlers should treat the error as a 500 — the middleware should
// have rejected unauthenticated requests already.
func CompanyIDFrom(ctx context.Context) (string, error) {
	v, ok := ctx.Value(ctxKey{}).(string)
	if !ok || v == "" {
		return "", ErrNoCompanyID
	}
	return v, nil
}

// Middleware extracts company_id from the X-Company-Id request header, validates
// it, and attaches it to the request context. Missing or empty header → 401.
//
// We return 401 (not 403) for missing tenant because in the production model
// the header will be derived from the auth principal — no header means "not
// authenticated". Cross-tenant access (a valid caller asking for someone
// else's row) is enforced at the DAL layer and surfaces as 404 to avoid an
// existence leak per README §17.
func Middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		raw := r.Header.Get(HeaderCompanyID)
		// Treat whitespace-only as missing — otherwise " " would bind to a
		// "company" no one can possibly own and silently poison every query.
		companyID := strings.TrimSpace(raw)
		if companyID == "" {
			writeUnauthorized(w, "missing or empty "+HeaderCompanyID+" header")
			return
		}
		if len(companyID) > MaxCompanyIDLength {
			writeUnauthorized(w, HeaderCompanyID+" header exceeds maximum length")
			return
		}
		next.ServeHTTP(w, r.WithContext(WithCompanyID(r.Context(), companyID)))
	})
}

// writeUnauthorized emits the standard error envelope without depending on the
// api package (would be a cyclic import). The envelope shape matches
// api/errors.go — keep them in sync.
func writeUnauthorized(w http.ResponseWriter, msg string) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(http.StatusUnauthorized)
	_ = json.NewEncoder(w).Encode(map[string]any{
		"error": map[string]any{
			"code":    "UNAUTHENTICATED",
			"message": msg,
		},
	})
}
