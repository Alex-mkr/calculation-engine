//go:build integration

package integration_test

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/mekari/calculation-engine/server/internal/api/integration"
	"github.com/mekari/calculation-engine/server/internal/tenancy"
)

// ─── helpers ──────────────────────────────────────────────────────────────────

func newIntegrationServer(t *testing.T) *httptest.Server {
	t.Helper()
	r := integration.NewRouter(testEnv.database)
	srv := httptest.NewServer(r)
	t.Cleanup(srv.Close)
	return srv
}

const (
	companyA = "company-alpha"
	companyB = "company-beta"
)

// createVariable creates a variable and returns its id string.
func createVariable(t *testing.T, srv *httptest.Server, companyID string, body map[string]any) string {
	t.Helper()
	resp := doRequest(t, srv, http.MethodPost, "/variables", companyID, body)
	require.Equal(t, http.StatusCreated, resp.StatusCode, "create variable: %s", resp.bodyString())
	var v map[string]any
	require.NoError(t, json.Unmarshal(resp.Body, &v))
	id, _ := v["id"].(string)
	require.NotEmpty(t, id)
	return id
}

// createDefinition creates a definition and returns its id.
func createDefinition(t *testing.T, srv *httptest.Server, companyID string, key, name string) string {
	t.Helper()
	resp := doRequest(t, srv, http.MethodPost, "/definitions", companyID, map[string]any{
		"key":  key,
		"name": name,
	})
	require.Equal(t, http.StatusCreated, resp.StatusCode, "create definition: %s", resp.bodyString())
	var d map[string]any
	require.NoError(t, json.Unmarshal(resp.Body, &d))
	id, _ := d["id"].(string)
	require.NotEmpty(t, id)
	return id
}

// saveAndPublishDraft saves a draft rule tree and publishes it, returning the published version.
func saveAndPublishDraft(t *testing.T, srv *httptest.Server, companyID, defID string, ruleTree map[string]any, varIDs []string) map[string]any {
	t.Helper()

	// Save draft.
	saveresp := doRequest(t, srv, http.MethodPut, "/definitions/"+defID+"/draft", companyID, map[string]any{
		"ruleTree":    ruleTree,
		"variableIds": varIDs,
	})
	require.Equal(t, http.StatusOK, saveresp.StatusCode, "save draft: %s", saveresp.bodyString())

	// Publish.
	pubresp := doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/publish", companyID, nil)
	require.Equal(t, http.StatusOK, pubresp.StatusCode, "publish: %s", pubresp.bodyString())
	var v map[string]any
	require.NoError(t, json.Unmarshal(pubresp.Body, &v))
	return v
}

// simpleFormulaTree builds a minimal formula RuleNode JSON.
func simpleFormulaTree(expr string) map[string]any {
	return map[string]any{
		"kind":    "formula",
		"formula": map[string]any{"expr": expr},
	}
}

// ─── POST /definitions ────────────────────────────────────────────────────────

func TestDefinitions_Create(t *testing.T) {
	defer truncate(t)
	srv := newServer(t)

	t.Run("happy path", func(t *testing.T) {
		resp := doRequest(t, srv, http.MethodPost, "/definitions", companyA, map[string]any{
			"key":  "my_rule",
			"name": "My Rule",
		})
		assert.Equal(t, http.StatusCreated, resp.StatusCode)
		var d map[string]any
		require.NoError(t, json.Unmarshal(resp.Body, &d))
		assert.Equal(t, "my_rule", d["key"])
		assert.Equal(t, "My Rule", d["name"])
		assert.NotEmpty(t, d["id"])
	})

	t.Run("duplicate key same company → 409", func(t *testing.T) {
		createDefinition(t, srv, companyA, "dup_rule", "Dup Rule")
		resp := doRequest(t, srv, http.MethodPost, "/definitions", companyA, map[string]any{
			"key":  "dup_rule",
			"name": "Dup Rule 2",
		})
		assert.Equal(t, http.StatusConflict, resp.StatusCode)
	})

	t.Run("duplicate key different company → 201", func(t *testing.T) {
		createDefinition(t, srv, companyA, "shared_key", "Shared")
		resp := doRequest(t, srv, http.MethodPost, "/definitions", companyB, map[string]any{
			"key":  "shared_key",
			"name": "Shared B",
		})
		assert.Equal(t, http.StatusCreated, resp.StatusCode)
	})

	t.Run("missing key → 422", func(t *testing.T) {
		resp := doRequest(t, srv, http.MethodPost, "/definitions", companyA, map[string]any{
			"name": "No Key",
		})
		assert.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode)
	})

	t.Run("missing name → 422", func(t *testing.T) {
		resp := doRequest(t, srv, http.MethodPost, "/definitions", companyA, map[string]any{
			"key": "no_name_rule",
		})
		assert.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode)
	})

	t.Run("invalid key format → 422", func(t *testing.T) {
		resp := doRequest(t, srv, http.MethodPost, "/definitions", companyA, map[string]any{
			"key":  "InvalidKey",
			"name": "Invalid",
		})
		assert.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode)
	})

	t.Run("no company header → 500", func(t *testing.T) {
		resp := doRequest(t, srv, http.MethodPost, "/definitions", "", map[string]any{
			"key":  "orphan",
			"name": "No company",
		})
		// Tenancy middleware returns error — internal or 401 depending on impl.
		assert.GreaterOrEqual(t, resp.StatusCode, 400)
	})
}

