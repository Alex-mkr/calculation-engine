//go:build integration

package integration_test

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"

	"github.com/go-chi/chi/v5"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/mekari/calculation-engine/server/internal/api"
	configapi "github.com/mekari/calculation-engine/server/internal/api/config"
)

// ─── helpers ────────────────────────────────────────────────────────────────

// newServer returns an httptest.Server wrapping the Configuration API router.
// The body-size middleware (api.MaxBytesMiddleware) is applied here so
// integration tests exercise the same caps as production.
func newServer(t *testing.T) *httptest.Server {
	t.Helper()
	r := chi.NewRouter()
	r.Use(api.MaxBytesMiddleware(api.DefaultMaxBodyBytes))
	r.Mount("/", configapi.NewRouter(configapi.Deps{DB: testEnv.database}))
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

// doRequest performs an HTTP request against srv. The companyID arg is kept
// for call-site readability but is not sent as a header — tenancy has been
// removed. Pass "" if no company context is needed.
func doRequest(t *testing.T, srv *httptest.Server, method, path, _ string, body any) apiResponse {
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

// readBody returns the response body as a string.
func readBody(_ *testing.T, resp apiResponse) string {
	return resp.bodyString()
}

// containsAPIErrorCode reports whether any element in the error-detail slice
// has the given code string.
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

// createAndID posts to the nested variable route under defID and returns the new variable's ID.
func createAndID(t *testing.T, srv *httptest.Server, defID string, body any) string {
	t.Helper()
	resp := doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/variables", "", body)
	require.Equal(t, http.StatusCreated, resp.StatusCode, "body=%s", readBody(t, resp))
	return decodeJSON(t, resp)["id"].(string)
}

// newVarsDefinition creates a fresh definition and returns its ID.
// Used by variable tests that need an owning definition before creating variables.
func newVarsDefinition(t *testing.T, srv *httptest.Server, keyPrefix string) string {
	t.Helper()
	resp := doRequest(t, srv, http.MethodPost, "/definitions", "", map[string]any{
		"key":  keyPrefix,
		"name": keyPrefix + " definition",
	})
	require.Equal(t, http.StatusCreated, resp.StatusCode, "create definition: %s", resp.bodyString())
	id, _ := decodeJSON(t, resp)["id"].(string)
	require.NotEmpty(t, id)
	return id
}

// ─── create ─────────────────────────────────────────────────────────────────

func TestCreateVariable_Positive(t *testing.T) {
	truncate(t)
	srv := newServer(t)
	defID := newVarsDefinition(t, srv, "vars_positive")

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
			name: "float with default",
			body: map[string]any{
				"key": "quantity", "name": "Quantity", "type": "float",
				"required": false, "default": 5, "isEnum": false,
			},
		},
		{
			name: "array_string with elements",
			body: map[string]any{
				"key": "tags", "name": "Tags", "type": "array_string",
				"required": false, "isEnum": false,
				"elements": []string{"flood", "fire", "wind"},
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
			name: "enum float",
			body: map[string]any{
				"key": "tier_id", "name": "Tier ID", "type": "float",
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
			resp := doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/variables", "", tc.body)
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
	defID := newVarsDefinition(t, srv, "vars_list_def")

	createIDs := []string{}
	for _, body := range []map[string]any{
		{"key": "tier", "name": "Tier", "type": "string", "required": true, "isEnum": false},
		{"key": "qty", "name": "Quantity", "type": "float", "required": false, "isEnum": false, "default": 0},
		{"key": "tags", "name": "Tags", "type": "array_string", "required": false, "isEnum": false, "elements": []string{"a", "b"}},
	} {
		resp := doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/variables", "", body)
		require.Equal(t, http.StatusCreated, resp.StatusCode)
		out := decodeJSON(t, resp)
		createIDs = append(createIDs, out["id"].(string))
	}

	// LIST should return all three, in creation order, with [] not null on empty.
	resp := doRequest(t, srv, http.MethodGet, "/definitions/"+defID+"/variables", "", nil)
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
	defID := newVarsDefinition(t, srv, "vars_neg_def")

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
			resp := doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/variables", "", tc.body)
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
	defID := newVarsDefinition(t, srv, "vars_dup_def")

	body := map[string]any{"key": "tier", "name": "n", "type": "string", "required": true}
	resp := doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/variables", "", body)
	require.Equal(t, http.StatusCreated, resp.StatusCode)

	// Second create with same key within same definition → 409 DUPLICATE_KEY.
	resp = doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/variables", "", body)
	assert.Equal(t, http.StatusConflict, resp.StatusCode)
	out := decodeJSON(t, resp)
	inner := out["error"].(map[string]any)
	assert.Equal(t, "DUPLICATE_KEY", inner["code"])
}

func TestCreateVariable_SameKeyAllowedInDifferentDefinitions(t *testing.T) {
	truncate(t)
	srv := newServer(t)

	// Two different definitions can have a variable with the same key.
	defID1 := newVarsDefinition(t, srv, "vars_same_key_def1")
	defID2 := newVarsDefinition(t, srv, "vars_same_key_def2")

	body := map[string]any{"key": "tier", "name": "n", "type": "string", "required": true}

	resp := doRequest(t, srv, http.MethodPost, "/definitions/"+defID1+"/variables", "", body)
	require.Equal(t, http.StatusCreated, resp.StatusCode)

	resp = doRequest(t, srv, http.MethodPost, "/definitions/"+defID2+"/variables", "", body)
	assert.Equal(t, http.StatusCreated, resp.StatusCode)
}

// ─── get ────────────────────────────────────────────────────────────────────

func TestGetVariable_RoundTrip(t *testing.T) {
	truncate(t)
	srv := newServer(t)
	defID := newVarsDefinition(t, srv, "vars_get_def")

	body := map[string]any{
		"key": "tier", "name": "Customer Tier", "type": "string",
		"required": true, "isEnum": true,
		"options": []map[string]any{
			{"key": "Premium tier", "value": "premium"},
			{"key": "Standard tier", "value": "standard"},
		},
	}
	createResp := doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/variables", "", body)
	require.Equal(t, http.StatusCreated, createResp.StatusCode)
	id := decodeJSON(t, createResp)["id"].(string)

	getResp := doRequest(t, srv, http.MethodGet, "/definitions/"+defID+"/variables/"+id, "", nil)
	require.Equal(t, http.StatusOK, getResp.StatusCode)
	out := decodeJSON(t, getResp)
	assert.Equal(t, "tier", out["key"])
	assert.Equal(t, true, out["isEnum"])
	opts := out["options"].([]any)
	require.Len(t, opts, 2)
	first := opts[0].(map[string]any)
	assert.Equal(t, "Premium tier", first["key"])
	assert.Equal(t, "premium", first["value"])
}

func TestGetVariable_NotFound(t *testing.T) {
	truncate(t)
	srv := newServer(t)
	defID := newVarsDefinition(t, srv, "vars_notfound_def")
	resp := doRequest(t, srv, http.MethodGet, "/definitions/"+defID+"/variables/00000000-0000-0000-0000-000000000000", "", nil)
	assert.Equal(t, http.StatusNotFound, resp.StatusCode)
}

func TestGetVariable_MalformedUUIDReturns404(t *testing.T) {
	truncate(t)
	srv := newServer(t)
	defID := newVarsDefinition(t, srv, "vars_malformed_def")
	resp := doRequest(t, srv, http.MethodGet, "/definitions/"+defID+"/variables/not-a-uuid", "", nil)
	assert.Equal(t, http.StatusNotFound, resp.StatusCode)
}

func TestGetVariable_WrongDefinitionReturns404(t *testing.T) {
	truncate(t)
	srv := newServer(t)

	defID1 := newVarsDefinition(t, srv, "vars_cross_def1")
	defID2 := newVarsDefinition(t, srv, "vars_cross_def2")

	body := map[string]any{"key": "tier", "name": "n", "type": "string", "required": true}
	createResp := doRequest(t, srv, http.MethodPost, "/definitions/"+defID1+"/variables", "", body)
	require.Equal(t, http.StatusCreated, createResp.StatusCode)
	id := decodeJSON(t, createResp)["id"].(string)

	// Try to read defID1's variable through defID2's namespace — must be 404.
	resp := doRequest(t, srv, http.MethodGet, "/definitions/"+defID2+"/variables/"+id, "", nil)
	assert.Equal(t, http.StatusNotFound, resp.StatusCode)
}

// ─── update ─────────────────────────────────────────────────────────────────

func TestUpdateVariable_NameOnly(t *testing.T) {
	truncate(t)
	srv := newServer(t)
	defID := newVarsDefinition(t, srv, "vars_upd_name_def")

	body := map[string]any{"key": "tier", "name": "n", "type": "string", "required": true}
	id := createAndID(t, srv, defID, body)

	updateBody := map[string]any{
		"name": "Renamed Tier", "required": true, "isEnum": false,
	}
	resp := doRequest(t, srv, http.MethodPut, "/definitions/"+defID+"/variables/"+id, "", updateBody)
	require.Equal(t, http.StatusOK, resp.StatusCode, "body=%s", readBody(t, resp))
	out := decodeJSON(t, resp)
	assert.Equal(t, "tier", out["key"])    // key unchanged
	assert.Equal(t, "string", out["type"]) // type unchanged
	assert.Equal(t, "Renamed Tier", out["name"])
}

func TestUpdateVariable_OptionsReplaceWholesale(t *testing.T) {
	truncate(t)
	srv := newServer(t)
	defID := newVarsDefinition(t, srv, "vars_upd_opts_def")

	body := map[string]any{
		"key": "tier", "name": "n", "type": "string", "required": true, "isEnum": true,
		"options": []map[string]any{
			{"key": "A", "value": "a"},
			{"key": "B", "value": "b"},
		},
	}
	id := createAndID(t, srv, defID, body)

	updateBody := map[string]any{
		"name": "n", "required": true, "isEnum": true,
		"options": []map[string]any{
			{"key": "B", "value": "b"},
			{"key": "C", "value": "c"},
		},
	}
	resp := doRequest(t, srv, http.MethodPut, "/definitions/"+defID+"/variables/"+id, "", updateBody)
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
	defID := newVarsDefinition(t, srv, "vars_immkey_def")

	body := map[string]any{"key": "tier", "name": "n", "type": "string", "required": true}
	id := createAndID(t, srv, defID, body)

	updateBody := map[string]any{"key": "tier_v2", "name": "n", "type": "string"}
	resp := doRequest(t, srv, http.MethodPut, "/definitions/"+defID+"/variables/"+id, "", updateBody)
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
	defID := newVarsDefinition(t, srv, "vars_immtype_def")

	body := map[string]any{"key": "tier", "name": "n", "type": "string", "required": true}
	id := createAndID(t, srv, defID, body)

	updateBody := map[string]any{"name": "n", "type": "float"}
	resp := doRequest(t, srv, http.MethodPut, "/definitions/"+defID+"/variables/"+id, "", updateBody)
	require.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode)
	out := decodeJSON(t, resp)
	inner := out["error"].(map[string]any)
	errs := inner["errors"].([]any)
	assert.True(t, containsAPIErrorCode(errs, "IMMUTABLE_FIELD"))
}

func TestUpdateVariable_WrongDefinitionReturns404(t *testing.T) {
	truncate(t)
	srv := newServer(t)

	defID1 := newVarsDefinition(t, srv, "vars_upd_cross_def1")
	defID2 := newVarsDefinition(t, srv, "vars_upd_cross_def2")

	body := map[string]any{"key": "tier", "name": "n", "type": "string", "required": true}
	id := createAndID(t, srv, defID1, body)

	// Try to update defID1's variable through defID2's namespace.
	updateBody := map[string]any{"name": "intruder"}
	resp := doRequest(t, srv, http.MethodPut, "/definitions/"+defID2+"/variables/"+id, "", updateBody)
	assert.Equal(t, http.StatusNotFound, resp.StatusCode)
}

// ─── delete ─────────────────────────────────────────────────────────────────

func TestDeleteVariable_Unreferenced(t *testing.T) {
	truncate(t)
	srv := newServer(t)
	defID := newVarsDefinition(t, srv, "vars_del_def")

	body := map[string]any{"key": "tier", "name": "n", "type": "string", "required": true}
	id := createAndID(t, srv, defID, body)

	resp := doRequest(t, srv, http.MethodDelete, "/definitions/"+defID+"/variables/"+id, "", nil)
	assert.Equal(t, http.StatusNoContent, resp.StatusCode)

	// Second GET → 404.
	getResp := doRequest(t, srv, http.MethodGet, "/definitions/"+defID+"/variables/"+id, "", nil)
	assert.Equal(t, http.StatusNotFound, getResp.StatusCode)
}

func TestDeleteVariable_RecreateAfterDelete(t *testing.T) {
	truncate(t)
	srv := newServer(t)
	defID := newVarsDefinition(t, srv, "vars_recreate_def")

	body := map[string]any{"key": "tier", "name": "n", "type": "string", "required": true}
	id := createAndID(t, srv, defID, body)

	resp := doRequest(t, srv, http.MethodDelete, "/definitions/"+defID+"/variables/"+id, "", nil)
	require.Equal(t, http.StatusNoContent, resp.StatusCode)

	// Recreate with same key — should work (no soft-delete).
	resp = doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/variables", "", body)
	assert.Equal(t, http.StatusCreated, resp.StatusCode)
}

func TestDeleteVariable_WrongDefinitionReturns404(t *testing.T) {
	truncate(t)
	srv := newServer(t)

	defID1 := newVarsDefinition(t, srv, "vars_del_cross_def1")
	defID2 := newVarsDefinition(t, srv, "vars_del_cross_def2")

	body := map[string]any{"key": "tier", "name": "n", "type": "string", "required": true}
	id := createAndID(t, srv, defID1, body)

	resp := doRequest(t, srv, http.MethodDelete, "/definitions/"+defID2+"/variables/"+id, "", nil)
	assert.Equal(t, http.StatusNotFound, resp.StatusCode)
}

// ─── edge cases ─────────────────────────────────────────────────────────────

func TestList_EmptyReturnsEmptyArrayNotNull(t *testing.T) {
	truncate(t)
	srv := newServer(t)
	defID := newVarsDefinition(t, srv, "vars_empty_def")

	resp := doRequest(t, srv, http.MethodGet, "/definitions/"+defID+"/variables", "", nil)
	require.Equal(t, http.StatusOK, resp.StatusCode)
	raw := readBody(t, resp)
	// Encoded with [] not null even when zero rows exist.
	assert.Contains(t, raw, `"variables":[]`)
}

func TestCreateVariable_UnicodeNameAndOptions(t *testing.T) {
	truncate(t)
	srv := newServer(t)
	defID := newVarsDefinition(t, srv, "vars_unicode_def")

	body := map[string]any{
		"key": "tier_unicode", "name": "客户等级 — 😀", "type": "string",
		"required": true, "isEnum": true,
		"options": []map[string]any{
			{"key": "黄金会员", "value": "ゴールド"},
			{"key": "shîr", "value": "argent"},
		},
	}
	resp := doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/variables", "", body)
	require.Equal(t, http.StatusCreated, resp.StatusCode)
	id := decodeJSON(t, resp)["id"].(string)

	getResp := doRequest(t, srv, http.MethodGet, "/definitions/"+defID+"/variables/"+id, "", nil)
	out := decodeJSON(t, getResp)
	assert.Equal(t, "客户等级 — 😀", out["name"])
	opts := out["options"].([]any)
	assert.Equal(t, "黄金会员", opts[0].(map[string]any)["key"])
	assert.Equal(t, "ゴールド", opts[0].(map[string]any)["value"])
}

func TestCreateVariable_WhitespacePreservedInValues(t *testing.T) {
	truncate(t)
	srv := newServer(t)
	defID := newVarsDefinition(t, srv, "vars_ws_def")

	body := map[string]any{
		"key": "padded", "name": "Padded", "type": "string",
		"required": true, "isEnum": true,
		"options": []map[string]any{
			{"key": "Padded label", "value": "  padded value  "},
		},
	}
	resp := doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/variables", "", body)
	require.Equal(t, http.StatusCreated, resp.StatusCode)
	id := decodeJSON(t, resp)["id"].(string)

	getResp := doRequest(t, srv, http.MethodGet, "/definitions/"+defID+"/variables/"+id, "", nil)
	out := decodeJSON(t, getResp)
	opts := out["options"].([]any)
	assert.Equal(t, "  padded value  ", opts[0].(map[string]any)["value"])
}

func TestCreateVariable_500OptionEnumRoundTrip(t *testing.T) {
	truncate(t)
	srv := newServer(t)
	defID := newVarsDefinition(t, srv, "vars_500opt_def")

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
	resp := doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/variables", "", body)
	require.Equal(t, http.StatusCreated, resp.StatusCode, "body=%s", readBody(t, resp))
	id := decodeJSON(t, resp)["id"].(string)

	getResp := doRequest(t, srv, http.MethodGet, "/definitions/"+defID+"/variables/"+id, "", nil)
	out := decodeJSON(t, getResp)
	got := out["options"].([]any)
	require.Len(t, got, 500)
	for i, item := range got {
		m := item.(map[string]any)
		assert.Equal(t, fmt.Sprintf("opt_%03d", i), m["key"])
	}
}

func TestCreateVariable_DefaultExplicitNullDistinctFromOmitted(t *testing.T) {
	truncate(t)
	srv := newServer(t)
	defID := newVarsDefinition(t, srv, "vars_defnull_def")

	// Default omitted.
	omittedID := createAndID(t, srv, defID, map[string]any{
		"key": "no_default", "name": "n", "type": "float", "required": false,
	})

	// Default explicit null.
	rawBody := []byte(`{"key":"null_default","name":"n","type":"float","required":false,"default":null}`)
	resp := doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/variables", "", rawBody)
	require.Equal(t, http.StatusCreated, resp.StatusCode)
	nullID := decodeJSON(t, resp)["id"].(string)

	for _, id := range []string{omittedID, nullID} {
		resp := doRequest(t, srv, http.MethodGet, "/definitions/"+defID+"/variables/"+id, "", nil)
		require.Equal(t, http.StatusOK, resp.StatusCode)
		raw := readBody(t, resp)
		assert.Contains(t, raw, `"default":null`)
	}
}

func TestCreateVariable_ConcurrentSameKeyOneWinsOthersConflict(t *testing.T) {
	truncate(t)
	srv := newServer(t)
	defID := newVarsDefinition(t, srv, "vars_concurrent_def")

	body := map[string]any{"key": "racy", "name": "n", "type": "string", "required": true}

	const n = 10
	var wg sync.WaitGroup
	results := make([]int, n)
	for i := 0; i < n; i++ {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			resp := doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/variables", "", body)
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
	listResp := doRequest(t, srv, http.MethodGet, "/definitions/"+defID+"/variables", "", nil)
	out := decodeJSON(t, listResp)
	assert.Len(t, out["variables"], 1)
}

// ─── R1: description + elements round-trips ────────────────────────────────

func TestVariable_Description_RoundTrip(t *testing.T) {
	truncate(t)
	srv := newServer(t)
	defID := newVarsDefinition(t, srv, "var_desc_rt_def")

	t.Run("create with description, then get returns it", func(t *testing.T) {
		body := map[string]any{
			"key":         "tier",
			"name":        "Tier",
			"description": "The customer tier for pricing.",
			"type":        "string",
			"required":    true,
		}
		resp := doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/variables", "", body)
		require.Equal(t, http.StatusCreated, resp.StatusCode, "body=%s", readBody(t, resp))
		d := decodeJSON(t, resp)
		assert.Equal(t, "The customer tier for pricing.", d["description"])
		id := d["id"].(string)

		getResp := doRequest(t, srv, http.MethodGet, "/definitions/"+defID+"/variables/"+id, "", nil)
		got := decodeJSON(t, getResp)
		assert.Equal(t, "The customer tier for pricing.", got["description"])
	})

	t.Run("create without description defaults to empty string", func(t *testing.T) {
		body := map[string]any{
			"key":      "rate",
			"name":     "Rate",
			"type":     "float",
			"required": true,
		}
		resp := doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/variables", "", body)
		require.Equal(t, http.StatusCreated, resp.StatusCode)
		d := decodeJSON(t, resp)
		assert.Equal(t, "", d["description"])
	})

	t.Run("update can change description", func(t *testing.T) {
		body := map[string]any{
			"key":         "status",
			"name":        "Status",
			"description": "Original.",
			"type":        "string",
			"required":    true,
		}
		id := createAndID(t, srv, defID, body)

		updateBody := map[string]any{
			"name":        "Status",
			"description": "Updated description.",
			"required":    true,
			"isEnum":      false,
		}
		resp := doRequest(t, srv, http.MethodPut, "/definitions/"+defID+"/variables/"+id, "", updateBody)
		require.Equal(t, http.StatusOK, resp.StatusCode, "body=%s", readBody(t, resp))
		got := decodeJSON(t, resp)
		assert.Equal(t, "Updated description.", got["description"])
	})

	t.Run("list returns description for all variables", func(t *testing.T) {
		defID2 := newVarsDefinition(t, srv, "var_desc_list_def")
		body1 := map[string]any{
			"key":         "alpha",
			"name":        "Alpha",
			"description": "Alpha desc.",
			"type":        "string",
			"required":    true,
		}
		createAndID(t, srv, defID2, body1)

		listResp := doRequest(t, srv, http.MethodGet, "/definitions/"+defID2+"/variables", "", nil)
		require.Equal(t, http.StatusOK, listResp.StatusCode)
		out := decodeJSON(t, listResp)
		vars, _ := out["variables"].([]any)
		require.Len(t, vars, 1)
		m := vars[0].(map[string]any)
		assert.Equal(t, "Alpha desc.", m["description"])
	})
}

func TestVariable_Elements_RoundTrip(t *testing.T) {
	truncate(t)
	srv := newServer(t)
	defID := newVarsDefinition(t, srv, "var_elem_rt_def")

	t.Run("create array_string with elements, then get returns them", func(t *testing.T) {
		body := map[string]any{
			"key":      "perils",
			"name":     "Perils",
			"type":     "array_string",
			"required": true,
			"elements": []string{"flood", "fire", "wind"},
		}
		resp := doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/variables", "", body)
		require.Equal(t, http.StatusCreated, resp.StatusCode, "body=%s", readBody(t, resp))
		d := decodeJSON(t, resp)
		elems, _ := d["elements"].([]any)
		require.Len(t, elems, 3)
		assert.Equal(t, "flood", elems[0])
		assert.Equal(t, "fire", elems[1])
		assert.Equal(t, "wind", elems[2])
		id := d["id"].(string)

		getResp := doRequest(t, srv, http.MethodGet, "/definitions/"+defID+"/variables/"+id, "", nil)
		got := decodeJSON(t, getResp)
		gotElems, _ := got["elements"].([]any)
		require.Len(t, gotElems, 3)
		assert.Equal(t, "flood", gotElems[0])
	})

	t.Run("array_string without elements → 422 MISSING_ELEMENTS", func(t *testing.T) {
		body := map[string]any{
			"key":      "perils2",
			"name":     "Perils2",
			"type":     "array_string",
			"required": true,
		}
		resp := doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/variables", "", body)
		assert.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode)
		out := decodeJSON(t, resp)
		inner := out["error"].(map[string]any)
		assert.Equal(t, "VALIDATION_FAILED", inner["code"])
		errs := inner["errors"].([]any)
		assert.True(t, containsAPIErrorCode(errs, "MISSING_ELEMENTS"), "errors=%v", errs)
	})

	t.Run("array_string with empty elements → 422 MISSING_ELEMENTS", func(t *testing.T) {
		body := map[string]any{
			"key":      "perils3",
			"name":     "Perils3",
			"type":     "array_string",
			"required": true,
			"elements": []string{},
		}
		resp := doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/variables", "", body)
		assert.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode)
		out := decodeJSON(t, resp)
		inner := out["error"].(map[string]any)
		errs := inner["errors"].([]any)
		assert.True(t, containsAPIErrorCode(errs, "MISSING_ELEMENTS"), "errors=%v", errs)
	})

	t.Run("non-array_string with elements → 422 ELEMENTS_NOT_ALLOWED", func(t *testing.T) {
		body := map[string]any{
			"key":      "badelem",
			"name":     "BadElem",
			"type":     "string",
			"required": true,
			"elements": []string{"a", "b"},
		}
		resp := doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/variables", "", body)
		assert.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode)
		out := decodeJSON(t, resp)
		inner := out["error"].(map[string]any)
		errs := inner["errors"].([]any)
		assert.True(t, containsAPIErrorCode(errs, "ELEMENTS_NOT_ALLOWED"), "errors=%v", errs)
	})

	t.Run("duplicate element → 422 DUPLICATE_ELEMENT", func(t *testing.T) {
		body := map[string]any{
			"key":      "dup_elem",
			"name":     "DupElem",
			"type":     "array_string",
			"required": true,
			"elements": []string{"flood", "flood"},
		}
		resp := doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/variables", "", body)
		assert.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode)
		out := decodeJSON(t, resp)
		inner := out["error"].(map[string]any)
		errs := inner["errors"].([]any)
		assert.True(t, containsAPIErrorCode(errs, "DUPLICATE_ELEMENT"), "errors=%v", errs)
	})

	t.Run("update can change elements for array_string", func(t *testing.T) {
		createBody := map[string]any{
			"key":      "updatable_perils",
			"name":     "Updatable Perils",
			"type":     "array_string",
			"required": true,
			"elements": []string{"flood", "fire"},
		}
		id := createAndID(t, srv, defID, createBody)

		updateBody := map[string]any{
			"name":     "Updatable Perils",
			"required": true,
			"isEnum":   false,
			"elements": []string{"flood", "fire", "wind"},
		}
		resp := doRequest(t, srv, http.MethodPut, "/definitions/"+defID+"/variables/"+id, "", updateBody)
		require.Equal(t, http.StatusOK, resp.StatusCode, "body=%s", readBody(t, resp))
		got := decodeJSON(t, resp)
		gotElems, _ := got["elements"].([]any)
		require.Len(t, gotElems, 3)
		assert.Equal(t, "wind", gotElems[2])
	})

	t.Run("update array_string with duplicate element → 422", func(t *testing.T) {
		createBody := map[string]any{
			"key":      "dup_upd_perils",
			"name":     "Dup Upd",
			"type":     "array_string",
			"required": true,
			"elements": []string{"flood"},
		}
		id := createAndID(t, srv, defID, createBody)

		updateBody := map[string]any{
			"name":     "Dup Upd",
			"required": true,
			"isEnum":   false,
			"elements": []string{"flood", "flood"},
		}
		resp := doRequest(t, srv, http.MethodPut, "/definitions/"+defID+"/variables/"+id, "", updateBody)
		assert.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode)
		out := decodeJSON(t, resp)
		inner := out["error"].(map[string]any)
		errs := inner["errors"].([]any)
		assert.True(t, containsAPIErrorCode(errs, "DUPLICATE_ELEMENT"), "errors=%v", errs)
	})
}

