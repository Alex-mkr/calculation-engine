package config

// definitions.go — Configuration API handlers for definitions and draft versions.
//
// Endpoints (§14.1):
//   POST   /v1/definitions                      create
//   GET    /v1/definitions                      list all definitions
//   GET    /v1/definitions/{id}                 get + draft version
//   PUT    /v1/definitions/{id}/draft           update draft rule tree
//   POST   /v1/definitions/{id}/validate        validate tree without saving
//   POST   /v1/definitions/{id}/publish         validate + publish → immutable version
//
// Domain rules enforced here:
//   - Published versions are never updated (PublishDraftVersion changes status only).
//   - Variable registry is loaded via ListVariablesByDefinitionWithOptions.
//   - The definition_variable join table is gone; variables carry definition_id FK.

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"regexp"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/mekari/calculation-engine/server/internal/api"
	"github.com/mekari/calculation-engine/server/internal/db"
	"github.com/mekari/calculation-engine/server/internal/db/gen"
	"github.com/mekari/calculation-engine/server/internal/domain"
	"github.com/mekari/calculation-engine/server/internal/validator"
)

// defKeyRegex validates a definition key: snake_case, max 63 chars.
var defKeyRegex = regexp.MustCompile(`^[a-z][a-z0-9_]{0,62}$`)

// ─── DTOs ─────────────────────────────────────────────────────────────────────

// CreateDefinitionRequest is the wire-level shape for POST /v1/definitions.
type CreateDefinitionRequest struct {
	Key         string `json:"key"`
	Name        string `json:"name"`
	Description string `json:"description"`
	CompanyID   string `json:"companyId"`
}

// UpdateDraftRequest is the wire-level shape for PUT /v1/definitions/{id}/draft.
// The rule tree is validated against the definition's own variables (loaded from DB).
type UpdateDraftRequest struct {
	RuleTree json.RawMessage `json:"ruleTree"`
}

// ValidateRequest is the wire-level shape for POST /v1/definitions/{id}/validate.
type ValidateRequest struct {
	RuleTree json.RawMessage `json:"ruleTree"`
}

// ─── Response types ───────────────────────────────────────────────────────────

// DefinitionResponse is the top-level response for GET /definitions/{id} and
// POST /definitions.
type DefinitionResponse struct {
	ID          string            `json:"id"`
	Key         string            `json:"key"`
	Name        string            `json:"name"`
	Description string            `json:"description"`
	CompanyID   string            `json:"companyId"`
	CreatedAt   string            `json:"createdAt"`
	Draft       *VersionResponse  `json:"draft"`
	Versions    []VersionResponse `json:"versions"`
}

// DefinitionSummary is used in the list endpoint.
type DefinitionSummary struct {
	ID          string `json:"id"`
	Key         string `json:"key"`
	Name        string `json:"name"`
	Description string `json:"description"`
	CompanyID   string `json:"companyId"`
	CreatedAt   string `json:"createdAt"`
}

// VersionResponse represents one definition_version row.
type VersionResponse struct {
	ID             string          `json:"id"`
	Version        int32           `json:"version"`
	Status         string          `json:"status"`
	RuleTree       json.RawMessage `json:"ruleTree"`
	ReferencedVars []string        `json:"referencedVars"`
	CreatedAt      string          `json:"createdAt"`
}

// ValidateResponse is the response for POST /definitions/{id}/validate.
type ValidateResponse struct {
	Valid  bool             `json:"valid"`
	Errors []api.FieldError `json:"errors,omitempty"`
}

// DefinitionsListResponse wraps the list response.
type DefinitionsListResponse struct {
	Definitions []DefinitionSummary `json:"definitions"`
}

// ─── Handler ──────────────────────────────────────────────────────────────────

// DefinitionsHandler handles the definition CRUD surface.
type DefinitionsHandler struct {
	DB *db.DB
}

// NewDefinitionsHandler constructs a handler.
func NewDefinitionsHandler(database *db.DB) *DefinitionsHandler {
	return &DefinitionsHandler{DB: database}
}

// Mount registers all definition routes (and the nested variables routes).
func (h *DefinitionsHandler) Mount(r chi.Router) {
	r.Post("/definitions", h.create)
	r.Get("/definitions", h.list)
	r.Get("/definitions/{id}", h.get)
	r.Put("/definitions/{id}", h.updateInfo)
	r.Delete("/definitions/{id}", h.deleteDefinition)
	r.Put("/definitions/{id}/draft", h.updateDraft)
	r.Post("/definitions/{id}/validate", h.validateTree)
	r.Post("/definitions/{id}/publish", h.publish)
	r.Post("/definitions/{id}/evaluate-preview", h.evaluatePreview)

	// Variables nested under their definition.
	NewVariablesHandler(h.DB).Mount(r)
}

// ─── create ───────────────────────────────────────────────────────────────────

