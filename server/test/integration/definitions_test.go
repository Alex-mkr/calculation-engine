//go:build integration

package integration_test

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/go-chi/chi/v5"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/mekari/calculation-engine/server/internal/api"
	"github.com/mekari/calculation-engine/server/internal/api/integration"
)

// ─── helpers ──────────────────────────────────────────────────────────────────

func newIntegrationServer(t *testing.T) *httptest.Server {
	t.Helper()
	r := chi.NewRouter()
	r.Use(api.MaxBytesMiddleware(api.DefaultMaxBodyBytes))
	r.Mount("/", integration.NewRouter(testEnv.database))
	srv := httptest.NewServer(r)
	t.Cleanup(srv.Close)
	return srv
}


// createVariableFor creates a variable under defID and returns its id string.
func createVariableFor(t *testing.T, srv *httptest.Server, defID string, body map[string]any) string {
	t.Helper()
	resp := doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/variables", "", body)
	require.Equal(t, http.StatusCreated, resp.StatusCode, "create variable: %s", resp.bodyString())
	var v map[string]any
	require.NoError(t, json.Unmarshal(resp.Body, &v))
	id, _ := v["id"].(string)
	require.NotEmpty(t, id)
	return id
}

// createDefinition creates a definition and returns its id.
func createDefinition(t *testing.T, srv *httptest.Server, _ string, key, name string) string {
	t.Helper()
	resp := doRequest(t, srv, http.MethodPost, "/definitions", "", map[string]any{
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
// varIDs is accepted but ignored — variables are scoped to the definition, not the version.
func saveAndPublishDraft(t *testing.T, srv *httptest.Server, _ string, defID string, ruleTree map[string]any, _ []string) map[string]any {
	t.Helper()

	// Save draft.
	saveresp := doRequest(t, srv, http.MethodPut, "/definitions/"+defID+"/draft", "", map[string]any{
		"ruleTree": ruleTree,
	})
	require.Equal(t, http.StatusOK, saveresp.StatusCode, "save draft: %s", saveresp.bodyString())

	// Publish.
	pubresp := doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/publish", "", nil)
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
		resp := doRequest(t, srv, http.MethodPost, "/definitions", "", map[string]any{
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

	t.Run("duplicate key → 409", func(t *testing.T) {
		createDefinition(t, srv, "", "dup_rule", "Dup Rule")
		resp := doRequest(t, srv, http.MethodPost, "/definitions", "", map[string]any{
			"key":  "dup_rule",
			"name": "Dup Rule 2",
		})
		assert.Equal(t, http.StatusConflict, resp.StatusCode)
	})

	t.Run("missing key → 422", func(t *testing.T) {
		resp := doRequest(t, srv, http.MethodPost, "/definitions", "", map[string]any{
			"name": "No Key",
		})
		assert.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode)
	})

	t.Run("missing name → 422", func(t *testing.T) {
		resp := doRequest(t, srv, http.MethodPost, "/definitions", "", map[string]any{
			"key": "no_name_rule",
		})
		assert.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode)
	})

	t.Run("invalid key format → 422", func(t *testing.T) {
		resp := doRequest(t, srv, http.MethodPost, "/definitions", "", map[string]any{
			"key":  "InvalidKey",
			"name": "Invalid",
		})
		assert.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode)
	})
}

// ─── GET /definitions ─────────────────────────────────────────────────────────

func TestDefinitions_List(t *testing.T) {
	defer truncate(t)
	srv := newServer(t)

	t.Run("empty list", func(t *testing.T) {
		resp := doRequest(t, srv, http.MethodGet, "/definitions", "", nil)
		assert.Equal(t, http.StatusOK, resp.StatusCode)
		var list map[string]any
		require.NoError(t, json.Unmarshal(resp.Body, &list))
		defs, _ := list["definitions"].([]any)
		assert.Len(t, defs, 0)
	})

	t.Run("multiple definitions returned", func(t *testing.T) {
		createDefinition(t, srv, "", "rule_x", "Rule X")
		createDefinition(t, srv, "", "rule_y", "Rule Y")
		createDefinition(t, srv, "", "rule_z", "Rule Z")

		resp := doRequest(t, srv, http.MethodGet, "/definitions", "", nil)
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
		defID := createDefinition(t, srv, "", "get_rule", "Get Rule")
		resp := doRequest(t, srv, http.MethodGet, "/definitions/"+defID, "", nil)
		assert.Equal(t, http.StatusOK, resp.StatusCode)
		var d map[string]any
		require.NoError(t, json.Unmarshal(resp.Body, &d))
		assert.Equal(t, "get_rule", d["key"])
		assert.Equal(t, defID, d["id"])
		versions, _ := d["versions"].([]any)
		assert.Len(t, versions, 0)
	})

	t.Run("nonexistent id → 404", func(t *testing.T) {
		resp := doRequest(t, srv, http.MethodGet, "/definitions/00000000-0000-0000-0000-000000000099", "", nil)
		assert.Equal(t, http.StatusNotFound, resp.StatusCode)
	})

	t.Run("malformed UUID → 404", func(t *testing.T) {
		resp := doRequest(t, srv, http.MethodGet, "/definitions/not-a-uuid", "", nil)
		assert.Equal(t, http.StatusNotFound, resp.StatusCode)
	})
}

// ─── PUT /definitions/{id}/draft ──────────────────────────────────────────────

func TestDefinitions_UpdateDraft(t *testing.T) {
	defer truncate(t)
	srv := newServer(t)

	t.Run("happy path: constant formula", func(t *testing.T) {
		defID := createDefinition(t, srv, "", "const_rule", "Const Rule")
		resp := doRequest(t, srv, http.MethodPut, "/definitions/"+defID+"/draft", "", map[string]any{
			"ruleTree": simpleFormulaTree("100"),
		})
		assert.Equal(t, http.StatusOK, resp.StatusCode)
		var v map[string]any
		require.NoError(t, json.Unmarshal(resp.Body, &v))
		assert.Equal(t, "draft", v["status"])
		assert.Equal(t, float64(1), v["version"])
	})

	t.Run("happy path: formula referencing a variable", func(t *testing.T) {
		defID := createDefinition(t, srv, "", "price_rule", "Price Rule")
		// Create a float variable under this definition.
		createVariableFor(t, srv, defID, map[string]any{
			"key":      "price",
			"name":     "Price",
			"type":     "float",
			"required": true,
		})
		resp := doRequest(t, srv, http.MethodPut, "/definitions/"+defID+"/draft", "", map[string]any{
			"ruleTree": simpleFormulaTree("{price} * 2"),
		})
		assert.Equal(t, http.StatusOK, resp.StatusCode)
	})

	t.Run("unknown variable in tree → 422", func(t *testing.T) {
		defID := createDefinition(t, srv, "", "bad_vars_rule", "Bad Vars")
		resp := doRequest(t, srv, http.MethodPut, "/definitions/"+defID+"/draft", "", map[string]any{
			"ruleTree": simpleFormulaTree("{ghost_var} * 2"),
		})
		assert.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode)
	})

	t.Run("missing ruleTree → 422", func(t *testing.T) {
		defID := createDefinition(t, srv, "", "missing_tree", "Missing Tree")
		resp := doRequest(t, srv, http.MethodPut, "/definitions/"+defID+"/draft", "", map[string]any{})
		assert.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode)
	})

	t.Run("second save to same draft replaces tree", func(t *testing.T) {
		defID := createDefinition(t, srv, "", "replace_rule", "Replace Rule")
		// First draft.
		resp1 := doRequest(t, srv, http.MethodPut, "/definitions/"+defID+"/draft", "", map[string]any{
			"ruleTree": simpleFormulaTree("1"),
		})
		require.Equal(t, http.StatusOK, resp1.StatusCode)

		// Second draft — same version number.
		resp2 := doRequest(t, srv, http.MethodPut, "/definitions/"+defID+"/draft", "", map[string]any{
			"ruleTree": simpleFormulaTree("2"),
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
		defID := createDefinition(t, srv, "", "val_rule", "Val Rule")
		resp := doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/validate", "", map[string]any{
			"ruleTree": simpleFormulaTree("42"),
		})
		assert.Equal(t, http.StatusOK, resp.StatusCode)
		var vr map[string]any
		require.NoError(t, json.Unmarshal(resp.Body, &vr))
		assert.Equal(t, true, vr["valid"])
		assert.Nil(t, vr["errors"])
	})

	t.Run("unknown variable → valid=false with UNKNOWN_VARIABLE error", func(t *testing.T) {
		defID := createDefinition(t, srv, "", "inv_rule", "Inv Rule")
		resp := doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/validate", "", map[string]any{
			"ruleTree": simpleFormulaTree("{ghost}"),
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
		defID := createDefinition(t, srv, "", "no_persist_rule", "No Persist")
		doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/validate", "", map[string]any{
			"ruleTree": simpleFormulaTree("100"),
		})
		// Get definition — no versions should exist.
		resp := doRequest(t, srv, http.MethodGet, "/definitions/"+defID, "", nil)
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
		defID := createDefinition(t, srv, "", "pub_rule", "Pub Rule")
		v := saveAndPublishDraft(t, srv, "", defID, simpleFormulaTree("100"), nil)
		assert.Equal(t, "published", v["status"])
		assert.Equal(t, float64(1), v["version"])
	})

	t.Run("published version is immutable: second save creates new draft (version 2)", func(t *testing.T) {
		defID := createDefinition(t, srv, "", "immut_rule", "Immutable Rule")
		saveAndPublishDraft(t, srv, "", defID, simpleFormulaTree("10"), nil)

		// Save a new draft.
		resp := doRequest(t, srv, http.MethodPut, "/definitions/"+defID+"/draft", "", map[string]any{
			"ruleTree": simpleFormulaTree("20"),
		})
		require.Equal(t, http.StatusOK, resp.StatusCode)
		var draft map[string]any
		require.NoError(t, json.Unmarshal(resp.Body, &draft))
		assert.Equal(t, "draft", draft["status"])
		assert.Equal(t, float64(2), draft["version"])
	})

	t.Run("publish with no draft → 409", func(t *testing.T) {
		defID := createDefinition(t, srv, "", "no_draft_rule", "No Draft")
		resp := doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/publish", "", nil)
		assert.Equal(t, http.StatusConflict, resp.StatusCode)
	})

	t.Run("publish invalid draft → save-time firewall prevents it", func(t *testing.T) {
		// Save-time validation prevents an invalid tree from being saved at all.
		defID := createDefinition(t, srv, "", "invalid_draft", "Invalid Draft")
		resp := doRequest(t, srv, http.MethodPut, "/definitions/"+defID+"/draft", "", map[string]any{
			"ruleTree": simpleFormulaTree("{unknown_var}"),
		})
		assert.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode)

		// No draft was created, so publish should return 409.
		pubResp := doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/publish", "", nil)
		assert.Equal(t, http.StatusConflict, pubResp.StatusCode)
	})
}

