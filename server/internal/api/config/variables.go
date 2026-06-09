// Package config implements the Configuration API HTTP surface — the internal
// endpoints used by the Next.js authoring client.
//
// Variables are scoped to a definition: every variable belongs to exactly
// one definition_id. The routes are nested under /definitions/{definitionId}/variables.
package config

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/mekari/calculation-engine/server/internal/api"
	"github.com/mekari/calculation-engine/server/internal/db"
	"github.com/mekari/calculation-engine/server/internal/db/gen"
	"github.com/mekari/calculation-engine/server/internal/domain"
	"github.com/mekari/calculation-engine/server/internal/validator"
)

// VariablesHandler holds the per-handler dependencies.
type VariablesHandler struct {
	DB *db.DB
}

// NewVariablesHandler constructs a handler.
func NewVariablesHandler(database *db.DB) *VariablesHandler {
	return &VariablesHandler{DB: database}
}

// VariableResponse is the wire shape returned by GET/POST/PUT.
type VariableResponse struct {
	ID          string           `json:"id"`
	Key         string           `json:"key"`
	Name        string           `json:"name"`
	Description string           `json:"description"`
	Type        domain.VarType   `json:"type"`
	Required    bool             `json:"required"`
	Default     json.RawMessage  `json:"default"`
	IsEnum      bool             `json:"isEnum"`
	Options     []OptionResponse `json:"options"`
	Elements    []string         `json:"elements"`
	// Fields is populated only for record_list variables — empty otherwise.
	// The Evaluate tab uses it to drive the per-cell input row + numeric
	// coercion of float fields before POST /evaluate-preview.
	Fields    []FieldResponse `json:"fields"`
	CreatedAt string          `json:"createdAt"`
}

// OptionResponse mirrors validator.OptionDTO on the wire.
type OptionResponse struct {
	Key   string          `json:"key"`
	Value json.RawMessage `json:"value"`
}

// FieldResponse mirrors validator.FieldDTO / domain.RecordField on the wire.
type FieldResponse struct {
	Key  string         `json:"key"`
	Type domain.VarType `json:"type"`
}

// ListVariablesResponse is the wrapper for GET /definitions/{defId}/variables.
type ListVariablesResponse struct {
	Variables []VariableResponse `json:"variables"`
}

// Mount registers the /definitions/{definitionId}/variables routes on the given router.
// The router already has /definitions/{id} routes; we nest variables beneath.
func (h *VariablesHandler) Mount(r chi.Router) {
	r.Post("/definitions/{definitionId}/variables", h.create)
	r.Get("/definitions/{definitionId}/variables", h.list)
	r.Get("/definitions/{definitionId}/variables/{varId}", h.get)
	r.Put("/definitions/{definitionId}/variables/{varId}", h.update)
	r.Delete("/definitions/{definitionId}/variables/{varId}", h.delete)
}

// ─── create ─────────────────────────────────────────────────────────────────