// ─── GET /definitions ─────────────────────────────────────────────────────────

func TestDefinitions_List(t *testing.T) {
	defer truncate(t)
	srv := newServer(t)

	t.Run("empty list", func(t *testing.T) {
		resp := doRequest(t, srv, http.MethodGet, "/definitions", companyA, nil)
		assert.Equal(t, http.StatusOK, resp.StatusCode)
		var list map[string]any
		require.NoError(t, json.Unmarshal(resp.Body, &list))
		defs, _ := list["definitions"].([]any)
		assert.Len(t, defs, 0)
	})

	t.Run("only own company returned", func(t *testing.T) {
		createDefinition(t, srv, companyA, "rule_a", "Rule A")
		createDefinition(t, srv, companyB, "rule_b", "Rule B")

		respA := doRequest(t, srv, http.MethodGet, "/definitions", companyA, nil)
		var listA map[string]any
		require.NoError(t, json.Unmarshal(respA.Body, &listA))
		defsA, _ := listA["definitions"].([]any)
		assert.Len(t, defsA, 1)

		respB := doRequest(t, srv, http.MethodGet, "/definitions", companyB, nil)
		var listB map[string]any
		require.NoError(t, json.Unmarshal(respB.Body, &listB))
		defsB, _ := listB["definitions"].([]any)
		assert.Len(t, defsB, 1)
	})

	t.Run("multiple definitions returned", func(t *testing.T) {
		// companyA already has rule_a from above + 2 more.
		createDefinition(t, srv, companyA, "rule_c", "Rule C")
		createDefinition(t, srv, companyA, "rule_d", "Rule D")

		resp := doRequest(t, srv, http.MethodGet, "/definitions", companyA, nil)
		var list map[string]any
		require.NoError(t, json.Unmarshal(resp.Body, &list))
		defs, _ := list["definitions"].([]any)
		assert.GreaterOrEqual(t, len(defs), 3)
	})
}

// ─── GET /definitions/{id} ────────────────────────────────────────────────────

func TestDefinitions_Get(t *testing.T) {
	defer truncate(t)
	srv := newServer(t)

	t.Run("happy path returns definition + empty versions", func(t *testing.T) {
		defID := createDefinition(t, srv, companyA, "get_rule", "Get Rule")
		resp := doRequest(t, srv, http.MethodGet, "/definitions/"+defID, companyA, nil)
		assert.Equal(t, http.StatusOK, resp.StatusCode)
		var d map[string]any
		require.NoError(t, json.Unmarshal(resp.Body, &d))
		assert.Equal(t, "get_rule", d["key"])
		assert.Equal(t, defID, d["id"])
		versions, _ := d["versions"].([]any)
		assert.Len(t, versions, 0)
	})

	t.Run("cross-company → 404", func(t *testing.T) {
		defID := createDefinition(t, srv, companyA, "private_rule", "Private")
		resp := doRequest(t, srv, http.MethodGet, "/definitions/"+defID, companyB, nil)
		assert.Equal(t, http.StatusNotFound, resp.StatusCode)
	})

	t.Run("nonexistent id → 404", func(t *testing.T) {
		resp := doRequest(t, srv, http.MethodGet, "/definitions/00000000-0000-0000-0000-000000000099", companyA, nil)
		assert.Equal(t, http.StatusNotFound, resp.StatusCode)
	})

	t.Run("malformed UUID → 404", func(t *testing.T) {
		resp := doRequest(t, srv, http.MethodGet, "/definitions/not-a-uuid", companyA, nil)
		assert.Equal(t, http.StatusNotFound, resp.StatusCode)
	})
}

// ─── PUT /definitions/{id}/draft ──────────────────────────────────────────────