// ─── Version monotonicity ─────────────────────────────────────────────────────

func TestDefinitions_VersionMonotonicity(t *testing.T) {
	defer truncate(t)
	srv := newServer(t)

	defID := createDefinition(t, srv, "", "mono_rule", "Mono Rule")

	saveAndPublishDraft(t, srv, "", defID, simpleFormulaTree("1"), nil)
	saveAndPublishDraft(t, srv, "", defID, simpleFormulaTree("2"), nil)
	saveAndPublishDraft(t, srv, "", defID, simpleFormulaTree("3"), nil)

	resp := doRequest(t, srv, http.MethodGet, "/definitions/"+defID, "", nil)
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

	// 1. Create a definition.
	defID := createDefinition(t, cfgSrv, "", "lifecycle_rule", "Lifecycle Rule")

	// 2. Create a variable under the definition.
	createVariableFor(t, cfgSrv, defID, map[string]any{
		"key":      "base_amount",
		"name":     "Base Amount",
		"type":     "float",
		"required": true,
	})

	ruleTree := simpleFormulaTree("{base_amount} * 2")

	// 3. Validate tree first (no side effects).
	valResp := doRequest(t, cfgSrv, http.MethodPost, "/definitions/"+defID+"/validate", "", map[string]any{
		"ruleTree": ruleTree,
	})
	require.Equal(t, http.StatusOK, valResp.StatusCode)
	var vr map[string]any
	require.NoError(t, json.Unmarshal(valResp.Body, &vr))
	assert.True(t, vr["valid"].(bool), "expected valid=true, got errors: %v", vr["errors"])

	// 4. Save draft.
	draftResp := doRequest(t, cfgSrv, http.MethodPut, "/definitions/"+defID+"/draft", "", map[string]any{
		"ruleTree": ruleTree,
	})
	require.Equal(t, http.StatusOK, draftResp.StatusCode)

	// 5. Publish.
	pubResp := doRequest(t, cfgSrv, http.MethodPost, "/definitions/"+defID+"/publish", "", nil)
	require.Equal(t, http.StatusOK, pubResp.StatusCode)
	var published map[string]any
	require.NoError(t, json.Unmarshal(pubResp.Body, &published))
	assert.Equal(t, "published", published["status"])

	// 6. Evaluate via the integration API.
	evalResp := doRequest(t, intSrv, http.MethodPost, "/rules/lifecycle_rule/evaluate",
		"", map[string]any{
			"variables": map[string]any{"base_amount": 50},
			"trace":     false,
		})
	require.Equal(t, http.StatusOK, evalResp.StatusCode, "evaluate: %s", evalResp.bodyString())
	var er map[string]any
	require.NoError(t, json.Unmarshal(evalResp.Body, &er))
	assert.Equal(t, "100.00", er["value"])
	assert.Equal(t, float64(1), er["ruleVersion"])
}