func (h *VariablesHandler) create(w http.ResponseWriter, r *http.Request) {
	defID, ok := parseUUIDParam(r, "definitionId")
	if !ok {
		api.WriteNotFound(w, "definition not found")
		return
	}

	// Verify definition exists.
	if _, err := h.DB.Q.GetDefinitionByID(r.Context(), defID); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			api.WriteNotFound(w, "definition not found")
			return
		}
		api.WriteInternal(w, err)
		return
	}

	req, fieldErrs, ok := decodeCreate(r.Body)
	if !ok {
		api.WriteBadJSON(w, "request body is not valid JSON")
		return
	}
	if len(fieldErrs) == 0 {
		fieldErrs = validator.ValidateCreate(req)
	}
	if len(fieldErrs) > 0 {
		api.WriteValidationFailed(w, toAPIFieldErrors(fieldErrs))
		return
	}

	defJSON, err := defaultToJSON(req.Default, req.DefaultPresent)
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	tx, err := h.DB.Pool.Begin(r.Context())
	if err != nil {
		api.WriteInternal(w, err)
		return
	}
	defer func() { _ = tx.Rollback(r.Context()) }()

	elemJSON, err := elementsToJSON(req.Type, req.Elements)
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	qtx := h.DB.Q.WithTx(tx)
	row, err := qtx.CreateVariable(r.Context(), gen.CreateVariableParams{
		DefinitionID:  defID,
		Key:           req.Key,
		Name:          req.Name,
		ValueType:     string(req.Type),
		Required:      req.Required,
		DefaultValue:  defJSON,
		IsEnum:        req.IsEnum,
		Description:   req.Description,
		ElementValues: elemJSON,
	})
	if err != nil {
		if isUniqueViolation(err) {
			api.WriteConflict(w, api.CodeDuplicateKey, "variable with this key already exists in this definition")
			return
		}
		api.WriteInternal(w, err)
		return
	}

	for i, opt := range req.Options {
		valJSON, err := json.Marshal(opt.Value)
		if err != nil {
			api.WriteInternal(w, err)
			return
		}
		if err := qtx.InsertVariableOption(r.Context(), gen.InsertVariableOptionParams{
			VariableID:  row.ID,
			OptionKey:   opt.Key,
			OptionValue: valJSON,
			SortOrder:   int32(i),
		}); err != nil {
			api.WriteInternal(w, err)
			return
		}
	}

	for i, f := range req.Fields {
		if err := qtx.InsertRecordField(r.Context(), gen.InsertRecordFieldParams{
			VariableID: row.ID,
			FieldKey:   f.Key,
			FieldType:  string(f.Type),
			SortOrder:  int32(i),
		}); err != nil {
			api.WriteInternal(w, err)
			return
		}
	}

	if err := tx.Commit(r.Context()); err != nil {
		if isUniqueViolation(err) {
			api.WriteConflict(w, api.CodeDuplicateKey, "variable with this key already exists in this definition")
			return
		}
		api.WriteInternal(w, err)
		return
	}

	resp, err := buildVarResponseFromCreate(row, optionsFromDTO(req.Options))
	if err != nil {
		api.WriteInternal(w, err)
		return
	}
	resp.Fields = fieldsFromDTO(req.Fields)
	api.WriteJSON(w, http.StatusCreated, resp)
}

// fieldsFromDTO converts validator's []FieldDTO into the wire []FieldResponse.
func fieldsFromDTO(in []validator.FieldDTO) []FieldResponse {
	out := make([]FieldResponse, len(in))
	for i, f := range in {
		out[i] = FieldResponse{Key: f.Key, Type: f.Type}
	}
	return out
}

// ─── decoding helpers ───────────────────────────────────────────────────────

func decodeCreate(body io.Reader) (*CreateRequest, []validator.FieldError, bool) {
	raw, err := io.ReadAll(body)
	if err != nil {
		return nil, nil, false
	}
	if len(raw) == 0 {
		return nil, []validator.FieldError{{Path: "", Code: validator.CodeInvalidJSON, Message: "request body is empty"}}, true
	}

	var rawMap map[string]json.RawMessage
	if err := json.Unmarshal(raw, &rawMap); err != nil {
		return nil, nil, false
	}

	out := &CreateRequest{}
	if err := json.Unmarshal(raw, out); err != nil {
		return nil, nil, false
	}

	if rawDef, present := rawMap["default"]; present {
		out.DefaultPresent = true
		_ = rawDef
	}

	return out, nil, true
}

func decodeUpdate(body io.Reader) (*UpdateRequest, []validator.FieldError, bool) {
	raw, err := io.ReadAll(body)
	if err != nil {
		return nil, nil, false
	}
	if len(raw) == 0 {
		return nil, []validator.FieldError{{Path: "", Code: validator.CodeInvalidJSON, Message: "request body is empty"}}, true
	}
	var rawMap map[string]json.RawMessage
	if err := json.Unmarshal(raw, &rawMap); err != nil {
		return nil, nil, false
	}
	out := &UpdateRequest{}
	if err := json.Unmarshal(raw, out); err != nil {
		return nil, nil, false
	}
	if _, present := rawMap["default"]; present {
		out.DefaultPresent = true
	}
	if _, present := rawMap["key"]; present {
		out.KeyPresent = true
	}
	if _, present := rawMap["type"]; present {
		out.TypePresent = true
	}
	return out, nil, true
}

// CreateRequest aliases the validator's create DTO.
type CreateRequest = validator.CreateRequest

// UpdateRequest aliases the validator's update DTO.
type UpdateRequest = validator.UpdateRequest

// isUniqueViolation reports whether err is a Postgres 23505 (duplicate key).
func isUniqueViolation(err error) bool {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		return pgErr.Code == "23505"
	}
	return false
}

// toAPIFieldErrors converts validator field errors into the shared API shape.
func toAPIFieldErrors(in []validator.FieldError) []api.FieldError {
	if len(in) == 0 {
		return nil
	}
	out := make([]api.FieldError, len(in))
	for i, e := range in {
		out[i] = api.FieldError{Path: e.Path, Code: e.Code, Message: e.Message}
	}
	return out
}
