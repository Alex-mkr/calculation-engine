package tenancy_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/mekari/calculation-engine/server/internal/tenancy"
)

func TestCompanyIDFrom_RoundTrip(t *testing.T) {
	t.Parallel()
	ctx := tenancy.WithCompanyID(context.Background(), "acme")
	got, err := tenancy.CompanyIDFrom(ctx)
	require.NoError(t, err)
	assert.Equal(t, "acme", got)
}

func TestCompanyIDFrom_Missing(t *testing.T) {
	t.Parallel()
	_, err := tenancy.CompanyIDFrom(context.Background())
	assert.ErrorIs(t, err, tenancy.ErrNoCompanyID)
}

func TestCompanyIDFrom_EmptyStringTreatedAsMissing(t *testing.T) {
	t.Parallel()
	ctx := tenancy.WithCompanyID(context.Background(), "")
	_, err := tenancy.CompanyIDFrom(ctx)
	assert.ErrorIs(t, err, tenancy.ErrNoCompanyID)
}

// TestMiddleware_PathMatrix covers the wire-level contract: every header shape
// that should be accepted or rejected, in one place.
func TestMiddleware_PathMatrix(t *testing.T) {
	t.Parallel()
	cases := []struct {
		name           string
		setHeader      bool
		headerValue    string
		expectStatus   int
		expectCode     string
		expectCompany  string
		expectErrField bool
	}{
		{name: "accepted simple", setHeader: true, headerValue: "acme", expectStatus: http.StatusOK, expectCompany: "acme"},
		{name: "accepted trimmed", setHeader: true, headerValue: "  acme  ", expectStatus: http.StatusOK, expectCompany: "acme"},
		{name: "accepted unicode", setHeader: true, headerValue: "tenant_ÅÄÖ", expectStatus: http.StatusOK, expectCompany: "tenant_ÅÄÖ"},
		{name: "missing header", setHeader: false, expectStatus: http.StatusUnauthorized, expectCode: "UNAUTHENTICATED", expectErrField: true},
		{name: "empty header", setHeader: true, headerValue: "", expectStatus: http.StatusUnauthorized, expectCode: "UNAUTHENTICATED", expectErrField: true},
		{name: "whitespace-only header", setHeader: true, headerValue: "   ", expectStatus: http.StatusUnauthorized, expectCode: "UNAUTHENTICATED", expectErrField: true},
		{name: "too-long header", setHeader: true, headerValue: strings.Repeat("x", tenancy.MaxCompanyIDLength+1), expectStatus: http.StatusUnauthorized, expectCode: "UNAUTHENTICATED", expectErrField: true},
	}

	for _, tc := range cases {
		tc := tc
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()

			var sawCompany string
			h := tenancy.Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				c, err := tenancy.CompanyIDFrom(r.Context())
				require.NoError(t, err)
				sawCompany = c
				w.WriteHeader(http.StatusOK)
			}))

			req := httptest.NewRequest(http.MethodGet, "/x", nil)
			if tc.setHeader {
				req.Header.Set(tenancy.HeaderCompanyID, tc.headerValue)
			}
			rec := httptest.NewRecorder()
			h.ServeHTTP(rec, req)

			assert.Equal(t, tc.expectStatus, rec.Code)
			if tc.expectStatus == http.StatusOK {
				assert.Equal(t, tc.expectCompany, sawCompany)
			} else {
				var env map[string]any
				require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &env))
				inner, ok := env["error"].(map[string]any)
				require.True(t, ok, "missing error envelope")
				assert.Equal(t, tc.expectCode, inner["code"])
				_, hasMsg := inner["message"]
				assert.True(t, hasMsg)
			}
		})
	}
}