// ─── Integration API: list and get ────────────────────────────────────────────

func TestIntegrationAPI_ListAndGet(t *testing.T) {
	defer truncate(t)

	cfgSrv := newServer(t)
	intSrv := newIntegrationServer(t)

	defID1 := createDefinition(t, cfgSrv, "", "rule_one", "Rule One")
	saveAndPublishDraft(t, cfgSrv, "", defID1, simpleFormulaTree("1"), nil)

	defID2 := createDefinition(t, cfgSrv, "", "rule_two", "Rule Two")
	saveAndPublishDraft(t, cfgSrv, "", defID2, simpleFormulaTree("2"), nil)

	t.Run("list returns both published rules", func(t *testing.T) {
		resp := doRequest(t, intSrv, http.MethodGet, "/rules", "", nil)
		require.Equal(t, http.StatusOK, resp.StatusCode)
		var list map[string]any
		require.NoError(t, json.Unmarshal(resp.Body, &list))
		rules, _ := list["rules"].([]any)
		assert.Len(t, rules, 2)
	})

	t.Run("get rule detail by key", func(t *testing.T) {
		resp := doRequest(t, intSrv, http.MethodGet, "/rules/rule_one", "", nil)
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
		defID3 := createDefinition(t, cfgSrv, "", "rule_three", "Rule Three")
		createVariableFor(t, cfgSrv, defID3, map[string]any{
			"key":      "amount",
			"name":     "Amount",
			"type":     "float",
			"required": true,
		})
		saveAndPublishDraft(t, cfgSrv, "", defID3, simpleFormulaTree("{amount} + 1"), nil)

		resp := doRequest(t, intSrv, http.MethodGet, "/rules/rule_three", "", nil)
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
		resp := doRequest(t, intSrv, http.MethodGet, "/rules/no_such_rule", "", nil)
		assert.Equal(t, http.StatusNotFound, resp.StatusCode)
	})
}

// ─── Integration API: evaluate ────────────────────────────────────────────────

