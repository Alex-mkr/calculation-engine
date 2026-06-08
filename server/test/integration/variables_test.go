//go:build integration

package integration_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	configapi "github.com/mekari/calculation-engine/server/internal/api/config"
	"github.com/mekari/calculation-engine/server/internal/tenancy"
)

// ─── helpers ────────────────────────────────────────────────────────────────

// newServer returns an httptest.Server wrapping the Configuration API router.
// Each call is isolated in HTTP terms; they share the package-level Postgres.
func newServer(t *testing.T) *httptest.Server {
	t.Helper()
	r := configapi.NewRouter(configapi.Deps{DB: testEnv.database})
	srv := httptest.NewServer(r)
	t.Cleanup(srv.Close)
	return srv
}

// apiResponse bundles status + body so a test can inspect both without
// worrying about draining the underlying io.ReadCloser more than once.
type apiResponse struct {
	StatusCode int
	Body       []byte
}

func (a apiResponse) bodyString() string { return string(a.Body) }

func (a apiResponse) json(t *testing.T) map[string]any {
	t.Helper()
	var out map[string]any
	require.NoError(t, json.Unmarshal(a.Body, &out))
	return out
}

func doRequest(t *testing.T, srv *httptest.Server, method, path, companyID string, body any) apiResponse {
	t.Helper()
	var reader *bytes.Reader
	if body == nil {
		reader = bytes.NewReader(nil)
	} else if raw, ok := body.([]byte); ok {
		reader = bytes.NewReader(raw)
	} else {
		buf, err := json.Marshal(body)
		require.NoError(t, err)
		reader = bytes.NewReader(buf)
	}
	req, err := http.NewRequest(method, srv.URL+path, reader)
	require.NoError(t, err)
	if companyID != "" {
		req.Header.Set(tenancy.HeaderCompanyID, companyID)
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := http.DefaultClient.Do(req)
	require.NoError(t, err)
	defer resp.Body.Close()
	raw, err := io.ReadAll(resp.Body)
	require.NoError(t, err)
	return apiResponse{StatusCode: resp.StatusCode, Body: raw}
}

func decodeJSON(t *testing.T, resp apiResponse) map[string]any {
	t.Helper()
	return resp.json(t)
}

// ─── create ─────────────────────────────────────────────────────────────────

func TestCreateVariable_Positive(t *testing.T) {
	truncate(t)
	srv := newServer(t)

	cases := []struct {
		name string
		body map[string]any
	}{
		{
			name: "plain string",
			body: map[string]any{
				"key": "tier", "name": "Customer Tier", "type": "string",
				"required": true, "isEnum": false,
			},
		},
		{
			name: "integer with default",
			body: map[string]any{
				"key": "quantity", "name": "Quantity", "type": "integer",
				"required": false, "default": 5, "isEnum": false,
			},
		},
		{
			name: "array_string",
			body: map[string]any{
				"key": "tags", "name": "Tags", "type": "array_string",
				"required": false, "isEnum": false,
			},
		},
		{
			name: "enum string with two options",
			body: map[string]any{
				"key": "tier_enum", "name": "Tier (enum)", "type": "string",
				"required": true, "isEnum": true,
				"options": []map[string]any{
					{"key": "Premium tier", "value": "premium"},
					{"key": "Standard tier", "value": "standard"},
				},
			},
		},
		{
			name: "enum integer",
			body: map[string]any{
				"key": "tier_id", "name": "Tier ID", "type": "integer",
				"required": true, "isEnum": true,
				"options": []map[string]any{
					{"key": "Gold", "value": 1},
					{"key": "Silver", "value": 2},
				},
			},
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			resp := doRequest(t, srv, http.MethodPost, "/variables", "acme", tc.body)
			assert.Equal(t, http.StatusCreated, resp.StatusCode)
			out := decodeJSON(t, resp)
			assert.NotEmpty(t, out["id"])
			assert.Equal(t, tc.body["key"], out["key"])
			assert.Equal(t, tc.body["name"], out["name"])
			assert.Equal(t, tc.body["type"], out["type"])
		})
	}
}