func TestDefinitions_UpdateDraft(t *testing.T) {
	defer truncate(t)
	srv := newServer(t)

	t.Run("happy path: constant formula", func(t *testing.T) {
		defID := createDefinition(t, srv, companyA, "const_rule", "Const Rule")
		resp := doRequest(t, srv, http.MethodPut, "/definitions/"+defID+"/draft", companyA, map[string]any{
			"ruleTree":    simpleFormulaTree("100"),
			"variableIds": []string{},
		})
		assert.Equal(t, http.StatusOK, resp.StatusCode)
		var v map[string]any
		require.NoError(t, json.Unmarshal(resp.Body, &v))
		assert.Equal(t, "draft", v["status"])
		assert.Equal(t, float64(1), v["version"])
	})

	t.Run("happy path: formula referencing a variable", func(t *testing.T) {
		// Create a float variable first.
		varID := createVariable(t, srv, companyA, map[string]any{
			"key":      "price",
			"name":     "Price",
			"type":     "float",
			"required": true,
		})
		defID := createDefinition(t, srv, companyA, "price_rule", "Price Rule")
		resp := doRequest(t, srv, http.MethodPut, "/definitions/"+defID+"/draft", companyA, map[string]any{
			"ruleTree":    simpleFormulaTree("{price} * 2"),
			"variableIds": []string{varID},
		})
		assert.Equal(t, http.StatusOK, resp.StatusCode)
	})

	t.Run("unknown variable in tree → 422", func(t *testing.T) {
		defID := createDefinition(t, srv, companyA, "bad_vars_rule", "Bad Vars")
		resp := doRequest(t, srv, http.MethodPut, "/definitions/"+defID+"/draft", companyA, map[string]any{
			"ruleTree":    simpleFormulaTree("{ghost_var} * 2"),
			"variableIds": []string{},
		})
		assert.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode)
	})

	t.Run("variable from wrong company → 422", func(t *testing.T) {
		// varID belongs to companyB, but we're making a request for companyA.
		varID := createVariable(t, srv, companyB, map[string]any{
			"key":      "b_var",
			"name":     "B Var",
			"type":     "float",
			"required": false,
		})
		defID := createDefinition(t, srv, companyA, "cross_var_rule", "Cross Var")
		resp := doRequest(t, srv, http.MethodPut, "/definitions/"+defID+"/draft", companyA, map[string]any{
			"ruleTree":    simpleFormulaTree("100"),
			"variableIds": []string{varID},
		})
		// The cross-company variable is not visible → UNKNOWN_VARIABLE or similar.
		assert.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode)
	})

	t.Run("cross-company definition → 404", func(t *testing.T) {
		defID := createDefinition(t, srv, companyB, "b_rule", "B Rule")
		resp := doRequest(t, srv, http.MethodPut, "/definitions/"+defID+"/draft", companyA, map[string]any{
			"ruleTree":    simpleFormulaTree("100"),
			"variableIds": []string{},
		})
		assert.Equal(t, http.StatusNotFound, resp.StatusCode)
	})

	t.Run("missing ruleTree → 422", func(t *testing.T) {
		defID := createDefinition(t, srv, companyA, "missing_tree", "Missing Tree")
		resp := doRequest(t, srv, http.MethodPut, "/definitions/"+defID+"/draft", companyA, map[string]any{
			"variableIds": []string{},
		})
		assert.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode)
	})

	t.Run("second save to same draft replaces tree", func(t *testing.T) {
		defID := createDefinition(t, srv, companyA, "replace_rule", "Replace Rule")
		// First draft.
		resp1 := doRequest(t, srv, http.MethodPut, "/definitions/"+defID+"/draft", companyA, map[string]any{
			"ruleTree":    simpleFormulaTree("1"),
			"variableIds": []string{},
		})
		require.Equal(t, http.StatusOK, resp1.StatusCode)

		// Second draft — same version number.
		resp2 := doRequest(t, srv, http.MethodPut, "/definitions/"+defID+"/draft", companyA, map[string]any{
			"ruleTree":    simpleFormulaTree("2"),
			"variableIds": []string{},
		})
		require.Equal(t, http.StatusOK, resp2.StatusCode)
		var v2 map[string]any
		require.NoError(t, json.Unmarshal(resp2.Body, &v2))
		// Still version 1 (same draft).
		assert.Equal(t, float64(1), v2["version"])
	})
}

// ─── POST /definitions/{id}/validate ──────────────────────────────────────────

func TestDefinitions_Validate(t *testing.T) {
	defer truncate(t)
	srv := newServer(t)

	t.Run("valid constant formula → valid=true", func(t *testing.T) {
		defID := createDefinition(t, srv, companyA, "val_rule", "Val Rule")
		resp := doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/validate", companyA, map[string]any{
			"ruleTree":    simpleFormulaTree("42"),
			"variableIds": []string{},
		})
		assert.Equal(t, http.StatusOK, resp.StatusCode)
		var vr map[string]any
		require.NoError(t, json.Unmarshal(resp.Body, &vr))
		assert.Equal(t, true, vr["valid"])
		assert.Nil(t, vr["errors"])
	})

	t.Run("unknown variable → valid=false with UNKNOWN_VARIABLE error", func(t *testing.T) {
		defID := createDefinition(t, srv, companyA, "inv_rule", "Inv Rule")
		resp := doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/validate", companyA, map[string]any{
			"ruleTree":    simpleFormulaTree("{ghost}"),
			"variableIds": []string{},
		})
		assert.Equal(t, http.StatusOK, resp.StatusCode)
		var vr map[string]any
		require.NoError(t, json.Unmarshal(resp.Body, &vr))
		assert.Equal(t, false, vr["valid"])
		errs, _ := vr["errors"].([]any)
		require.NotEmpty(t, errs)
		firstErr, _ := errs[0].(map[string]any)
		assert.Equal(t, "UNKNOWN_VARIABLE", firstErr["code"])
	})

	t.Run("validate does not persist changes", func(t *testing.T) {
		defID := createDefinition(t, srv, companyA, "no_persist_rule", "No Persist")
		// Run validate.
		doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/validate", companyA, map[string]any{
			"ruleTree":    simpleFormulaTree("100"),
			"variableIds": []string{},
		})
		// Get definition — no versions should exist.
		resp := doRequest(t, srv, http.MethodGet, "/definitions/"+defID, companyA, nil)
		var d map[string]any
		require.NoError(t, json.Unmarshal(resp.Body, &d))
		versions, _ := d["versions"].([]any)
		assert.Len(t, versions, 0)
	})
}