func TestIntegrationAPI_Evaluate(t *testing.T) {
	defer truncate(t)

	cfgSrv := newServer(t)
	intSrv := newIntegrationServer(t)

	defID := createDefinition(t, cfgSrv, "", "eval_test_rule", "Eval Test Rule")
	createVariableFor(t, cfgSrv, defID, map[string]any{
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

	saveAndPublishDraft(t, cfgSrv, "", defID, ruleTree, nil)

	t.Run("score > 50: value = score * 2", func(t *testing.T) {
		resp := doRequest(t, intSrv, http.MethodPost, "/rules/eval_test_rule/evaluate",
			"", map[string]any{
				"variables": map[string]any{"score": 80},
			})
		require.Equal(t, http.StatusOK, resp.StatusCode, "body: %s", resp.bodyString())
		var er map[string]any
		require.NoError(t, json.Unmarshal(resp.Body, &er))
		assert.Equal(t, "160.00", er["value"])
	})

	t.Run("score = 50: uses else branch (score)", func(t *testing.T) {
		resp := doRequest(t, intSrv, http.MethodPost, "/rules/eval_test_rule/evaluate",
			"", map[string]any{
				"variables": map[string]any{"score": 50},
			})
		require.Equal(t, http.StatusOK, resp.StatusCode, "body: %s", resp.bodyString())
		var er map[string]any
		require.NoError(t, json.Unmarshal(resp.Body, &er))
		assert.Equal(t, "50.00", er["value"])
	})

	t.Run("missing required variable → 422", func(t *testing.T) {
		resp := doRequest(t, intSrv, http.MethodPost, "/rules/eval_test_rule/evaluate",
			"", map[string]any{
				"variables": map[string]any{},
			})
		assert.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode)
	})

	t.Run("unknown rule → 404", func(t *testing.T) {
		resp := doRequest(t, intSrv, http.MethodPost, "/rules/nonexistent/evaluate",
			"", map[string]any{
				"variables": map[string]any{},
			})
		assert.Equal(t, http.StatusNotFound, resp.StatusCode)
	})

	t.Run("with trace=true returns trace in response", func(t *testing.T) {
		resp := doRequest(t, intSrv, http.MethodPost, "/rules/eval_test_rule/evaluate",
			"", map[string]any{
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

	defID := createDefinition(t, cfgSrv, "", "enum_rule", "Enum Rule")
	createVariableFor(t, cfgSrv, defID, map[string]any{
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
	createVariableFor(t, cfgSrv, defID, map[string]any{
		"key":      "price",
		"name":     "Price",
		"type":     "float",
		"required": true,
	})
	saveAndPublishDraft(t, cfgSrv, "", defID, simpleFormulaTree("{price} * {tier}"), nil)

	t.Run("enum value by numeric value", func(t *testing.T) {
		resp := doRequest(t, intSrv, http.MethodPost, "/rules/enum_rule/evaluate",
			"", map[string]any{
				"variables": map[string]any{"price": 100, "tier": 1.2},
			})
		require.Equal(t, http.StatusOK, resp.StatusCode, "%s", resp.bodyString())
		var er map[string]any
		require.NoError(t, json.Unmarshal(resp.Body, &er))
		assert.Equal(t, "120.00", er["value"])
	})

	t.Run("enum value by key label resolved", func(t *testing.T) {
		resp := doRequest(t, intSrv, http.MethodPost, "/rules/enum_rule/evaluate",
			"", map[string]any{
				"variables": map[string]any{"price": 100, "tier": "Premium"},
			})
		require.Equal(t, http.StatusOK, resp.StatusCode, "%s", resp.bodyString())
		var er map[string]any
		require.NoError(t, json.Unmarshal(resp.Body, &er))
		assert.Equal(t, "120.00", er["value"])
	})

	t.Run("enum value not in set → 422", func(t *testing.T) {
		resp := doRequest(t, intSrv, http.MethodPost, "/rules/enum_rule/evaluate",
			"", map[string]any{
				"variables": map[string]any{"price": 100, "tier": 9.9},
			})
		assert.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode)
	})
}

// ─── Concurrent publish race ──────────────────────────────────────────────────

func TestDefinitions_ConcurrentPublish(t *testing.T) {
	defer truncate(t)
	srv := newServer(t)

	defID := createDefinition(t, srv, "", "race_rule", "Race Rule")
	draftResp := doRequest(t, srv, http.MethodPut, "/definitions/"+defID+"/draft", "", map[string]any{
		"ruleTree": simpleFormulaTree("1"),
	})
	require.Equal(t, http.StatusOK, draftResp.StatusCode)

	const goroutines = 5
	results := make([]int, goroutines)
	done := make(chan struct{})

	for i := 0; i < goroutines; i++ {
		go func(idx int) {
			defer func() { done <- struct{}{} }()
			resp := doRequest(t, srv, http.MethodPost, "/definitions/"+defID+"/publish", "", nil)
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

	defID := createDefinition(t, cfgSrv, "", "status_rule", "Status Rule")
	createVariableFor(t, cfgSrv, defID, map[string]any{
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
	saveAndPublishDraft(t, cfgSrv, "", defID, ruleTree, nil)

	resp := doRequest(t, intSrv, http.MethodGet, "/rules/status_rule", "", nil)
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

	evalResp := doRequest(t, intSrv, http.MethodPost, "/rules/status_rule/evaluate",
		"", map[string]any{
			"variables": map[string]any{"status": "active"},
		})
	require.Equal(t, http.StatusOK, evalResp.StatusCode, "%s", evalResp.bodyString())
	var er map[string]any
	require.NoError(t, json.Unmarshal(evalResp.Body, &er))
	assert.Equal(t, "100.00", er["value"])
}

// ─── Draft not visible in integration API ─────────────────────────────────────

func TestDefinitions_DraftNotVisibleInIntegration(t *testing.T) {
	defer truncate(t)

	cfgSrv := newServer(t)
	intSrv := newIntegrationServer(t)

	defID := createDefinition(t, cfgSrv, "", "draft_only_rule", "Draft Only")
	doRequest(t, cfgSrv, http.MethodPut, "/definitions/"+defID+"/draft", "", map[string]any{
		"ruleTree": simpleFormulaTree("42"),
	})

	// The config API can see the draft.
	getResp := doRequest(t, cfgSrv, http.MethodGet, "/definitions/"+defID, "", nil)
	require.Equal(t, http.StatusOK, getResp.StatusCode)
	var d map[string]any
	require.NoError(t, json.Unmarshal(getResp.Body, &d))
	assert.NotNil(t, d["draft"])

	// The integration API cannot see an unpublished rule.
	listResp := doRequest(t, intSrv, http.MethodGet, "/rules", "", nil)
	require.Equal(t, http.StatusOK, listResp.StatusCode)
	var list map[string]any
	require.NoError(t, json.Unmarshal(listResp.Body, &list))
	rules, _ := list["rules"].([]any)
	assert.Len(t, rules, 0)

	evalResp := doRequest(t, intSrv, http.MethodPost, "/rules/draft_only_rule/evaluate",
		"", map[string]any{"variables": map[string]any{}})
	assert.Equal(t, http.StatusNotFound, evalResp.StatusCode)
}

// ─── R1: description + companyId round-trips ─────────────────────────────────

func TestDefinitions_DescriptionAndCompanyID_RoundTrip(t *testing.T) {
	defer truncate(t)
	srv := newServer(t)
	intSrv := newIntegrationServer(t)

	t.Run("create with description and companyId, then get returns them", func(t *testing.T) {
		resp := doRequest(t, srv, http.MethodPost, "/definitions", "", map[string]any{
			"key":         "desc_rule",
			"name":        "Desc Rule",
			"description": "Vehicle premium calculation.",
			"companyId":   "mekari-corp",
		})
		require.Equal(t, http.StatusCreated, resp.StatusCode, "create: %s", resp.bodyString())
		d := decodeJSON(t, resp)
		assert.Equal(t, "Vehicle premium calculation.", d["description"])
		assert.Equal(t, "mekari-corp", d["companyId"])
		id := d["id"].(string)

		getResp := doRequest(t, srv, http.MethodGet, "/definitions/"+id, "", nil)
		require.Equal(t, http.StatusOK, getResp.StatusCode)
		got := decodeJSON(t, getResp)
		assert.Equal(t, "Vehicle premium calculation.", got["description"])
		assert.Equal(t, "mekari-corp", got["companyId"])
	})

	t.Run("list returns description and companyId", func(t *testing.T) {
		doRequest(t, srv, http.MethodPost, "/definitions", "", map[string]any{
			"key":         "list_desc_rule",
			"name":        "List Desc Rule",
			"description": "List desc.",
			"companyId":   "corp-123",
		})

		listResp := doRequest(t, srv, http.MethodGet, "/definitions", "", nil)
		require.Equal(t, http.StatusOK, listResp.StatusCode)
		list := decodeJSON(t, listResp)
		defs, _ := list["definitions"].([]any)
		found := false
		for _, item := range defs {
			m := item.(map[string]any)
			if m["key"] == "list_desc_rule" {
				assert.Equal(t, "List desc.", m["description"])
				assert.Equal(t, "corp-123", m["companyId"])
				found = true
			}
		}
		assert.True(t, found, "expected list_desc_rule in response")
	})

	t.Run("create without description/companyId defaults to empty string", func(t *testing.T) {
		resp := doRequest(t, srv, http.MethodPost, "/definitions", "", map[string]any{
			"key":  "no_desc_rule",
			"name": "No Desc",
		})
		require.Equal(t, http.StatusCreated, resp.StatusCode)
		d := decodeJSON(t, resp)
		assert.Equal(t, "", d["description"])
		assert.Equal(t, "", d["companyId"])
	})

	t.Run("description over 2000 chars → 422", func(t *testing.T) {
		longDesc := ""
		for i := 0; i < 2001; i++ {
			longDesc += "x"
		}
		resp := doRequest(t, srv, http.MethodPost, "/definitions", "", map[string]any{
			"key":         "long_desc_rule",
			"name":        "Long Desc",
			"description": longDesc,
		})
		assert.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode)
	})

	t.Run("companyId over 200 chars → 422", func(t *testing.T) {
		longCID := ""
		for i := 0; i < 201; i++ {
			longCID += "x"
		}
		resp := doRequest(t, srv, http.MethodPost, "/definitions", "", map[string]any{
			"key":       "long_cid_rule",
			"name":      "Long CID",
			"companyId": longCID,
		})
		assert.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode)
	})

	t.Run("integration detail endpoint returns description and companyId", func(t *testing.T) {
		defID := createDefinitionWithMeta(t, srv, "detail_desc_rule", "Detail Desc", "A detail description.", "detail-corp")
		saveAndPublishDraft(t, srv, "", defID, simpleFormulaTree("42"), nil)

		detailResp := doRequest(t, intSrv, http.MethodGet, "/rules/detail_desc_rule", "", nil)
		require.Equal(t, http.StatusOK, detailResp.StatusCode)
		d := decodeJSON(t, detailResp)
		assert.Equal(t, "A detail description.", d["description"])
		assert.Equal(t, "detail-corp", d["companyId"])
	})

	t.Run("integration list returns description and companyId", func(t *testing.T) {
		defID := createDefinitionWithMeta(t, srv, "list_meta_rule", "List Meta", "Listed desc.", "listed-corp")
		saveAndPublishDraft(t, srv, "", defID, simpleFormulaTree("1"), nil)

		listResp := doRequest(t, intSrv, http.MethodGet, "/rules", "", nil)
		require.Equal(t, http.StatusOK, listResp.StatusCode)
		list := decodeJSON(t, listResp)
		rules, _ := list["rules"].([]any)
		found := false
		for _, item := range rules {
			m := item.(map[string]any)
			if m["key"] == "list_meta_rule" {
				assert.Equal(t, "Listed desc.", m["description"])
				assert.Equal(t, "listed-corp", m["companyId"])
				found = true
			}
		}
		assert.True(t, found, "expected list_meta_rule in integration list response")
	})
}

// createDefinitionWithMeta creates a definition with description and companyId.
func createDefinitionWithMeta(t *testing.T, srv *httptest.Server, key, name, description, companyID string) string {
	t.Helper()
	resp := doRequest(t, srv, http.MethodPost, "/definitions", "", map[string]any{
		"key":         key,
		"name":        name,
		"description": description,
		"companyId":   companyID,
	})
	require.Equal(t, http.StatusCreated, resp.StatusCode, "create definition: %s", resp.bodyString())
	var d map[string]any
	require.NoError(t, json.Unmarshal(resp.Body, &d))
	id, _ := d["id"].(string)
	require.NotEmpty(t, id)
	return id
}

// ─── R2: PUT /definitions/{id} ────────────────────────────────────────────────

func TestDefinitions_Update(t *testing.T) {
	defer truncate(t)
	srv := newServer(t)

	t.Run("happy path: update name description companyId", func(t *testing.T) {
		id := createDefinitionWithMeta(t, srv, "upd_rule_1", "Original Name", "Original desc", "co-1")
		resp := doRequest(t, srv, http.MethodPut, "/definitions/"+id, "", map[string]any{
			"name":        "Updated Name",
			"description": "Updated desc",
			"companyId":   "co-updated",
		})
		require.Equal(t, http.StatusOK, resp.StatusCode, "body: %s", resp.bodyString())
		d := decodeJSON(t, resp)
		assert.Equal(t, "Updated Name", d["name"])
		assert.Equal(t, "Updated desc", d["description"])
		assert.Equal(t, "co-updated", d["companyId"])
		// key is immutable
		assert.Equal(t, "upd_rule_1", d["key"])
		assert.Equal(t, id, d["id"])
	})

	t.Run("partial update: only description changed", func(t *testing.T) {
		id := createDefinitionWithMeta(t, srv, "upd_rule_2", "Keep Name", "Old desc", "co-keep")
		resp := doRequest(t, srv, http.MethodPut, "/definitions/"+id, "", map[string]any{
			"description": "New desc only",
		})
		require.Equal(t, http.StatusOK, resp.StatusCode, "body: %s", resp.bodyString())
		d := decodeJSON(t, resp)
		assert.Equal(t, "Keep Name", d["name"])
		assert.Equal(t, "New desc only", d["description"])
		assert.Equal(t, "co-keep", d["companyId"])
	})

	t.Run("no fields sent: all values unchanged", func(t *testing.T) {
		id := createDefinitionWithMeta(t, srv, "upd_rule_3", "Stable Name", "Stable desc", "co-stable")
		resp := doRequest(t, srv, http.MethodPut, "/definitions/"+id, "", map[string]any{})
		require.Equal(t, http.StatusOK, resp.StatusCode, "body: %s", resp.bodyString())
		d := decodeJSON(t, resp)
		assert.Equal(t, "Stable Name", d["name"])
		assert.Equal(t, "Stable desc", d["description"])
		assert.Equal(t, "co-stable", d["companyId"])
	})

	t.Run("name sent as empty → 422 MISSING_FIELD", func(t *testing.T) {
		id := createDefinitionWithMeta(t, srv, "upd_rule_4", "Has Name", "", "")
		resp := doRequest(t, srv, http.MethodPut, "/definitions/"+id, "", map[string]any{
			"name": "",
		})
		assert.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode)
		var env map[string]any
		require.NoError(t, json.Unmarshal(resp.Body, &env))
		errBody, _ := env["error"].(map[string]any)
		errs, _ := errBody["errors"].([]any)
		assert.True(t, containsAPIErrorCode(errs, "MISSING_FIELD"), "errors: %v", errs)
	})

	t.Run("name longer than 200 chars → 422 INVALID_VALUE", func(t *testing.T) {
		id := createDefinitionWithMeta(t, srv, "upd_rule_5", "Short Name", "", "")
		longName := ""
		for i := 0; i < 201; i++ {
			longName += "x"
		}
		resp := doRequest(t, srv, http.MethodPut, "/definitions/"+id, "", map[string]any{
			"name": longName,
		})
		assert.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode)
	})

	t.Run("description longer than 2000 chars → 422", func(t *testing.T) {
		id := createDefinitionWithMeta(t, srv, "upd_rule_6", "Some Name", "", "")
		longDesc := ""
		for i := 0; i < 2001; i++ {
			longDesc += "d"
		}
		resp := doRequest(t, srv, http.MethodPut, "/definitions/"+id, "", map[string]any{
			"description": longDesc,
		})
		assert.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode)
	})

	t.Run("companyId with control character → 422", func(t *testing.T) {
		id := createDefinitionWithMeta(t, srv, "upd_rule_7", "Name", "", "")
		resp := doRequest(t, srv, http.MethodPut, "/definitions/"+id, "", map[string]any{
			"companyId": "bad\x01id",
		})
		assert.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode)
	})

	t.Run("unknown id → 404", func(t *testing.T) {
		resp := doRequest(t, srv, http.MethodPut, "/definitions/00000000-0000-0000-0000-000000000099", "", map[string]any{
			"name": "Ghost",
		})
		assert.Equal(t, http.StatusNotFound, resp.StatusCode)
	})

	t.Run("malformed UUID → 404", func(t *testing.T) {
		resp := doRequest(t, srv, http.MethodPut, "/definitions/not-a-uuid", "", map[string]any{
			"name": "Ghost",
		})
		assert.Equal(t, http.StatusNotFound, resp.StatusCode)
	})

	t.Run("response includes existing draft version info", func(t *testing.T) {
		id := createDefinitionWithMeta(t, srv, "upd_rule_8", "Draft Owner", "", "")
		doRequest(t, srv, http.MethodPut, "/definitions/"+id+"/draft", "", map[string]any{
			"ruleTree": simpleFormulaTree("1"),
		})
		resp := doRequest(t, srv, http.MethodPut, "/definitions/"+id, "", map[string]any{
			"description": "Updated with draft",
		})
		require.Equal(t, http.StatusOK, resp.StatusCode)
		d := decodeJSON(t, resp)
		assert.NotNil(t, d["draft"], "draft should be populated after update")
	})
}

// ─── R2: DELETE /definitions/{id} ─────────────────────────────────────────────

func TestDefinitions_Delete(t *testing.T) {
	defer truncate(t)
	srv := newServer(t)
	intSrv := newIntegrationServer(t)

	t.Run("happy path: 204 then 404 on GET", func(t *testing.T) {
		id := createDefinition(t, srv, "", "del_rule_1", "Del Rule 1")
		resp := doRequest(t, srv, http.MethodDelete, "/definitions/"+id, "", nil)
		assert.Equal(t, http.StatusNoContent, resp.StatusCode)

		getResp := doRequest(t, srv, http.MethodGet, "/definitions/"+id, "", nil)
		assert.Equal(t, http.StatusNotFound, getResp.StatusCode)
	})

	t.Run("delete cascades variables", func(t *testing.T) {
		id := createDefinition(t, srv, "", "del_rule_2", "Del Rule 2")
		createVariableFor(t, srv, id, map[string]any{
			"key":      "amount",
			"name":     "Amount",
			"type":     "float",
			"required": true,
		})

		resp := doRequest(t, srv, http.MethodDelete, "/definitions/"+id, "", nil)
		assert.Equal(t, http.StatusNoContent, resp.StatusCode)

		// Variables endpoint on deleted definition should return 404.
		varResp := doRequest(t, srv, http.MethodGet, "/definitions/"+id+"/variables", "", nil)
		assert.Equal(t, http.StatusNotFound, varResp.StatusCode)
	})

	t.Run("delete cascades versions", func(t *testing.T) {
		id := createDefinition(t, srv, "", "del_rule_3", "Del Rule 3")
		saveAndPublishDraft(t, srv, "", id, simpleFormulaTree("99"), nil)

		resp := doRequest(t, srv, http.MethodDelete, "/definitions/"+id, "", nil)
		assert.Equal(t, http.StatusNoContent, resp.StatusCode)

		// Integration API should no longer list or serve the rule.
		listResp := doRequest(t, intSrv, http.MethodGet, "/rules", "", nil)
		require.Equal(t, http.StatusOK, listResp.StatusCode)
		list := decodeJSON(t, listResp)
		rules, _ := list["rules"].([]any)
		for _, item := range rules {
			m, _ := item.(map[string]any)
			assert.NotEqual(t, "del_rule_3", m["key"])
		}
	})

	t.Run("delete unknown id → 404", func(t *testing.T) {
		resp := doRequest(t, srv, http.MethodDelete, "/definitions/00000000-0000-0000-0000-000000000099", "", nil)
		assert.Equal(t, http.StatusNotFound, resp.StatusCode)
	})

	t.Run("delete malformed UUID → 404", func(t *testing.T) {
		resp := doRequest(t, srv, http.MethodDelete, "/definitions/not-a-uuid", "", nil)
		assert.Equal(t, http.StatusNotFound, resp.StatusCode)
	})

	t.Run("delete is idempotent (second delete returns 404)", func(t *testing.T) {
		id := createDefinition(t, srv, "", "del_rule_4", "Del Rule 4")
		resp1 := doRequest(t, srv, http.MethodDelete, "/definitions/"+id, "", nil)
		assert.Equal(t, http.StatusNoContent, resp1.StatusCode)
		resp2 := doRequest(t, srv, http.MethodDelete, "/definitions/"+id, "", nil)
		assert.Equal(t, http.StatusNotFound, resp2.StatusCode)
	})
}

// ─── R2: POST /definitions/{id}/evaluate-preview ──────────────────────────────

// case1Tree builds the Vehicle Insurance rule tree from BUSINESS_CASE.md Case 1.
//
//	IF {coverage_type} == "third_party":
//	    {region} * 10
//	ELSE:
//	    IF ({claims_count} >= 2) OR ({vehicle_age} > 12 AND {addons} IN ("flood")):
//	        {sum_insured} * 0.025 * ({region} / 100) * 1.25
//	    ELSE:
//	        {sum_insured} * 0.025 * ({region} / 100)
func case1Tree() map[string]any {
	// Inner conditional for the comprehensive branch.
	comprehensiveBranch := map[string]any{
		"kind": "conditional",
		"conditional": map[string]any{
			"branches": []map[string]any{
				{
					"condition": map[string]any{
						"kind": "group",
						"group": map[string]any{
							"op": "OR",
							"children": []map[string]any{
								{
									"kind": "comparison",
									"comparison": map[string]any{
										"left":  map[string]any{"var": "claims_count"},
										"op":    ">=",
										"right": map[string]any{"lit": 2},
									},
								},
								{
									"kind": "group",
									"group": map[string]any{
										"op": "AND",
										"children": []map[string]any{
											{
												"kind": "comparison",
												"comparison": map[string]any{
													"left":  map[string]any{"var": "vehicle_age"},
													"op":    ">",
													"right": map[string]any{"lit": 12},
												},
											},
											{
												"kind": "comparison",
												"comparison": map[string]any{
													"left":  map[string]any{"var": "addons"},
													"op":    "IN",
													"right": map[string]any{"lits": []any{"flood"}},
												},
											},
										},
									},
								},
							},
						},
					},
					"body": simpleFormulaTree("{sum_insured} * 0.025 * ({region} / 100) * 1.25"),
				},
			},
			"else": simpleFormulaTree("{sum_insured} * 0.025 * ({region} / 100)"),
		},
	}

	return map[string]any{
		"kind": "conditional",
		"conditional": map[string]any{
			"branches": []map[string]any{
				{
					"condition": map[string]any{
						"kind": "comparison",
						"comparison": map[string]any{
							"left":  map[string]any{"var": "coverage_type"},
							"op":    "==",
							"right": map[string]any{"lit": "third_party"},
						},
					},
					"body": simpleFormulaTree("{region} * 10"),
				},
			},
			"else": comprehensiveBranch,
		},
	}
}

// setupCase1DefinitionKey creates a definition with all Case 1 variables under
// the given key, saves the rule tree as a draft, and returns the definition ID.
// Each test subtest must pass a unique key to avoid DUPLICATE_KEY errors.
func setupCase1DefinitionKey(t *testing.T, srv *httptest.Server, key string) string {
	t.Helper()

	id := createDefinitionWithMeta(t, srv, key, "Vehicle Insurance Premium", "BUSINESS_CASE Case 1", "mekari")

	createVariableFor(t, srv, id, map[string]any{
		"key": "sum_insured", "name": "Sum Insured", "type": "float", "required": true,
	})
	createVariableFor(t, srv, id, map[string]any{
		"key": "vehicle_age", "name": "Vehicle Age", "type": "float", "required": true,
	})
	createVariableFor(t, srv, id, map[string]any{
		"key": "claims_count", "name": "Claims Count", "type": "float", "required": true,
	})
	createVariableFor(t, srv, id, map[string]any{
		"key": "coverage_type", "name": "Coverage Type", "type": "string", "required": true,
		"isEnum": true,
		"options": []map[string]any{
			{"key": "Comprehensive", "value": "comprehensive"},
			{"key": "Third Party Only", "value": "third_party"},
		},
	})
	createVariableFor(t, srv, id, map[string]any{
		"key": "region", "name": "Region", "type": "float", "required": true,
		"isEnum": true,
		"options": []map[string]any{
			{"key": "Metro / High Risk", "value": 130},
			{"key": "Urban", "value": 110},
			{"key": "Rural / Low Risk", "value": 100},
		},
	})
	createVariableFor(t, srv, id, map[string]any{
		"key": "addons", "name": "Addons", "type": "array_string", "required": false,
		"elements": []string{"roadside", "windscreen", "flood"},
	})

	// Save draft (skip publish — preview uses the draft).
	saveresp := doRequest(t, srv, http.MethodPut, "/definitions/"+id+"/draft", "", map[string]any{
		"ruleTree": case1Tree(),
	})
	require.Equal(t, http.StatusOK, saveresp.StatusCode, "save draft: %s", saveresp.bodyString())
	return id
}

func TestDefinitions_EvaluatePreview(t *testing.T) {
	defer truncate(t)
	srv := newServer(t)

	t.Run("BUSINESS_CASE Case 1B: comprehensive metro claims≥2 → 8125.00", func(t *testing.T) {
		id := setupCase1DefinitionKey(t, srv, "case1_preview_1b")

		resp := doRequest(t, srv, http.MethodPost, "/definitions/"+id+"/evaluate-preview", "", map[string]any{
			"variables": map[string]any{
				"sum_insured":   200000,
				"coverage_type": "comprehensive",
				"region":        130,
				"claims_count":  2,
				"vehicle_age":   3,
				"addons":        []any{},
			},
		})
		require.Equal(t, http.StatusOK, resp.StatusCode, "body: %s", resp.bodyString())
		d := decodeJSON(t, resp)
		assert.Equal(t, "8125.00", d["value"])
	})

	t.Run("BUSINESS_CASE Case 1A: comprehensive metro no claims → 6500.00", func(t *testing.T) {
		id := setupCase1DefinitionKey(t, srv, "case1_preview_1a")

		resp := doRequest(t, srv, http.MethodPost, "/definitions/"+id+"/evaluate-preview", "", map[string]any{
			"variables": map[string]any{
				"sum_insured":   200000,
				"coverage_type": "comprehensive",
				"region":        130,
				"claims_count":  0,
				"vehicle_age":   3,
				"addons":        []any{},
			},
		})
		require.Equal(t, http.StatusOK, resp.StatusCode, "body: %s", resp.bodyString())
		d := decodeJSON(t, resp)
		assert.Equal(t, "6500.00", d["value"])
	})

	t.Run("BUSINESS_CASE Case 1E: third_party rural → 1000.00", func(t *testing.T) {
		id := setupCase1DefinitionKey(t, srv, "case1_preview_1e")

		resp := doRequest(t, srv, http.MethodPost, "/definitions/"+id+"/evaluate-preview", "", map[string]any{
			"variables": map[string]any{
				"sum_insured":   150000,
				"coverage_type": "third_party",
				"region":        100,
				"claims_count":  0,
				"vehicle_age":   3,
				"addons":        []any{},
			},
		})
		require.Equal(t, http.StatusOK, resp.StatusCode, "body: %s", resp.bodyString())
		d := decodeJSON(t, resp)
		assert.Equal(t, "1000.00", d["value"])
	})

	t.Run("no draft → 422 NO_DRAFT_VERSION", func(t *testing.T) {
		id := createDefinition(t, srv, "", "no_draft_preview", "No Draft Preview")
		resp := doRequest(t, srv, http.MethodPost, "/definitions/"+id+"/evaluate-preview", "", map[string]any{
			"variables": map[string]any{},
		})
		require.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode)
		var env map[string]any
		require.NoError(t, json.Unmarshal(resp.Body, &env))
		errBody, _ := env["error"].(map[string]any)
		assert.Equal(t, "NO_DRAFT_VERSION", errBody["code"])
	})

	t.Run("missing required variable propagates engine error", func(t *testing.T) {
		id := createDefinition(t, srv, "", "preview_missing_var", "Preview Missing Var")
		createVariableFor(t, srv, id, map[string]any{
			"key": "amount", "name": "Amount", "type": "float", "required": true,
		})
		doRequest(t, srv, http.MethodPut, "/definitions/"+id+"/draft", "", map[string]any{
			"ruleTree": simpleFormulaTree("{amount} * 2"),
		})

		resp := doRequest(t, srv, http.MethodPost, "/definitions/"+id+"/evaluate-preview", "", map[string]any{
			"variables": map[string]any{}, // amount omitted
		})
		assert.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode, "body: %s", resp.bodyString())
		var env map[string]any
		require.NoError(t, json.Unmarshal(resp.Body, &env))
		errBody, _ := env["error"].(map[string]any)
		assert.Equal(t, "MISSING_REQUIRED_VAR", errBody["code"])
	})

	t.Run("with trace=true returns trace object", func(t *testing.T) {
		id := createDefinition(t, srv, "", "preview_trace", "Preview Trace")
		createVariableFor(t, srv, id, map[string]any{
			"key": "x", "name": "X", "type": "float", "required": true,
		})
		doRequest(t, srv, http.MethodPut, "/definitions/"+id+"/draft", "", map[string]any{
			"ruleTree": simpleFormulaTree("{x} + 1"),
		})

		resp := doRequest(t, srv, http.MethodPost, "/definitions/"+id+"/evaluate-preview", "", map[string]any{
			"variables": map[string]any{"x": 4},
			"trace":     true,
		})
		require.Equal(t, http.StatusOK, resp.StatusCode)
		d := decodeJSON(t, resp)
		assert.Equal(t, "5.00", d["value"])
		assert.NotNil(t, d["trace"])
	})

	t.Run("unknown definition id → 404", func(t *testing.T) {
		resp := doRequest(t, srv, http.MethodPost, "/definitions/00000000-0000-0000-0000-000000000099/evaluate-preview", "", map[string]any{
			"variables": map[string]any{},
		})
		assert.Equal(t, http.StatusNotFound, resp.StatusCode)
	})

	t.Run("evaluate-preview uses draft not published", func(t *testing.T) {
		// Create a definition, publish version 1 with result 10,
		// then create a draft with result 99. Preview must return 99,
		// confirming we are reading the draft.
		id := createDefinition(t, srv, "", "preview_vs_publish", "Preview vs Publish")
		createVariableFor(t, srv, id, map[string]any{
			"key": "x", "name": "X", "type": "float", "required": true,
		})
		saveAndPublishDraft(t, srv, "", id, simpleFormulaTree("10"), nil)

		// Create a new draft (version 2) with a different result.
		doRequest(t, srv, http.MethodPut, "/definitions/"+id+"/draft", "", map[string]any{
			"ruleTree": simpleFormulaTree("{x} * 100"),
		})

		resp := doRequest(t, srv, http.MethodPost, "/definitions/"+id+"/evaluate-preview", "", map[string]any{
			"variables": map[string]any{"x": 2},
		})
		require.Equal(t, http.StatusOK, resp.StatusCode, "body: %s", resp.bodyString())
		d := decodeJSON(t, resp)
		// Draft formula is {x}*100 = 200, not published value 10.
		assert.Equal(t, "200.00", d["value"])
	})
}

// ─── Regression tests for the backend audit ──────────────────────────────────

// TestIntegrationAPI_ListDedup covers a bug where a rule with multiple
// published versions appeared more than once in GET /v1/integration/rules.
// The list query now uses DISTINCT ON (definition_id) so each rule appears
// exactly once, with the highest version number.
func TestIntegrationAPI_ListDedup(t *testing.T) {
	defer truncate(t)

	cfgSrv := newServer(t)
	intSrv := newIntegrationServer(t)

	defID := createDefinition(t, cfgSrv, "", "dedup_rule", "Dedup Rule")
	// Three publishes → three published versions for the same definition.
	for _, expr := range []string{"1", "2", "3"} {
		saveAndPublishDraft(t, cfgSrv, "", defID, simpleFormulaTree(expr), nil)
	}

	resp := doRequest(t, intSrv, http.MethodGet, "/rules", "", nil)
	require.Equal(t, http.StatusOK, resp.StatusCode)
	var list map[string]any
	require.NoError(t, json.Unmarshal(resp.Body, &list))
	rules, _ := list["rules"].([]any)
	require.Len(t, rules, 1, "expected exactly one row per definition, got %d", len(rules))
	row := rules[0].(map[string]any)
	assert.Equal(t, "dedup_rule", row["key"])
	assert.Equal(t, float64(3), row["version"], "version should be the latest, not an earlier one")
}

// TestConfigAPI_BodyTooLarge covers the body-size cap enforced by
// api.MaxBytesMiddleware. A 2 MiB body should be rejected before the handler
// even gets to decode it.
func TestConfigAPI_BodyTooLarge(t *testing.T) {
	defer truncate(t)
	srv := newServer(t)

	// Build a JSON body well over the 1 MiB cap.
	pad := make([]byte, 2*1024*1024)
	for i := range pad {
		pad[i] = 'a'
	}
	body := map[string]any{
		"key":         "huge",
		"name":        "huge",
		"description": string(pad),
	}
	resp := doRequest(t, srv, http.MethodPost, "/definitions", "", body)
	assert.NotEqual(t, http.StatusCreated, resp.StatusCode,
		"oversize body must not succeed; got status=%d body=%s", resp.StatusCode, resp.bodyString())
	// http.MaxBytesReader trips the decoder, so the handler reports 400
	// INVALID_JSON. Either way we just need it to be a 4xx, not a 201.
	assert.GreaterOrEqual(t, resp.StatusCode, 400)
	assert.Less(t, resp.StatusCode, 500)
}

// TestIntegrationAPI_EnumFloatStringCoercion covers a bug where an enum_float
// variable rejected a numeric value supplied as a string (common with HTML
// form clients). The engine now accepts both forms.
func TestIntegrationAPI_EnumFloatStringCoercion(t *testing.T) {
	defer truncate(t)

	cfgSrv := newServer(t)
	intSrv := newIntegrationServer(t)

	defID := createDefinition(t, cfgSrv, "", "enum_float_coerce", "Enum Float Coerce")
	createVariableFor(t, cfgSrv, defID, map[string]any{
		"key":      "region",
		"name":     "Region",
		"type":     "float",
		"required": true,
		"isEnum":   true,
		"options": []map[string]any{
			{"key": "Metro", "value": 130},
			{"key": "Urban", "value": 110},
		},
	})
	saveAndPublishDraft(t, cfgSrv, "", defID, simpleFormulaTree("{region}"), nil)

	for _, tc := range []struct {
		name      string
		raw       any
		expected  string
	}{
		{"number", 130.0, "130.00"},
		{"numeric string", "130", "130.00"},
		{"option key (label)", "Metro", "130.00"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			resp := doRequest(t, intSrv, http.MethodPost,
				"/rules/enum_float_coerce/evaluate", "",
				map[string]any{"variables": map[string]any{"region": tc.raw}})
			require.Equal(t, http.StatusOK, resp.StatusCode, "body=%s", resp.bodyString())
			out := decodeJSON(t, resp)
			assert.Equal(t, tc.expected, out["value"])
		})
	}

	t.Run("value not in enum still rejected", func(t *testing.T) {
		resp := doRequest(t, intSrv, http.MethodPost,
			"/rules/enum_float_coerce/evaluate", "",
			map[string]any{"variables": map[string]any{"region": "999"}})
		assert.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode)
		inner := decodeJSON(t, resp)["error"].(map[string]any)
		assert.Equal(t, "ENUM_VALUE_NOT_FOUND", inner["code"])
	})
}