// TestVariable_IntegrationDetail_NewFields verifies that the Integration API
// detail endpoint returns description and elements for each variable.
func TestVariable_IntegrationDetail_NewFields(t *testing.T) {
	truncate(t)
	cfgSrv := newServer(t)
	intSrv := newIntegrationServer(t)

	defID := createDefinitionWithMeta(t, cfgSrv, "detail_vars_rule", "Detail Vars", "rule desc", "corp")
	createAndID(t, cfgSrv, defID, map[string]any{
		"key":         "perils",
		"name":        "Perils",
		"description": "List of covered perils.",
		"type":        "array_string",
		"required":    true,
		"elements":    []string{"flood", "fire"},
	})
	saveAndPublishDraft(t, cfgSrv, "", defID, simpleFormulaTree("1"), nil)

	resp := doRequest(t, intSrv, http.MethodGet, "/rules/detail_vars_rule", "", nil)
	require.Equal(t, http.StatusOK, resp.StatusCode)
	d := decodeJSON(t, resp)
	vars, _ := d["variables"].([]any)
	require.Len(t, vars, 1)
	v := vars[0].(map[string]any)
	assert.Equal(t, "List of covered perils.", v["description"])
	elems, _ := v["elements"].([]any)
	require.Len(t, elems, 2)
	assert.Equal(t, "flood", elems[0])
	assert.Equal(t, "fire", elems[1])
}

// suppress unused import warning from fmt
var _ = fmt.Sprintf