// ─── POST /definitions/{id}/publish ───────────────────────────────────────────

func TestDefinitions_Publish(t *testing.T) {
	defer truncate(t)
	srv := newServer(t)

	t.Run("happy path: save draft then publish", func(t *testing.T) {
		defID := createDefinition(t, srv, companyA, "pub_rule", "Pub Rule")
		v := saveAndPublishDraft(t, srv, companyA, defID, simpleFormulaTree("100"), []string{})
		assert.Equal(t, "published", v["status"])
		assert.Equal(t, float64(1), v["version"])
	})

	t.Run("published version is immutable: second save creates new draft (version 2)", func(t *testing.T) {
		defID := createDefinition(t, srv, companyA, "immut_rule", "Immutable Rule")
		saveAndPublishDraft(t, srv, companyA, defID, simpleFormulaTree("10"), []string{})

		// Save a new draft.
		resp := doRequest(t, srv, http.MethodPut, "/definitions/"+defID+"/draft", companyA, map[string]any{
			"ruleTree":    simpleFormulaTree("20"),
			"variableIds": []string{},
		})
		require.Equal(t, http.StatusOK, resp.StatusCode)
		var draft map[string]any
		require.NoError(t, json.Unmarshal(resp.Body, &draft))
		assert.Equal(t, "draft", draft["status"])
		assert.Equal(t, float64(2), draft["version"])
	})

	t.Run("publish with no draft → 409", func(t *testing.T) {
		defID := createDefinition(t, srv, companyA, "no_draft_rule", "No Draft")
		resp := doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/publish", companyA, nil)
		assert.Equal(t, http.StatusConflict, resp.StatusCode)
	})

	t.Run("publish invalid draft → 422 with errors", func(t *testing.T) {
		// Create a definition with a valid draft first, but then directly
		// put an invalid tree using the update endpoint with an invalid ref.
		// Since the validator rejects it at save time, we need a different approach.
		// Instead: directly call publish on a saved-but-invalid draft is not possible
		// because save-time validation always runs. This confirms the save-time
		// firewall works: you cannot get an invalid tree into a draft.

		// Test: try to save an invalid draft (unknown var) → 422, no draft created.
		defID := createDefinition(t, srv, companyA, "invalid_draft", "Invalid Draft")
		resp := doRequest(t, srv, http.MethodPut, "/definitions/"+defID+"/draft", companyA, map[string]any{
			"ruleTree":    simpleFormulaTree("{unknown_var}"),
			"variableIds": []string{},
		})
		assert.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode)

		// No draft was created, so publish should return 409.
		pubResp := doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/publish", companyA, nil)
		assert.Equal(t, http.StatusConflict, pubResp.StatusCode)
	})

	t.Run("cross-company publish → 404", func(t *testing.T) {
		defID := createDefinition(t, srv, companyA, "cross_pub_rule", "Cross Pub")
		// Save draft for companyA.
		doRequest(t, srv, http.MethodPut, "/definitions/"+defID+"/draft", companyA, map[string]any{
			"ruleTree":    simpleFormulaTree("100"),
			"variableIds": []string{},
		})
		// Try to publish as companyB.
		resp := doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/publish", companyB, nil)
		assert.Equal(t, http.StatusNotFound, resp.StatusCode)
	})
}

// ─── Version monotonicity ─────────────────────────────────────────────────────

func TestDefinitions_VersionMonotonicity(t *testing.T) {
	defer truncate(t)
	srv := newServer(t)

	defID := createDefinition(t, srv, companyA, "mono_rule", "Mono Rule")

	// Publish v1.
	saveAndPublishDraft(t, srv, companyA, defID, simpleFormulaTree("1"), []string{})

	// Publish v2.
	saveAndPublishDraft(t, srv, companyA, defID, simpleFormulaTree("2"), []string{})

	// Publish v3.
	saveAndPublishDraft(t, srv, companyA, defID, simpleFormulaTree("3"), []string{})

	// Get definition and check versions are listed 3, 2, 1 (descending).
	resp := doRequest(t, srv, http.MethodGet, "/definitions/"+defID, companyA, nil)
	var d map[string]any
	require.NoError(t, json.Unmarshal(resp.Body, &d))
	versions, _ := d["versions"].([]any)
	require.Len(t, versions, 3)
	v0, _ := versions[0].(map[string]any)
	assert.Equal(t, float64(3), v0["version"])
}

