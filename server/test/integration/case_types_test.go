//go:build integration

package integration_test

import (
	"net/http"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// case-types CRUD + the evaluate path's case-type resolution.

func TestCaseTypes_CRUD(t *testing.T) {
	truncate(t)
	srv := newServer(t)

	// Create.
	createBody := map[string]any{
		"key":  "premium",
		"name": "Premium Tier",
		"values": []map[string]any{
			{"varKey": "region", "valueType": "float", "value": 130.0},
			{"varKey": "tier", "valueType": "string", "value": "premium"},
		},
	}
	resp := doRequest(t, srv, http.MethodPost, "/case-types", "acme", createBody)
	require.Equal(t, http.StatusCreated, resp.StatusCode, "body=%s", string(resp.Body))
	createBodyJSON := decodeJSON(t, resp)
	id := createBodyJSON["id"].(string)
	assert.Equal(t, "premium", createBodyJSON["key"])
	assert.Equal(t, "Premium Tier", createBodyJSON["name"])
	vals := createBodyJSON["values"].([]any)
	require.Len(t, vals, 2)

	// Get.
	resp = doRequest(t, srv, http.MethodGet, "/case-types/"+id, "acme", nil)
	require.Equal(t, http.StatusOK, resp.StatusCode)
	getJSON := decodeJSON(t, resp)
	assert.Equal(t, id, getJSON["id"])

	// List.
	resp = doRequest(t, srv, http.MethodGet, "/case-types", "acme", nil)
	require.Equal(t, http.StatusOK, resp.StatusCode)
	listJSON := decodeJSON(t, resp)
	listVals := listJSON["caseTypes"].([]any)
	require.Len(t, listVals, 1)

	// Update.
	updateBody := map[string]any{
		"key":  "premium",
		"name": "Premium (renamed)",
		"values": []map[string]any{
			{"varKey": "region", "valueType": "float", "value": 140.0},
		},
	}
	resp = doRequest(t, srv, http.MethodPut, "/case-types/"+id, "acme", updateBody)
	require.Equal(t, http.StatusOK, resp.StatusCode, "body=%s", string(resp.Body))
	updJSON := decodeJSON(t, resp)
	assert.Equal(t, "Premium (renamed)", updJSON["name"])
	updVals := updJSON["values"].([]any)
	require.Len(t, updVals, 1, "values replaced wholesale")

	// Delete.
	resp = doRequest(t, srv, http.MethodDelete, "/case-types/"+id, "acme", nil)
	require.Equal(t, http.StatusNoContent, resp.StatusCode)

	// Re-get → 404.
	resp = doRequest(t, srv, http.MethodGet, "/case-types/"+id, "acme", nil)
	assert.Equal(t, http.StatusNotFound, resp.StatusCode)
}


func TestCaseTypes_DuplicateKey(t *testing.T) {
	truncate(t)
	srv := newServer(t)
	body := map[string]any{"key": "dup", "name": "Dup", "values": []map[string]any{}}

	resp := doRequest(t, srv, http.MethodPost, "/case-types", "acme", body)
	require.Equal(t, http.StatusCreated, resp.StatusCode)

	resp = doRequest(t, srv, http.MethodPost, "/case-types", "acme", body)
	assert.Equal(t, http.StatusConflict, resp.StatusCode)
	inner := decodeJSON(t, resp)["error"].(map[string]any)
	assert.Equal(t, "DUPLICATE_KEY", inner["code"])
}


// TestCaseTypes_AppliedDuringEvaluate confirms FR-9 / SPEC §10:
// case-type values fill the variable map; explicit payload variables override.
func TestCaseTypes_AppliedDuringEvaluate(t *testing.T) {
	truncate(t)
	cfgSrv := newServer(t)
	intSrv := newIntegrationServer(t)

	// 1. Create the rule definition and two float variables under it.
	defID := createDefinition(t, cfgSrv, "", "product", "Product")
	baseID := createVariableFor(t, cfgSrv, defID, map[string]any{
		"key": "base", "name": "Base", "type": "float", "required": true, "isEnum": false,
	})
	multID := createVariableFor(t, cfgSrv, defID, map[string]any{
		"key": "multiplier", "name": "Multiplier", "type": "float", "required": true, "isEnum": false,
	})

	// 2. Create a case type with base=10 and multiplier=2.
	ctBody := map[string]any{
		"key":  "scenario_a",
		"name": "Scenario A",
		"values": []map[string]any{
			{"varKey": "base", "valueType": "float", "value": 10.0},
			{"varKey": "multiplier", "valueType": "float", "value": 2.0},
		},
	}
	resp := doRequest(t, cfgSrv, http.MethodPost, "/case-types", "acme", ctBody)
	require.Equal(t, http.StatusCreated, resp.StatusCode, "create case-type body=%s", string(resp.Body))

	// 3. Save draft and publish: result = base * multiplier.
	draftBody := map[string]any{
		"ruleTree": map[string]any{
			"kind":    "formula",
			"formula": map[string]any{"expr": "{base} * {multiplier}"},
		},
	}
	resp = doRequest(t, cfgSrv, http.MethodPut, "/definitions/"+defID+"/draft", "", draftBody)
	require.Equal(t, http.StatusOK, resp.StatusCode, "put draft body=%s", string(resp.Body))

	resp = doRequest(t, cfgSrv, http.MethodPost, "/definitions/"+defID+"/publish", "", nil)
	require.Equal(t, http.StatusOK, resp.StatusCode, "publish body=%s", string(resp.Body))

	_ = []string{baseID, multID} // variables are scoped to the definition

	// 4. Evaluate with caseType, no explicit variables — expect 10 * 2 = 20.
	evalBody := map[string]any{
		"caseType":  "scenario_a",
		"variables": map[string]any{},
	}
	resp = doRequest(t, intSrv, http.MethodPost, "/rules/product/evaluate", "acme", evalBody)
	require.Equal(t, http.StatusOK, resp.StatusCode, "evaluate (case-type only) body=%s", string(resp.Body))
	out := decodeJSON(t, resp)
	assert.Equal(t, "20.00", out["value"])

	// 5. Evaluate with caseType + override multiplier — explicit wins (precedence FR-9).
	evalBody = map[string]any{
		"caseType":  "scenario_a",
		"variables": map[string]any{"multiplier": 3.0},
	}
	resp = doRequest(t, intSrv, http.MethodPost, "/rules/product/evaluate", "acme", evalBody)
	require.Equal(t, http.StatusOK, resp.StatusCode, "evaluate (override) body=%s", string(resp.Body))
	out = decodeJSON(t, resp)
	assert.Equal(t, "30.00", out["value"])

	// 6. Unknown case type → 422.
	evalBody = map[string]any{
		"caseType":  "nope",
		"variables": map[string]any{"base": 1.0, "multiplier": 1.0},
	}
	resp = doRequest(t, intSrv, http.MethodPost, "/rules/product/evaluate", "acme", evalBody)
	assert.Equal(t, http.StatusUnprocessableEntity, resp.StatusCode)
	inner := decodeJSON(t, resp)["error"].(map[string]any)
	assert.Equal(t, "UNKNOWN_CASE_TYPE", inner["code"])
}