func (h *DefinitionsHandler) create(w http.ResponseWriter, r *http.Request) {
	var req CreateDefinitionRequest
	if err := decodeDefJSON(r.Body, &req); err != nil {
		api.WriteBadJSON(w, "request body is not valid JSON")
		return
	}

	var fieldErrs []api.FieldError
	if req.Key == "" {
		fieldErrs = append(fieldErrs, api.FieldError{
			Path:    "key",
			Code:    "MISSING_FIELD",
			Message: "Key is required. Use snake_case: lowercase letters, digits, and underscores, starting with a letter (e.g. \"vehicle_premium\").",
		})
	} else if !defKeyRegex.MatchString(req.Key) {
		fieldErrs = append(fieldErrs, api.FieldError{
			Path:    "key",
			Code:    "INVALID_KEY",
			Message: fmt.Sprintf("Key %q is invalid. Use snake_case: lowercase letters, digits, and underscores, starting with a letter (e.g. \"vehicle_premium\"). Max 63 characters.", req.Key),
		})
	}
	if strings.TrimSpace(req.Name) == "" {
		fieldErrs = append(fieldErrs, api.FieldError{
			Path:    "name",
			Code:    "MISSING_FIELD",
			Message: "Name is required (1–200 characters).",
		})
	}
	if len([]rune(req.Description)) > 2000 {
		fieldErrs = append(fieldErrs, api.FieldError{
			Path:    "description",
			Code:    "INVALID_VALUE",
			Message: fmt.Sprintf("Description is %d characters; maximum is 2000.", len([]rune(req.Description))),
		})
	}
	if len([]rune(req.CompanyID)) > 200 {
		fieldErrs = append(fieldErrs, api.FieldError{
			Path:    "companyId",
			Code:    "INVALID_VALUE",
			Message: fmt.Sprintf("companyId is %d characters; maximum is 200.", len([]rune(req.CompanyID))),
		})
	}
	// Reject control characters in companyId (printable text only).
	for _, r := range req.CompanyID {
		if r < 32 && r != '\t' {
			fieldErrs = append(fieldErrs, api.FieldError{
				Path:    "companyId",
				Code:    "INVALID_VALUE",
				Message: "companyId must contain only printable text characters.",
			})
			break
		}
	}
	if len(fieldErrs) > 0 {
		api.WriteValidationFailed(w, fieldErrs)
		return
	}

	def, err := h.DB.Q.CreateDefinition(r.Context(), gen.CreateDefinitionParams{
		Key:         req.Key,
		Name:        req.Name,
		Description: req.Description,
		CompanyID:   req.CompanyID,
	})
	if err != nil {
		if isUniqueViolation(err) {
			api.WriteConflict(w, api.CodeDuplicateKey, fmt.Sprintf("A definition with key %q already exists. Choose a different key.", req.Key))
			return
		}
		api.WriteInternal(w, err)
		return
	}

	api.WriteJSON(w, http.StatusCreated, DefinitionResponse{
		ID:          uuidString(def.ID),
		Key:         def.Key,
		Name:        def.Name,
		Description: def.Description,
		CompanyID:   def.CompanyID,
		CreatedAt:   createdAtString(def.CreatedAt),
		Draft:       nil,
		Versions:    []VersionResponse{},
	})
}

// ─── list ─────────────────────────────────────────────────────────────────────

func (h *DefinitionsHandler) list(w http.ResponseWriter, r *http.Request) {
	defs, err := h.DB.Q.ListDefinitions(r.Context())
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	summaries := make([]DefinitionSummary, len(defs))
	for i, d := range defs {
		summaries[i] = DefinitionSummary{
			ID:          uuidString(d.ID),
			Key:         d.Key,
			Name:        d.Name,
			Description: d.Description,
			CompanyID:   d.CompanyID,
			CreatedAt:   createdAtString(d.CreatedAt),
		}
	}
	api.WriteJSON(w, http.StatusOK, DefinitionsListResponse{Definitions: summaries})
}

// ─── get ──────────────────────────────────────────────────────────────────────

func (h *DefinitionsHandler) get(w http.ResponseWriter, r *http.Request) {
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

	versions, err := h.DB.Q.ListVersionsByDefinition(r.Context(), def.ID)
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	var draft *VersionResponse
	versionResponses := make([]VersionResponse, 0, len(versions))
	for _, v := range versions {
		vr := versionToResponse(v)
		if v.Status == "draft" {
			vr2 := vr
			draft = &vr2
		}
		versionResponses = append(versionResponses, vr)
	}

	api.WriteJSON(w, http.StatusOK, DefinitionResponse{
		ID:          uuidString(def.ID),
		Key:         def.Key,
		Name:        def.Name,
		Description: def.Description,
		CompanyID:   def.CompanyID,
		CreatedAt:   createdAtString(def.CreatedAt),
		Draft:       draft,
		Versions:    versionResponses,
	})
}

// ─── shared helpers ──────────────────────────────────────────────────────────