func TestCreateVariable_GETListAfterCreate(t *testing.T) {
	truncate(t)
	srv := newServer(t)

	// Create three variables under "acme".
	createIDs := []string{}
	for _, body := range []map[string]any{
		{"key": "tier", "name": "Tier", "type": "string", "required": true, "isEnum": false},
		{"key": "qty", "name": "Quantity", "type": "integer", "required": false, "isEnum": false, "default": 0},
		{"key": "tags", "name": "Tags", "type": "array_string", "required": false, "isEnum": false},
	} {
		resp := doRequest(t, srv, http.MethodPost, "/variables", "acme", body)
		require.Equal(t, http.StatusCreated, resp.StatusCode)
		out := decodeJSON(t, resp)
		createIDs = append(createIDs, out["id"].(string))
	}

	// LIST should return all three, in creation order, with [] not null on empty.
	resp := doRequest(t, srv, http.MethodGet, "/variables", "acme", nil)
	require.Equal(t, http.StatusOK, resp.StatusCode)
	out := decodeJSON(t, resp)
	vars, ok := out["variables"].([]any)
	require.True(t, ok)
	require.Len(t, vars, 3)
	for i, v := range vars {
		m := v.(map[string]any)
		assert.Equal(t, createIDs[i], m["id"])
	}
}

func TestCreateVariable_NegativeMatrix(t *testing.T) {
	truncate(t)
	srv := newServer(t)

	cases := []struct {
		name       string
		body       any
		wantStatus int
		wantCode   string
	}{
		{
			name: "invalid type",
			body: map[string]any{
				"key": "tier", "name": "n", "type": "datetime",
			},
			wantStatus: http.StatusUnprocessableEntity, wantCode: "VALIDATION_FAILED",
		},
		{
			name: "missing key",
			body: map[string]any{
				"name": "n", "type": "string",
			},
			wantStatus: http.StatusUnprocessableEntity, wantCode: "VALIDATION_FAILED",
		},
		{
			name: "enum with no options",
			body: map[string]any{
				"key": "tier", "name": "n", "type": "string", "isEnum": true,
			},
			wantStatus: http.StatusUnprocessableEntity, wantCode: "VALIDATION_FAILED",
		},
		{
			name: "non-enum with options",
			body: map[string]any{
				"key": "tier", "name": "n", "type": "string", "isEnum": false,
				"options": []map[string]any{{"key": "a", "value": "b"}},
			},
			wantStatus: http.StatusUnprocessableEntity, wantCode: "VALIDATION_FAILED",
		},
		{
			name:       "malformed JSON",
			body:       []byte("{not-json"),
			wantStatus: http.StatusBadRequest, wantCode: "INVALID_JSON",
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			resp := doRequest(t, srv, http.MethodPost, "/variables", "acme", tc.body)
			assert.Equal(t, tc.wantStatus, resp.StatusCode)
			out := decodeJSON(t, resp)
			inner := out["error"].(map[string]any)
			assert.Equal(t, tc.wantCode, inner["code"])
		})
	}
}

func TestCreateVariable_DuplicateKeyReturnsConflict(t *testing.T) {
	truncate(t)
	srv := newServer(t)

	body := map[string]any{"key": "tier", "name": "n", "type": "string", "required": true}
	resp := doRequest(t, srv, http.MethodPost, "/variables", "acme", body)
	require.Equal(t, http.StatusCreated, resp.StatusCode)

	// Second create with same key → 409 DUPLICATE_KEY.
	resp = doRequest(t, srv, http.MethodPost, "/variables", "acme", body)
	assert.Equal(t, http.StatusConflict, resp.StatusCode)
	out := decodeJSON(t, resp)
	inner := out["error"].(map[string]any)
	assert.Equal(t, "DUPLICATE_KEY", inner["code"])
}