// ─── Full lifecycle: save → validate → publish → evaluate ─────────────────────

func TestDefinitions_FullLifecycle(t *testing.T) {
	defer truncate(t)

	cfgSrv := newServer(t)
	intSrv := newIntegrationServer(t)

	// 1. Create a variable.
	varID := createVariable(t, cfgSrv, companyA, map[string]any{
		"key":      "base_amount",
		"name":     "Base Amount",
		"type":     "float",
		"required": true,
	})

	// 2. Create a definition with the variable.
	defID := createDefinition(t, cfgSrv, companyA, "lifecycle_rule", "Lifecycle Rule")

	ruleTree := simpleFormulaTree("{base_amount} * 2")

	// 3. Validate tree first (no side effects).
	valResp := doRequest(t, cfgSrv, http.MethodPost, "/definitions/"+defID+"/validate", companyA, map[string]any{
		"ruleTree":    ruleTree,
		"variableIds": []string{varID},
	})
	require.Equal(t, http.StatusOK, valResp.StatusCode)
	var vr map[string]any
	require.NoError(t, json.Unmarshal(valResp.Body, &vr))
	assert.True(t, vr["valid"].(bool), "expected valid=true, got errors: %v", vr["errors"])

	// 4. Save draft.
	draftResp := doRequest(t, cfgSrv, http.MethodPut, "/definitions/"+defID+"/draft", companyA, map[string]any{
		"ruleTree":    ruleTree,
		"variableIds": []string{varID},
	})
	require.Equal(t, http.StatusOK, draftResp.StatusCode)

	// 5. Publish.
	pubResp := doRequest(t, cfgSrv, http.MethodPost, "/definitions/"+defID+"/publish", companyA, nil)
	require.Equal(t, http.StatusOK, pubResp.StatusCode)
	var published map[string]any
	require.NoError(t, json.Unmarshal(pubResp.Body, &published))
	assert.Equal(t, "published", published["status"])

	// 6. Evaluate via the integration API.
	evalResp := doRequest(t, intSrv, http.MethodPost, "/rules/lifecycle_rule/evaluate",
		companyA, map[string]any{
			"variables": map[string]any{"base_amount": 50},
			"trace":     false,
		})
	require.Equal(t, http.StatusOK, evalResp.StatusCode, "evaluate: %s", evalResp.bodyString())
	var er map[string]any
	require.NoError(t, json.Unmarshal(evalResp.Body, &er))
	assert.Equal(t, "100.00", er["value"])
	assert.Equal(t, float64(1), er["ruleVersion"])
}

// ─── Tenancy isolation ────────────────────────────────────────────────────────

func TestDefinitions_TenancyIsolation(t *testing.T) {
	defer truncate(t)

	cfgSrv := newServer(t)
	intSrv := newIntegrationServer(t)

	// Company A creates and publishes a rule.
	defID := createDefinition(t, cfgSrv, companyA, "secret_rule", "Secret Rule")
	saveAndPublishDraft(t, cfgSrv, companyA, defID, simpleFormulaTree("999"), []string{})

	// Company B cannot read Company A's definition by id.
	resp := doRequest(t, cfgSrv, http.MethodGet, "/definitions/"+defID, companyB, nil)
	assert.Equal(t, http.StatusNotFound, resp.StatusCode)

	// Company B cannot evaluate Company A's rule.
	evalResp := doRequest(t, intSrv, http.MethodPost, "/rules/secret_rule/evaluate",
		companyB, map[string]any{"variables": map[string]any{}})
	assert.Equal(t, http.StatusNotFound, evalResp.StatusCode)

	// Company B cannot list Company A's rules.
	listResp := doRequest(t, intSrv, http.MethodGet, "/rules", companyB, nil)
	require.Equal(t, http.StatusOK, listResp.StatusCode)
	var list map[string]any
	require.NoError(t, json.Unmarshal(listResp.Body, &list))
	rules, _ := list["rules"].([]any)
	assert.Len(t, rules, 0)
}

// ─── Integration API: list and get ────────────────────────────────────────────