// TestIntegrationAPI_RecordListBadFieldType covers a bug where a non-numeric
// value supplied for a declared float record-field was silently kept as-is
// and then failed deep in the aggregator with a confusing message. The
// coercion layer now rejects it up front with a field-anchored message.
func TestIntegrationAPI_RecordListBadFieldType(t *testing.T) {
	defer truncate(t)

	cfgSrv := newServer(t)
	intSrv := newIntegrationServer(t)

	defID := createDefinition(t, cfgSrv, "", "rl_bad_field", "RL Bad Field")
	createVariableFor(t, cfgSrv, defID, map[string]any{
		"key":      "expenses",
		"name":     "expenses",
		"type":     "record_list",
		"required": true,
		"fields": []map[string]any{
			{"key": "amount", "type": "float"},
			{"key": "status", "type": "string"},
		},
	})
	saveAndPublishDraft(t, cfgSrv, "", defID,
		simpleFormulaTree(`SUMIFS({expenses}, #.amount, #.status == "approved")`),
		nil)

	resp := doRequest(t, intSrv, http.MethodPost,
		"/rules/rl_bad_field/evaluate", "",
		map[string]any{"variables": map[string]any{
			"expenses": []map[string]any{
				{"amount": "not a number", "status": "approved"},
			},
		}})
	require.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode, "body=%s", resp.bodyString())
	inner := decodeJSON(t, resp)["error"].(map[string]any)
	assert.Equal(t, "TYPE_MISMATCH", inner["code"])
	msg, _ := inner["message"].(string)
	assert.Contains(t, msg, "record[0].amount")
}

// suppress unused import warning from fmt.
var _ = fmt.Sprintf