// loadDefinitionVariables loads a definition's variables and builds a registry.
func (h *DefinitionsHandler) loadDefinitionVariables(r *http.Request, defID pgtype.UUID) ([]domain.VariableDef, error) {
	rows, err := h.DB.Q.ListVariablesByDefinitionWithOptions(r.Context(), defID)
	if err != nil {
		return nil, err
	}
	return rowsToVariableDefsFromOptions(rows), nil
}

// rowsToVariableDefsFromOptions converts ListVariablesByDefinitionWithOptionsRow slice to domain.VariableDef.
func rowsToVariableDefsFromOptions(rows []gen.ListVariablesByDefinitionWithOptionsRow) []domain.VariableDef {
	if len(rows) == 0 {
		return nil
	}
	var result []domain.VariableDef
	var cur *domain.VariableDef

	for _, row := range rows {
		idStr := uuidString(row.ID)
		if cur == nil || cur.ID != idStr {
			if cur != nil {
				result = append(result, *cur)
			}
			var def any
			if len(row.DefaultValue) > 0 && string(row.DefaultValue) != "null" {
				_ = json.Unmarshal(row.DefaultValue, &def)
			}
			var elements []string
			if len(row.ElementValues) > 0 && string(row.ElementValues) != "null" {
				_ = json.Unmarshal(row.ElementValues, &elements)
			}
			vd := domain.VariableDef{
				ID:             idStr,
				DefinitionID:   uuidString(row.DefinitionID),
				Key:            row.Key,
				Name:           row.Name,
				Description:    row.Description,
				Type:           domain.VarType(row.ValueType),
				Required:       row.Required,
				Default:        def,
				DefaultPresent: len(row.DefaultValue) > 0,
				IsEnum:         row.IsEnum,
				Elements:       elements,
			}
			cur = &vd
		}
		if row.OptionKey.Valid {
			var optVal any
			_ = json.Unmarshal(row.OptionValue, &optVal)
			cur.Options = append(cur.Options, domain.EnumOption{
				Key:   row.OptionKey.String,
				Value: optVal,
			})
		}
	}
	if cur != nil {
		result = append(result, *cur)
	}
	return result
}

// versionToResponse converts a DefinitionVersion DB row to the wire response.
func versionToResponse(v gen.DefinitionVersion) VersionResponse {
	ruleTree := json.RawMessage(v.RuleTree)
	if len(ruleTree) == 0 {
		ruleTree = json.RawMessage("{}")
	}
	refs := v.ReferencedVars
	if refs == nil {
		refs = []string{}
	}
	return VersionResponse{
		ID:             uuidString(v.ID),
		Version:        v.Version,
		Status:         v.Status,
		RuleTree:       ruleTree,
		ReferencedVars: refs,
		CreatedAt:      createdAtString(v.CreatedAt),
	}
}

// defValidatorToAPIErrors converts validator.FieldError → api.FieldError.
func defValidatorToAPIErrors(errs []validator.FieldError) []api.FieldError {
	out := make([]api.FieldError, len(errs))
	for i, e := range errs {
		out[i] = api.FieldError{Path: e.Path, Code: e.Code, Message: e.Message}
	}
	return out
}

// createdAtString formats a pgtype.Timestamptz as an RFC3339 string.
func createdAtString(ts pgtype.Timestamptz) string {
	if !ts.Valid {
		return ""
	}
	return ts.Time.UTC().Format("2006-01-02T15:04:05.000000Z")
}

// parseUUIDParam reads the named URL param as a UUID.
func parseUUIDParam(r *http.Request, name string) (pgtype.UUID, bool) {
	raw := chi.URLParam(r, name)
	var u pgtype.UUID
	if err := u.Scan(raw); err != nil {
		return u, false
	}
	if !u.Valid {
		return u, false
	}
	return u, true
}

// uuidString converts a pgtype.UUID to its standard hyphenated hex string.
func uuidString(u pgtype.UUID) string {
	if !u.Valid {
		return ""
	}
	b := u.Bytes
	const hex = "0123456789abcdef"
	out := make([]byte, 36)
	idx := 0
	for i, x := range b {
		if i == 4 || i == 6 || i == 8 || i == 10 {
			out[idx] = '-'
			idx++
		}
		out[idx] = hex[x>>4]
		out[idx+1] = hex[x&0x0f]
		idx += 2
	}
	return string(out)
}

// decodeDefJSON decodes JSON from a reader into v.
func decodeDefJSON(body io.Reader, v any) error {
	return json.NewDecoder(body).Decode(v)
}

// defItoa converts an int to its decimal string representation.
func defItoa(n int) string {
	if n == 0 {
		return "0"
	}
	buf := make([]byte, 0, 10)
	neg := n < 0
	if neg {
		n = -n
	}
	for n > 0 {
		buf = append([]byte{byte('0' + n%10)}, buf...)
		n /= 10
	}
	if neg {
		return "-" + string(buf)
	}
	return string(buf)
}

// suppress unused import
var _ = defItoa