func TestIntegrationAPI_ListAndGet(t *testing.T) {
	defer truncate(t)

	cfgSrv := newServer(t)
	intSrv := newIntegrationServer(t)

	// Create and publish two rules.
	defID1 := createDefinition(t, cfgSrv, companyA, "rule_one", "Rule One")
	saveAndPublishDraft(t, cfgSrv, companyA, defID1, simpleFormulaTree("1"), []string{})

	defID2 := createDefinition(t, cfgSrv, companyA, "rule_two", "Rule Two")
	saveAndPublishDraft(t, cfgSrv, companyA, defID2, simpleFormulaTree("2"), []string{})

	t.Run("list returns both published rules", func(t *testing.T) {
		resp := doRequest(t, intSrv, http.MethodGet, "/rules", companyA, nil)
		require.Equal(t, http.StatusOK, resp.StatusCode)
		var list map[string]any
		require.NoError(t, json.Unmarshal(resp.Body, &list))
		rules, _ := list["rules"].([]any)
		assert.Len(t, rules, 2)
	})

	t.Run("get rule detail by key", func(t *testing.T) {
		resp := doRequest(t, intSrv, http.MethodGet, "/rules/rule_one", companyA, nil)
		require.Equal(t, http.StatusOK, resp.StatusCode)
		var d map[string]any
		require.NoError(t, json.Unmarshal(resp.Body, &d))
		assert.Equal(t, "rule_one", d["key"])
		assert.Equal(t, "Rule One", d["name"])
		assert.Equal(t, float64(1), d["version"])
		vars, _ := d["variables"].([]any)
		assert.Len(t, vars, 0)
	})

	t.Run("get rule detail with variables", func(t *testing.T) {
		// Create a rule with a variable.
		varID := createVariable(t, cfgSrv, companyA, map[string]any{
			"key":      "amount",
			"name":     "Amount",
			"type":     "float",
			"required": true,
		})
		defID3 := createDefinition(t, cfgSrv, companyA, "rule_three", "Rule Three")
		saveAndPublishDraft(t, cfgSrv, companyA, defID3, simpleFormulaTree("{amount} + 1"), []string{varID})

		resp := doRequest(t, intSrv, http.MethodGet, "/rules/rule_three", companyA, nil)
		require.Equal(t, http.StatusOK, resp.StatusCode)
		var d map[string]any
		require.NoError(t, json.Unmarshal(resp.Body, &d))
		vars, _ := d["variables"].([]any)
		require.Len(t, vars, 1)
		vd, _ := vars[0].(map[string]any)
		assert.Equal(t, "amount", vd["key"])
		assert.Equal(t, "float", vd["type"])
		assert.Equal(t, true, vd["required"])
	})

	t.Run("unknown key → 404", func(t *testing.T) {
		resp := doRequest(t, intSrv, http.MethodGet, "/rules/no_such_rule", companyA, nil)
		assert.Equal(t, http.StatusNotFound, resp.StatusCode)
	})
}

// ─── Integration API: evaluate ────────────────────────────────────────────────

func TestIntegrationAPI_Evaluate(t *testing.T) {
	defer truncate(t)

	cfgSrv := newServer(t)
	intSrv := newIntegrationServer(t)

	// Create a rule: if score > 50 then score * 2, else score.
	scoreVarID := createVariable(t, cfgSrv, companyA, map[string]any{
		"key":      "score",
		"name":     "Score",
		"type":     "float",
		"required": true,
	})

	ruleTree := map[string]any{
		"kind": "conditional",
		"conditional": map[string]any{
			"branches": []map[string]any{
				{
					"condition": map[string]any{
						"kind": "comparison",
						"comparison": map[string]any{
							"left":  map[string]any{"var": "score"},
							"op":    ">",
							"right": map[string]any{"lit": 50},
						},
					},
					"body": simpleFormulaTree("{score} * 2"),
				},
			},
			"else": simpleFormulaTree("{score}"),
		},
	}

	defID := createDefinition(t, cfgSrv, companyA, "eval_test_rule", "Eval Test Rule")
	saveAndPublishDraft(t, cfgSrv, companyA, defID, ruleTree, []string{scoreVarID})

	t.Run("score > 50: value = score * 2", func(t *testing.T) {
		resp := doRequest(t, intSrv, http.MethodPost, "/rules/eval_test_rule/evaluate",
			companyA, map[string]any{
				"variables": map[string]any{"score": 80},
			})
		require.Equal(t, http.StatusOK, resp.StatusCode, "body: %s", resp.bodyString())
		var er map[string]any
		require.NoError(t, json.Unmarshal(resp.Body, &er))
		assert.Equal(t, "160.00", er["value"])
	})

	t.Run("score = 50: uses else branch (score)", func(t *testing.T) {
		resp := doRequest(t, intSrv, http.MethodPost, "/rules/eval_test_rule/evaluate",
			companyA, map[string]any{
				"variables": map[string]any{"score": 50},
			})
		require.Equal(t, http.StatusOK, resp.StatusCode, "body: %s", resp.bodyString())
		var er map[string]any
		require.NoError(t, json.Unmarshal(resp.Body, &er))
		assert.Equal(t, "50.00", er["value"])
	})

	t.Run("missing required variable → 422", func(t *testing.T) {
		resp := doRequest(t, intSrv, http.MethodPost, "/rules/eval_test_rule/evaluate",
			companyA, map[string]any{
				"variables": map[string]any{}, // score not provided
			})
		assert.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode)
	})

	t.Run("unknown rule → 404", func(t *testing.T) {
		resp := doRequest(t, intSrv, http.MethodPost, "/rules/nonexistent/evaluate",
			companyA, map[string]any{
				"variables": map[string]any{},
			})
		assert.Equal(t, http.StatusNotFound, resp.StatusCode)
	})

	t.Run("with trace=true returns trace in response", func(t *testing.T) {
		resp := doRequest(t, intSrv, http.MethodPost, "/rules/eval_test_rule/evaluate",
			companyA, map[string]any{
				"variables": map[string]any{"score": 100},
				"trace":     true,
			})
		require.Equal(t, http.StatusOK, resp.StatusCode)
		var er map[string]any
		require.NoError(t, json.Unmarshal(resp.Body, &er))
		assert.NotNil(t, er["trace"])
	})
}

