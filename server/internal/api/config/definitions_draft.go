package config

import (
	"encoding/json"
	"errors"
	"net/http"

	"github.com/jackc/pgx/v5"

	"github.com/mekari/calculation-engine/server/internal/api"
	"github.com/mekari/calculation-engine/server/internal/db/gen"
	"github.com/mekari/calculation-engine/server/internal/domain"
	"github.com/mekari/calculation-engine/server/internal/validator"
)

// updateDraft handles PUT /definitions/{id}/draft.
// The request body carries only the ruleTree; the variable registry is loaded
// from the definition's own variables (via definition_id FK).
func (h *DefinitionsHandler) updateDraft(w http.ResponseWriter, r *http.Request) {
	defID, ok := parseUUIDParam(r, "id")
	if !ok {
		api.WriteNotFound(w, "definition not found")
		return
	}

	def, err := h.DB.Q.GetDefinitionByID(r.Context(), defID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			api.WriteNotFound(w, "definition not found")
			return
		}
		api.WriteInternal(w, err)
		return
	}

	var req UpdateDraftRequest
	if err := decodeDefJSON(r.Body, &req); err != nil {
		api.WriteBadJSON(w, "request body is not valid JSON")
		return
	}
	if len(req.RuleTree) == 0 || string(req.RuleTree) == "null" {
		api.WriteValidationFailed(w, []api.FieldError{{Path: "ruleTree", Code: "MISSING_FIELD", Message: "ruleTree is required"}})
		return
	}

	var rootNode domain.RuleNode
	if err := json.Unmarshal(req.RuleTree, &rootNode); err != nil {
		api.WriteValidationFailed(w, []api.FieldError{{Path: "ruleTree", Code: "INVALID_JSON", Message: "ruleTree is not valid JSON"}})
		return
	}

	// Load variable registry from this definition's own variables.
	varDefs, err := h.loadDefinitionVariables(r, def.ID)
	if err != nil {
		api.WriteInternal(w, err)
		return
	}
	registry := validator.BuildRegistry(varDefs)

	treeErrs := validator.ValidateRuleTree(&rootNode, registry)
	if len(treeErrs) > 0 {
		api.WriteValidationFailed(w, defValidatorToAPIErrors(treeErrs))
		return
	}

	referencedVars := validator.ExtractReferencedVars(&rootNode)

	// Two concurrent PUT /draft calls can both observe ErrNoRows from
	// GetDraftVersion and race to INSERT the row. The partial-unique-index on
	// (definition_id) WHERE status='draft' guarantees only one INSERT wins;
	// the loser comes back with 23505. We retry once: on conflict, re-read the
	// (now-existing) draft and UPDATE it instead. This converts the race into a
	// "last-write-wins" semantic — the same as two sequential PUTs.
	const maxAttempts = 2
	var draftVer gen.DefinitionVersion
	var saveErr error
	for attempt := 1; attempt <= maxAttempts; attempt++ {
		tx, err := h.DB.Pool.Begin(r.Context())
		if err != nil {
			api.WriteInternal(w, err)
			return
		}
		commit := false
		defer func(tx pgx.Tx, committed *bool) {
			if !*committed {
				_ = tx.Rollback(r.Context())
			}
		}(tx, &commit)
		qtx := h.DB.Q.WithTx(tx)

		var existing gen.DefinitionVersion
		existing, err = qtx.GetDraftVersion(r.Context(), def.ID)
		if errors.Is(err, pgx.ErrNoRows) {
			nextVer, err2 := qtx.GetNextVersionNumber(r.Context(), def.ID)
			if err2 != nil {
				api.WriteInternal(w, err2)
				return
			}
			draftVer, saveErr = qtx.CreateDraftVersion(r.Context(), gen.CreateDraftVersionParams{
				DefinitionID:   def.ID,
				Version:        nextVer,
				RuleTree:       req.RuleTree,
				ReferencedVars: referencedVars,
			})
			if saveErr != nil {
				if isUniqueViolation(saveErr) && attempt < maxAttempts {
					// Another writer beat us to creating the draft. Retry to
					// take the UPDATE path on the next iteration.
					continue
				}
				api.WriteInternal(w, saveErr)
				return
			}
		} else if err != nil {
			api.WriteInternal(w, err)
			return
		} else {
			draftVer, saveErr = qtx.UpdateDraftRuleTree(r.Context(), gen.UpdateDraftRuleTreeParams{
				ID:             existing.ID,
				RuleTree:       req.RuleTree,
				ReferencedVars: referencedVars,
			})
			if saveErr != nil {
				api.WriteInternal(w, saveErr)
				return
			}
		}

		if err := tx.Commit(r.Context()); err != nil {
			if isUniqueViolation(err) && attempt < maxAttempts {
				// Race lost on commit — retry as UPDATE.
				continue
			}
			api.WriteInternal(w, err)
			return
		}
		commit = true
		break
	}

	api.WriteJSON(w, http.StatusOK, versionToResponse(draftVer))
}