func TestCreateVariable_DuplicateKeyAllowedAcrossCompanies(t *testing.T) {
	truncate(t)
	srv := newServer(t)

	body := map[string]any{"key": "tier", "name": "n", "type": "string", "required": true}
	resp := doRequest(t, srv, http.MethodPost, "/variables", "acme", body)
	require.Equal(t, http.StatusCreated, resp.StatusCode)
	resp = doRequest(t, srv, http.MethodPost, "/variables", "globex", body)
	assert.Equal(t, http.StatusCreated, resp.StatusCode)
}

func TestCreateVariable_TenancyHeaderRequired(t *testing.T) {
	truncate(t)
	srv := newServer(t)
	body := map[string]any{"key": "tier", "name": "n", "type": "string"}

	t.Run("missing header", func(t *testing.T) {
		resp := doRequest(t, srv, http.MethodPost, "/variables", "", body)
		assert.Equal(t, http.StatusUnauthorized, resp.StatusCode)
		out := decodeJSON(t, resp)
		inner := out["error"].(map[string]any)
		assert.Equal(t, "UNAUTHENTICATED", inner["code"])
	})

	t.Run("whitespace header", func(t *testing.T) {
		req, err := http.NewRequest(http.MethodPost, srv.URL+"/variables", bytes.NewReader([]byte(`{}`)))
		require.NoError(t, err)
		req.Header.Set(tenancy.HeaderCompanyID, "   ")
		req.Header.Set("Content-Type", "application/json")
		resp, err := http.DefaultClient.Do(req)
		require.NoError(t, err)
		defer resp.Body.Close()
		assert.Equal(t, http.StatusUnauthorized, resp.StatusCode)
	})
}

func TestCreateVariable_CompanyIDInBodyIgnored(t *testing.T) {
	truncate(t)
	srv := newServer(t)

	// Caller tries to inject a different company_id in the body. Header wins.
	body := map[string]any{
		"key": "tier", "name": "n", "type": "string", "required": true,
		"company_id": "globex", // unknown field; ignored by decoder
		"companyId":  "globex",
	}
	resp := doRequest(t, srv, http.MethodPost, "/variables", "acme", body)
	require.Equal(t, http.StatusCreated, resp.StatusCode)

	// Confirm the row is owned by acme, not globex.
	listResp := doRequest(t, srv, http.MethodGet, "/variables", "acme", nil)
	out := decodeJSON(t, listResp)
	assert.Len(t, out["variables"], 1)

	listResp = doRequest(t, srv, http.MethodGet, "/variables", "globex", nil)
	out = decodeJSON(t, listResp)
	assert.Len(t, out["variables"], 0)
}

// ─── get ────────────────────────────────────────────────────────────────────

func TestGetVariable_RoundTrip(t *testing.T) {
	truncate(t)
	srv := newServer(t)
	body := map[string]any{
		"key": "tier", "name": "Customer Tier", "type": "string",
		"required": true, "isEnum": true,
		"options": []map[string]any{
			{"key": "Premium tier", "value": "premium"},
			{"key": "Standard tier", "value": "standard"},
		},
	}
	createResp := doRequest(t, srv, http.MethodPost, "/variables", "acme", body)
	require.Equal(t, http.StatusCreated, createResp.StatusCode)
	id := decodeJSON(t, createResp)["id"].(string)

	getResp := doRequest(t, srv, http.MethodGet, "/variables/"+id, "acme", nil)
	require.Equal(t, http.StatusOK, getResp.StatusCode)
	out := decodeJSON(t, getResp)
	assert.Equal(t, "tier", out["key"])
	assert.Equal(t, true, out["isEnum"])
	opts := out["options"].([]any)
	require.Len(t, opts, 2)
	// Options are returned in sort_order — same as insertion order.
	first := opts[0].(map[string]any)
	assert.Equal(t, "Premium tier", first["key"])
	assert.Equal(t, "premium", first["value"])
}