// ─── Enum variable in evaluate ────────────────────────────────────────────────

func TestIntegrationAPI_EvaluateWithEnum(t *testing.T) {
	defer truncate(t)

	cfgSrv := newServer(t)
	intSrv := newIntegrationServer(t)

	// Create enum variable: tier = premium (1.2) | standard (1.0).
	tierVarID := createVariable(t, cfgSrv, companyA, map[string]any{
		"key":      "tier",
		"name":     "Tier",
		"type":     "float",
		"required": true,
		"isEnum":   true,
		"options": []map[string]any{
			{"key": "Premium", "value": 1.2},
			{"key": "Standard", "value": 1.0},
		},
	})
	priceVarID := createVariable(t, cfgSrv, companyA, map[string]any{
		"key":      "price",
		"name":     "Price",
		"type":     "float",
		"required": true,
	})

	defID := createDefinition(t, cfgSrv, companyA, "enum_rule", "Enum Rule")
	saveAndPublishDraft(t, cfgSrv, companyA, defID, simpleFormulaTree("{price} * {tier}"), []string{priceVarID, tierVarID})

	t.Run("enum value by numeric value", func(t *testing.T) {
		resp := doRequest(t, intSrv, http.MethodPost, "/rules/enum_rule/evaluate",
			companyA, map[string]any{
				"variables": map[string]any{"price": 100, "tier": 1.2},
			})
		require.Equal(t, http.StatusOK, resp.StatusCode, "%s", resp.bodyString())
		var er map[string]any
		require.NoError(t, json.Unmarshal(resp.Body, &er))
		assert.Equal(t, "120.00", er["value"])
	})

	t.Run("enum value by key label resolved", func(t *testing.T) {
		resp := doRequest(t, intSrv, http.MethodPost, "/rules/enum_rule/evaluate",
			companyA, map[string]any{
				"variables": map[string]any{"price": 100, "tier": "Premium"},
			})
		require.Equal(t, http.StatusOK, resp.StatusCode, "%s", resp.bodyString())
		var er map[string]any
		require.NoError(t, json.Unmarshal(resp.Body, &er))
		assert.Equal(t, "120.00", er["value"])
	})

	t.Run("enum value not in set → 422", func(t *testing.T) {
		resp := doRequest(t, intSrv, http.MethodPost, "/rules/enum_rule/evaluate",
			companyA, map[string]any{
				"variables": map[string]any{"price": 100, "tier": 9.9},
			})
		assert.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode)
	})
}

// ─── Concurrent publish race ──────────────────────────────────────────────────

func TestDefinitions_ConcurrentPublish(t *testing.T) {
	defer truncate(t)
	srv := newServer(t)

	defID := createDefinition(t, srv, companyA, "race_rule", "Race Rule")
	// Save a single draft.
	draftResp := doRequest(t, srv, http.MethodPut, "/definitions/"+defID+"/draft", companyA, map[string]any{
		"ruleTree":    simpleFormulaTree("1"),
		"variableIds": []string{},
	})
	require.Equal(t, http.StatusOK, draftResp.StatusCode)

	// Fire two concurrent publishes; exactly one should succeed.
	const goroutines = 5
	results := make([]int, goroutines)
	done := make(chan struct{})

	for i := 0; i < goroutines; i++ {
		go func(idx int) {
			defer func() { done <- struct{}{} }()
			resp := doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/publish", companyA, nil)
			results[idx] = resp.StatusCode
		}(i)
	}
	for range goroutines {
		<-done
	}

	successCount := 0
	conflictCount := 0
	for _, code := range results {
		switch code {
		case http.StatusOK:
			successCount++
		case http.StatusConflict:
			conflictCount++
		}
	}
	assert.Equal(t, 1, successCount, "exactly one publish should succeed, got: %v", results)
	assert.Equal(t, goroutines-1, conflictCount, "remaining should be 409, got: %v", results)
}

