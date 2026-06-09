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
)

// ─── helpers ──────────────────────────────────────────────────────────────────

func newIntegrationServer(t *testing.T) *httptest.Server {
	t.Helper()
	r := integration.NewRouter(testEnv.database)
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

// suppress unused import warning from fmt.
var _ = fmt.Sprintf