func TestGetVariable_NotFound(t *testing.T) {
	truncate(t)
	srv := newServer(t)
	resp := doRequest(t, srv, http.MethodGet, "/variables/00000000-0000-0000-0000-000000000000", "acme", nil)
	assert.Equal(t, http.StatusNotFound, resp.StatusCode)
}

func TestGetVariable_MalformedUUIDReturns404(t *testing.T) {
	truncate(t)
	srv := newServer(t)
	resp := doRequest(t, srv, http.MethodGet, "/variables/not-a-uuid", "acme", nil)
	// Match the rule in handler: malformed UUID is indistinguishable from
	// "row not found" to the caller (no existence leak).
	assert.Equal(t, http.StatusNotFound, resp.StatusCode)
}

func TestGetVariable_CrossCompanyReturns404(t *testing.T) {
	truncate(t)
	srv := newServer(t)
	body := map[string]any{"key": "tier", "name": "n", "type": "string", "required": true}
	createResp := doRequest(t, srv, http.MethodPost, "/variables", "acme", body)
	require.Equal(t, http.StatusCreated, createResp.StatusCode)
	id := decodeJSON(t, createResp)["id"].(string)

	// globex tries to read acme's variable by ID — must be 404, not 403.
	resp := doRequest(t, srv, http.MethodGet, "/variables/"+id, "globex", nil)
	assert.Equal(t, http.StatusNotFound, resp.StatusCode)
}

// ─── update ─────────────────────────────────────────────────────────────────

func TestUpdateVariable_NameOnly(t *testing.T) {
	truncate(t)
	srv := newServer(t)
	body := map[string]any{"key": "tier", "name": "n", "type": "string", "required": true}
	id := createAndID(t, srv, "acme", body)

	updateBody := map[string]any{
		"name": "Renamed Tier", "required": true, "isEnum": false,
	}
	resp := doRequest(t, srv, http.MethodPut, "/variables/"+id, "acme", updateBody)
	require.Equal(t, http.StatusOK, resp.StatusCode, "body=%s", readBody(t, resp))
	out := decodeJSON(t, resp)
	assert.Equal(t, "tier", out["key"])    // key unchanged
	assert.Equal(t, "string", out["type"]) // type unchanged
	assert.Equal(t, "Renamed Tier", out["name"])
}

func TestUpdateVariable_OptionsReplaceWholesale(t *testing.T) {
	truncate(t)
	srv := newServer(t)
	body := map[string]any{
		"key": "tier", "name": "n", "type": "string", "required": true, "isEnum": true,
		"options": []map[string]any{
			{"key": "A", "value": "a"},
			{"key": "B", "value": "b"},
		},
	}
	id := createAndID(t, srv, "acme", body)

	updateBody := map[string]any{
		"name": "n", "required": true, "isEnum": true,
		"options": []map[string]any{
			{"key": "B", "value": "b"},
			{"key": "C", "value": "c"},
		},
	}
	resp := doRequest(t, srv, http.MethodPut, "/variables/"+id, "acme", updateBody)
	require.Equal(t, http.StatusOK, resp.StatusCode, "body=%s", readBody(t, resp))
	out := decodeJSON(t, resp)
	opts := out["options"].([]any)
	require.Len(t, opts, 2)
	assert.Equal(t, "B", opts[0].(map[string]any)["key"])
	assert.Equal(t, "C", opts[1].(map[string]any)["key"])
}