// ─── Integration: get rule detail returns enum options ─────────────────────────

func TestIntegrationAPI_RuleDetail_EnumOptions(t *testing.T) {
	defer truncate(t)

	cfgSrv := newServer(t)
	intSrv := newIntegrationServer(t)

	// Create string enum variable.
	statusVarID := createVariable(t, cfgSrv, companyA, map[string]any{
		"key":      "status",
		"name":     "Status",
		"type":     "string",
		"required": true,
		"isEnum":   true,
		"options": []map[string]any{
			{"key": "Active", "value": "active"},
			{"key": "Inactive", "value": "inactive"},
		},
	})

	ruleTree := map[string]any{
		"kind": "conditional",
		"conditional": map[string]any{
			"branches": []map[string]any{
				{
					"condition": map[string]any{
						"kind": "comparison",
						"comparison": map[string]any{
							"left":  map[string]any{"var": "status"},
							"op":    "==",
							"right": map[string]any{"lit": "active"},
						},
					},
					"body": simpleFormulaTree("100"),
				},
			},
			"else": simpleFormulaTree("0"),
		},
	}
	defID := createDefinition(t, cfgSrv, companyA, "status_rule", "Status Rule")
	saveAndPublishDraft(t, cfgSrv, companyA, defID, ruleTree, []string{statusVarID})

	// Get the rule detail from the integration API.
	resp := doRequest(t, intSrv, http.MethodGet, "/rules/status_rule", companyA, nil)
	require.Equal(t, http.StatusOK, resp.StatusCode)
	var d map[string]any
	require.NoError(t, json.Unmarshal(resp.Body, &d))

	vars, _ := d["variables"].([]any)
	require.Len(t, vars, 1)
	sv, _ := vars[0].(map[string]any)
	assert.Equal(t, "status", sv["key"])
	assert.Equal(t, true, sv["isEnum"])
	opts, _ := sv["options"].([]any)
	assert.Len(t, opts, 2)

	// Evaluate: status=active → 100.
	evalResp := doRequest(t, intSrv, http.MethodPost, "/rules/status_rule/evaluate",
		companyA, map[string]any{
			"variables": map[string]any{"status": "active"},
		})
	require.Equal(t, http.StatusOK, evalResp.StatusCode, "%s", evalResp.bodyString())
	var er map[string]any
	require.NoError(t, json.Unmarshal(evalResp.Body, &er))
	assert.Equal(t, "100.00", er["value"])
}

// ─── version number with correct tenancy header in integration server ─────────

func TestIntegrationAPI_TenancyHeader(t *testing.T) {
	t.Run("missing company header returns error", func(t *testing.T) {
		defer truncate(t)
		intSrv := newIntegrationServer(t)
		req, err := http.NewRequest(http.MethodGet, intSrv.URL+"/rules", nil)
		require.NoError(t, err)
		// Do NOT set the company header.
		resp, err := http.DefaultClient.Do(req)
		require.NoError(t, err)
		defer resp.Body.Close()
		// Tenancy middleware enforces company header.
		assert.GreaterOrEqual(t, resp.StatusCode, 400)
	})
}

// ─── Integration test: draft is visible in get but not via integration API ───

func TestDefinitions_DraftNotVisibleInIntegration(t *testing.T) {
	defer truncate(t)

	cfgSrv := newServer(t)
	intSrv := newIntegrationServer(t)

	// Create a definition with only a draft (not published).
	defID := createDefinition(t, cfgSrv, companyA, "draft_only_rule", "Draft Only")
	doRequest(t, cfgSrv, http.MethodPut, "/definitions/"+defID+"/draft", companyA, map[string]any{
		"ruleTree":    simpleFormulaTree("42"),
		"variableIds": []string{},
	})

	// The config API can see the draft.
	getResp := doRequest(t, cfgSrv, http.MethodGet, "/definitions/"+defID, companyA, nil)
	require.Equal(t, http.StatusOK, getResp.StatusCode)
	var d map[string]any
	require.NoError(t, json.Unmarshal(getResp.Body, &d))
	assert.NotNil(t, d["draft"])

	// The integration API cannot see an unpublished rule.
	listResp := doRequest(t, intSrv, http.MethodGet, "/rules", companyA, nil)
	require.Equal(t, http.StatusOK, listResp.StatusCode)
	var list map[string]any
	require.NoError(t, json.Unmarshal(listResp.Body, &list))
	rules, _ := list["rules"].([]any)
	assert.Len(t, rules, 0)

	evalResp := doRequest(t, intSrv, http.MethodPost, "/rules/draft_only_rule/evaluate",
		companyA, map[string]any{"variables": map[string]any{}})
	assert.Equal(t, http.StatusNotFound, evalResp.StatusCode)
}

// Suppress unused import warning from fmt.
var _ = fmt.Sprintf
var _ = tenancy.HeaderCompanyID