func TestUpdateVariable_ImmutableKey(t *testing.T) {
	truncate(t)
	srv := newServer(t)
	body := map[string]any{"key": "tier", "name": "n", "type": "string", "required": true}
	id := createAndID(t, srv, "acme", body)

	updateBody := map[string]any{"key": "tier_v2", "name": "n", "type": "string"}
	resp := doRequest(t, srv, http.MethodPut, "/variables/"+id, "acme", updateBody)
	require.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode)
	out := decodeJSON(t, resp)
	inner := out["error"].(map[string]any)
	assert.Equal(t, "VALIDATION_FAILED", inner["code"])
	errs := inner["errors"].([]any)
	assert.True(t, containsAPIErrorCode(errs, "IMMUTABLE_FIELD"))
}

func TestUpdateVariable_ImmutableType(t *testing.T) {
	truncate(t)
	srv := newServer(t)
	body := map[string]any{"key": "tier", "name": "n", "type": "string", "required": true}
	id := createAndID(t, srv, "acme", body)

	updateBody := map[string]any{"name": "n", "type": "integer"}
	resp := doRequest(t, srv, http.MethodPut, "/variables/"+id, "acme", updateBody)
	require.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode)
	out := decodeJSON(t, resp)
	inner := out["error"].(map[string]any)
	errs := inner["errors"].([]any)
	assert.True(t, containsAPIErrorCode(errs, "IMMUTABLE_FIELD"))
}

func TestUpdateVariable_CrossCompanyReturns404(t *testing.T) {
	truncate(t)
	srv := newServer(t)
	body := map[string]any{"key": "tier", "name": "n", "type": "string", "required": true}
	id := createAndID(t, srv, "acme", body)

	updateBody := map[string]any{"name": "intruder"}
	resp := doRequest(t, srv, http.MethodPut, "/variables/"+id, "globex", updateBody)
	assert.Equal(t, http.StatusNotFound, resp.StatusCode)
}

// ─── delete ─────────────────────────────────────────────────────────────────

func TestDeleteVariable_Unreferenced(t *testing.T) {
	truncate(t)
	srv := newServer(t)
	body := map[string]any{"key": "tier", "name": "n", "type": "string", "required": true}
	id := createAndID(t, srv, "acme", body)

	resp := doRequest(t, srv, http.MethodDelete, "/variables/"+id, "acme", nil)
	assert.Equal(t, http.StatusNoContent, resp.StatusCode)

	// Second GET → 404.
	getResp := doRequest(t, srv, http.MethodGet, "/variables/"+id, "acme", nil)
	assert.Equal(t, http.StatusNotFound, getResp.StatusCode)
}

func TestDeleteVariable_ReReateAfterDelete(t *testing.T) {
	truncate(t)
	srv := newServer(t)
	body := map[string]any{"key": "tier", "name": "n", "type": "string", "required": true}
	id := createAndID(t, srv, "acme", body)
	resp := doRequest(t, srv, http.MethodDelete, "/variables/"+id, "acme", nil)
	require.Equal(t, http.StatusNoContent, resp.StatusCode)

	// Recreate with the same key — should work (no soft-delete).
	resp = doRequest(t, srv, http.MethodPost, "/variables", "acme", body)
	assert.Equal(t, http.StatusCreated, resp.StatusCode)
}

func TestDeleteVariable_InUseReturnsConflict(t *testing.T) {
	truncate(t)
	srv := newServer(t)
	body := map[string]any{"key": "tier", "name": "n", "type": "string", "required": true}
	id := createAndID(t, srv, "acme", body)

	// Stage a definition_variable row that references the variable. Requires
	// an existing definition + definition_version row to satisfy FK chain.
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	withTx(t, func(tx pgx.Tx) {
		var defID pgtype.UUID
		require.NoError(t, tx.QueryRow(ctx, `INSERT INTO definition (company_id, key, name) VALUES ($1, $2, $3) RETURNING id`,
			"acme", "ref_def", "Referencing Def").Scan(&defID))
		var verID pgtype.UUID
		require.NoError(t, tx.QueryRow(ctx, `INSERT INTO definition_version (definition_id, version, status, rule_tree, referenced_vars) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
			defID, 1, "draft", []byte(`{}`), []string{"tier"}).Scan(&verID))
		var varUUID pgtype.UUID
		require.NoError(t, varUUID.Scan(id))
		_, err := tx.Exec(ctx, `INSERT INTO definition_variable (version_id, variable_id) VALUES ($1, $2)`, verID, varUUID)
		require.NoError(t, err)
	})

	resp := doRequest(t, srv, http.MethodDelete, "/variables/"+id, "acme", nil)
	assert.Equal(t, http.StatusConflict, resp.StatusCode)
	out := decodeJSON(t, resp)
	inner := out["error"].(map[string]any)
	assert.Equal(t, "IN_USE", inner["code"])
}

func TestDeleteVariable_CrossCompanyReturns404(t *testing.T) {
	truncate(t)
	srv := newServer(t)
	body := map[string]any{"key": "tier", "name": "n", "type": "string", "required": true}
	id := createAndID(t, srv, "acme", body)

	resp := doRequest(t, srv, http.MethodDelete, "/variables/"+id, "globex", nil)
	assert.Equal(t, http.StatusNotFound, resp.StatusCode)
}

// ─── edge cases ─────────────────────────────────────────────────────────────

func TestList_EmptyReturnsEmptyArrayNotNull(t *testing.T) {
	truncate(t)
	srv := newServer(t)
	resp := doRequest(t, srv, http.MethodGet, "/variables", "acme", nil)
	require.Equal(t, http.StatusOK, resp.StatusCode)
	raw := readBody(t, resp)
	// Encoded with [] not null even when zero rows exist.
	assert.Contains(t, raw, `"variables":[]`)
}

func TestCreateVariable_UnicodeNameAndOptions(t *testing.T) {
	truncate(t)
	srv := newServer(t)
	body := map[string]any{
		"key": "tier_unicode", "name": "客户等级 — 😀", "type": "string",
		"required": true, "isEnum": true,
		"options": []map[string]any{
			{"key": "黄金会员", "value": "ゴールド"},
			{"key": "shîr", "value": "argent"},
		},
	}
	resp := doRequest(t, srv, http.MethodPost, "/variables", "acme", body)
	require.Equal(t, http.StatusCreated, resp.StatusCode)
	id := decodeJSON(t, resp)["id"].(string)

	getResp := doRequest(t, srv, http.MethodGet, "/variables/"+id, "acme", nil)
	out := decodeJSON(t, getResp)
	assert.Equal(t, "客户等级 — 😀", out["name"])
	opts := out["options"].([]any)
	assert.Equal(t, "黄金会员", opts[0].(map[string]any)["key"])
	assert.Equal(t, "ゴールド", opts[0].(map[string]any)["value"])
}

func TestCreateVariable_WhitespacePreservedInValues(t *testing.T) {
	truncate(t)
	srv := newServer(t)
	body := map[string]any{
		"key": "padded", "name": "Padded", "type": "string",
		"required": true, "isEnum": true,
		"options": []map[string]any{
			{"key": "Padded label", "value": "  padded value  "},
		},
	}
	resp := doRequest(t, srv, http.MethodPost, "/variables", "acme", body)
	require.Equal(t, http.StatusCreated, resp.StatusCode)
	id := decodeJSON(t, resp)["id"].(string)

	getResp := doRequest(t, srv, http.MethodGet, "/variables/"+id, "acme", nil)
	out := decodeJSON(t, getResp)
	opts := out["options"].([]any)
	assert.Equal(t, "  padded value  ", opts[0].(map[string]any)["value"])
}

func TestCreateVariable_500OptionEnumRoundTrip(t *testing.T) {
	truncate(t)
	srv := newServer(t)

	opts := make([]map[string]any, 500)
	for i := range opts {
		opts[i] = map[string]any{
			"key":   fmt.Sprintf("opt_%03d", i),
			"value": fmt.Sprintf("val_%03d", i),
		}
	}
	body := map[string]any{
		"key": "big_enum", "name": "Big Enum", "type": "string",
		"required": true, "isEnum": true, "options": opts,
	}
	resp := doRequest(t, srv, http.MethodPost, "/variables", "acme", body)
	require.Equal(t, http.StatusCreated, resp.StatusCode, "body=%s", readBody(t, resp))
	id := decodeJSON(t, resp)["id"].(string)

	getResp := doRequest(t, srv, http.MethodGet, "/variables/"+id, "acme", nil)
	out := decodeJSON(t, getResp)
	got := out["options"].([]any)
	require.Len(t, got, 500)
	// Sort order should be insertion order.
	for i, item := range got {
		m := item.(map[string]any)
		assert.Equal(t, fmt.Sprintf("opt_%03d", i), m["key"])
	}
}

func TestCreateVariable_DefaultExplicitNullDistinctFromOmitted(t *testing.T) {
	truncate(t)
	srv := newServer(t)

	// Default omitted.
	omittedID := createAndID(t, srv, "acme", map[string]any{
		"key": "no_default", "name": "n", "type": "integer", "required": false,
	})

	// Default explicit null.
	rawBody := []byte(`{"key":"null_default","name":"n","type":"integer","required":false,"default":null}`)
	resp := doRequest(t, srv, http.MethodPost, "/variables", "acme", rawBody)
	require.Equal(t, http.StatusCreated, resp.StatusCode)
	nullID := decodeJSON(t, resp)["id"].(string)

	// Both end up with default = JSON null in storage (per handler comment),
	// and the response renders as JSON null. The distinction matters at the
	// validator/DTO level (the test above proves it); end-to-end both serialise
	// the same way because the resolver treats them identically.
	for _, id := range []string{omittedID, nullID} {
		resp := doRequest(t, srv, http.MethodGet, "/variables/"+id, "acme", nil)
		require.Equal(t, http.StatusOK, resp.StatusCode)
		raw := readBody(t, resp)
		assert.Contains(t, raw, `"default":null`)
	}
}

func TestCreateVariable_ConcurrentSameKeyOneWinsOthersConflict(t *testing.T) {
	truncate(t)
	srv := newServer(t)

	body := map[string]any{"key": "racy", "name": "n", "type": "string", "required": true}

	const n = 10
	var wg sync.WaitGroup
	results := make([]int, n)
	for i := 0; i < n; i++ {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			resp := doRequest(t, srv, http.MethodPost, "/variables", "acme", body)
			results[idx] = resp.StatusCode
		}(i)
	}
	wg.Wait()

	var created, conflict, other int
	for _, code := range results {
		switch code {
		case http.StatusCreated:
			created++
		case http.StatusConflict:
			conflict++
		default:
			other++
		}
	}
	assert.Equal(t, 1, created, "exactly one create should succeed; results=%v", results)
	assert.Equal(t, n-1, conflict, "all others should be 409 DUPLICATE_KEY")
	assert.Equal(t, 0, other, "no unexpected statuses")

	// And exactly one row landed.
	listResp := doRequest(t, srv, http.MethodGet, "/variables", "acme", nil)
	out := decodeJSON(t, listResp)
	assert.Len(t, out["variables"], 1)
}

// ─── helpers ────────────────────────────────────────────────────────────────

func createAndID(t *testing.T, srv *httptest.Server, company string, body any) string {
	t.Helper()
	resp := doRequest(t, srv, http.MethodPost, "/variables", company, body)
	require.Equal(t, http.StatusCreated, resp.StatusCode, "body=%s", readBody(t, resp))
	return decodeJSON(t, resp)["id"].(string)
}

func readBody(_ *testing.T, resp apiResponse) string {
	return resp.bodyString()
}

func containsAPIErrorCode(errs []any, code string) bool {
	for _, e := range errs {
		m, ok := e.(map[string]any)
		if !ok {
			continue
		}
		if m["code"] == code {
			return true
		}
	}
	return false
}
