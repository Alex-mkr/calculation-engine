package config

// definitions.go — Configuration API handlers for definitions and draft versions.
//
// Endpoints (§14.1):
//   POST   /v1/definitions                      create
//   GET    /v1/definitions                      list (all definitions for company)
//   GET    /v1/definitions/{id}                 get + draft version
//   PUT    /v1/definitions/{id}/draft           update draft rule tree
//   POST   /v1/definitions/{id}/validate        validate tree without saving
//   POST   /v1/definitions/{id}/publish         validate + publish → immutable version
//
// Domain rules enforced here:
//   - company_id comes from context (tenancy.CompanyIDFrom) — never from body.
//   - Published versions are never updated (PublishDraftVersion changes status only;
//     handler refuses any PUT on a published version).
//   - Variable registry is always looked up from the DB (ListVariablesForVersion)
//     before validating the rule tree.
//   - Variables listed in the request body are validated to exist in the company's
//     variable table before being linked to the draft.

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
	"github.com/mekari/calculation-engine/server/internal/tenancy"
	"github.com/mekari/calculation-engine/server/internal/validator"
)

// defKeyRegex is the same pattern as validator.keyRegex — duplicated here to
// keep api/config independent from the validator's unexported symbol.
var defKeyRegex = regexp.MustCompile(`^[a-z][a-z0-9_]{0,62}$`)

// ─── DTOs ─────────────────────────────────────────────────────────────────────

// CreateDefinitionRequest is the wire-level shape for POST /v1/definitions.
type CreateDefinitionRequest struct {
	Key  string `json:"key"`
	Name string `json:"name"`
}

// UpdateDraftRequest is the wire-level shape for PUT /v1/definitions/{id}/draft.
// It carries the full new rule tree and the list of variable IDs that the tree references.
// Variable IDs are UUID strings. The handler verifies they all belong to the caller's company.
type UpdateDraftRequest struct {
	RuleTree    json.RawMessage `json:"ruleTree"`
	VariableIDs []string        `json:"variableIds"`
}

// ValidateRequest is the wire-level shape for POST /v1/definitions/{id}/validate.
// Same shape as UpdateDraftRequest — validate-only, no writes.
type ValidateRequest struct {
	RuleTree    json.RawMessage `json:"ruleTree"`
	VariableIDs []string        `json:"variableIds"`
}

// ─── Response types ───────────────────────────────────────────────────────────

// DefinitionResponse is the top-level response for GET /definitions/{id} and
// POST /definitions.
type DefinitionResponse struct {
	ID        string            `json:"id"`
	Key       string            `json:"key"`
	Name      string            `json:"name"`
	CreatedAt string            `json:"createdAt"`
	Draft     *VersionResponse  `json:"draft"`
	Versions  []VersionResponse `json:"versions"`
}

// DefinitionSummary is used in the list endpoint.
type DefinitionSummary struct {
	ID        string `json:"id"`
	Key       string `json:"key"`
	Name      string `json:"name"`
	CreatedAt string `json:"createdAt"`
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

// Mount registers the /definitions routes on the given router.
func (h *DefinitionsHandler) Mount(r chi.Router) {
	r.Post("/definitions", h.create)
	r.Get("/definitions", h.list)
	r.Get("/definitions/{id}", h.get)
	r.Put("/definitions/{id}/draft", h.updateDraft)
	r.Post("/definitions/{id}/validate", h.validateTree)
	r.Post("/definitions/{id}/publish", h.publish)
}

// ─── create ───────────────────────────────────────────────────────────────────

func (h *DefinitionsHandler) create(w http.ResponseWriter, r *http.Request) {
	companyID, err := tenancy.CompanyIDFrom(r.Context())
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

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
	if len(fieldErrs) > 0 {
		api.WriteValidationFailed(w, fieldErrs)
		return
	}

	def, err := h.DB.Q.CreateDefinition(r.Context(), gen.CreateDefinitionParams{
		CompanyID: companyID,
		Key:       req.Key,
		Name:      req.Name,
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
		ID:        uuidString(def.ID),
		Key:       def.Key,
		Name:      def.Name,
		CreatedAt: createdAtString(def.CreatedAt),
		Draft:     nil,
		Versions:  []VersionResponse{},
	})
}

// ─── list ─────────────────────────────────────────────────────────────────────

func (h *DefinitionsHandler) list(w http.ResponseWriter, r *http.Request) {
	companyID, err := tenancy.CompanyIDFrom(r.Context())
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	defs, err := h.DB.Q.ListDefinitionsByCompany(r.Context(), companyID)
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	summaries := make([]DefinitionSummary, len(defs))
	for i, d := range defs {
		summaries[i] = DefinitionSummary{
			ID:        uuidString(d.ID),
			Key:       d.Key,
			Name:      d.Name,
			CreatedAt: createdAtString(d.CreatedAt),
		}
	}
	api.WriteJSON(w, http.StatusOK, DefinitionsListResponse{Definitions: summaries})
}

// ─── get ──────────────────────────────────────────────────────────────────────

func (h *DefinitionsHandler) get(w http.ResponseWriter, r *http.Request) {
	companyID, err := tenancy.CompanyIDFrom(r.Context())
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	defID, ok := parseUUIDParam(r, "id")
	if !ok {
		api.WriteNotFound(w, "definition not found")
		return
	}

	def, err := h.DB.Q.GetDefinitionByID(r.Context(), gen.GetDefinitionByIDParams{
		ID:        defID,
		CompanyID: companyID,
	})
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
		ID:        uuidString(def.ID),
		Key:       def.Key,
		Name:      def.Name,
		CreatedAt: createdAtString(def.CreatedAt),
		Draft:     draft,
		Versions:  versionResponses,
	})
}

// ─── updateDraft ──────────────────────────────────────────────────────────────

func (h *DefinitionsHandler) updateDraft(w http.ResponseWriter, r *http.Request) {
	companyID, err := tenancy.CompanyIDFrom(r.Context())
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	defID, ok := parseUUIDParam(r, "id")
	if !ok {
		api.WriteNotFound(w, "definition not found")
		return
	}

	def, err := h.DB.Q.GetDefinitionByID(r.Context(), gen.GetDefinitionByIDParams{
		ID:        defID,
		CompanyID: companyID,
	})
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

	varDefs, fieldErrs := h.resolveVariables(r, companyID, req.VariableIDs)
	if len(fieldErrs) > 0 {
		api.WriteValidationFailed(w, fieldErrs)
		return
	}
	registry := validator.BuildRegistry(varDefs)

	treeErrs := validator.ValidateRuleTree(&rootNode, registry)
	if len(treeErrs) > 0 {
		api.WriteValidationFailed(w, defValidatorToAPIErrors(treeErrs))
		return
	}

	referencedVars := validator.ExtractReferencedVars(&rootNode)

	tx, err := h.DB.Pool.Begin(r.Context())
	if err != nil {
		api.WriteInternal(w, err)
		return
	}
	defer func() { _ = tx.Rollback(r.Context()) }()
	qtx := h.DB.Q.WithTx(tx)

	draftVer, err := qtx.GetDraftVersion(r.Context(), def.ID)
	if errors.Is(err, pgx.ErrNoRows) {
		nextVer, err2 := qtx.GetNextVersionNumber(r.Context(), def.ID)
		if err2 != nil {
			api.WriteInternal(w, err2)
			return
		}
		draftVer, err = qtx.CreateDraftVersion(r.Context(), gen.CreateDraftVersionParams{
			DefinitionID:   def.ID,
			Version:        nextVer,
			RuleTree:       req.RuleTree,
			ReferencedVars: referencedVars,
		})
		if err != nil {
			api.WriteInternal(w, err)
			return
		}
	} else if err != nil {
		api.WriteInternal(w, err)
		return
	} else {
		draftVer, err = qtx.UpdateDraftRuleTree(r.Context(), gen.UpdateDraftRuleTreeParams{
			ID:             draftVer.ID,
			RuleTree:       req.RuleTree,
			ReferencedVars: referencedVars,
		})
		if err != nil {
			api.WriteInternal(w, err)
			return
		}
	}

	if err := qtx.DeleteDefinitionVariables(r.Context(), draftVer.ID); err != nil {
		api.WriteInternal(w, err)
		return
	}
	for _, vd := range varDefs {
		varUUID, ok2 := scanUUID(vd.ID)
		if !ok2 {
			// This should never happen — the ID was stored in the DB on creation.
			api.WriteInternal(w, errors.New("invalid UUID stored for variable: "+vd.ID))
			return
		}
		if err := qtx.InsertDefinitionVariable(r.Context(), gen.InsertDefinitionVariableParams{
			VersionID:  draftVer.ID,
			VariableID: varUUID,
		}); err != nil {
			api.WriteInternal(w, err)
			return
		}
	}

	if err := tx.Commit(r.Context()); err != nil {
		api.WriteInternal(w, err)
		return
	}

	api.WriteJSON(w, http.StatusOK, versionToResponse(draftVer))
}

// ─── validateTree ─────────────────────────────────────────────────────────────

func (h *DefinitionsHandler) validateTree(w http.ResponseWriter, r *http.Request) {
	companyID, err := tenancy.CompanyIDFrom(r.Context())
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	defID, ok := parseUUIDParam(r, "id")
	if !ok {
		api.WriteNotFound(w, "definition not found")
		return
	}

	if _, err := h.DB.Q.GetDefinitionByID(r.Context(), gen.GetDefinitionByIDParams{
		ID:        defID,
		CompanyID: companyID,
	}); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			api.WriteNotFound(w, "definition not found")
			return
		}
		api.WriteInternal(w, err)
		return
	}

	var req ValidateRequest
	if err := decodeDefJSON(r.Body, &req); err != nil {
		api.WriteBadJSON(w, "request body is not valid JSON")
		return
	}
	if len(req.RuleTree) == 0 || string(req.RuleTree) == "null" {
		api.WriteJSON(w, http.StatusOK, ValidateResponse{
			Valid:  false,
			Errors: []api.FieldError{{Path: "ruleTree", Code: "MISSING_FIELD", Message: "ruleTree is required"}},
		})
		return
	}

	var rootNode domain.RuleNode
	if err := json.Unmarshal(req.RuleTree, &rootNode); err != nil {
		api.WriteJSON(w, http.StatusOK, ValidateResponse{
			Valid:  false,
			Errors: []api.FieldError{{Path: "ruleTree", Code: "INVALID_JSON", Message: "ruleTree is not valid JSON"}},
		})
		return
	}

	varDefs, fieldErrs := h.resolveVariables(r, companyID, req.VariableIDs)
	if len(fieldErrs) > 0 {
		api.WriteJSON(w, http.StatusOK, ValidateResponse{Valid: false, Errors: fieldErrs})
		return
	}
	registry := validator.BuildRegistry(varDefs)

	treeErrs := validator.ValidateRuleTree(&rootNode, registry)
	if len(treeErrs) > 0 {
		api.WriteJSON(w, http.StatusOK, ValidateResponse{
			Valid:  false,
			Errors: defValidatorToAPIErrors(treeErrs),
		})
		return
	}

	api.WriteJSON(w, http.StatusOK, ValidateResponse{Valid: true})
}

// ─── publish ──────────────────────────────────────────────────────────────────

func (h *DefinitionsHandler) publish(w http.ResponseWriter, r *http.Request) {
	companyID, err := tenancy.CompanyIDFrom(r.Context())
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	defID, ok := parseUUIDParam(r, "id")
	if !ok {
		api.WriteNotFound(w, "definition not found")
		return
	}

	def, err := h.DB.Q.GetDefinitionByID(r.Context(), gen.GetDefinitionByIDParams{
		ID:        defID,
		CompanyID: companyID,
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			api.WriteNotFound(w, "definition not found")
			return
		}
		api.WriteInternal(w, err)
		return
	}

	draft, err := h.DB.Q.GetDraftVersion(r.Context(), def.ID)
	if errors.Is(err, pgx.ErrNoRows) {
		api.WriteError(w, http.StatusConflict, "NO_DRAFT", "no draft version exists to publish", nil)
		return
	}
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	varRows, err := h.DB.Q.ListVariablesForVersion(r.Context(), draft.ID)
	if err != nil {
		api.WriteInternal(w, err)
		return
	}
	varDefs := rowsToVariableDefs(varRows)
	registry := validator.BuildRegistry(varDefs)

	var rootNode domain.RuleNode
	if err := json.Unmarshal(draft.RuleTree, &rootNode); err != nil {
		api.WriteValidationFailed(w, []api.FieldError{{Path: "ruleTree", Code: "INVALID_JSON", Message: "draft rule tree is not valid JSON"}})
		return
	}

	treeErrs := validator.ValidateRuleTree(&rootNode, registry)
	if len(treeErrs) > 0 {
		api.WriteValidationFailed(w, defValidatorToAPIErrors(treeErrs))
		return
	}

	// Atomically publish. Returns ErrNoRows if someone else already published.
	published, err := h.DB.Q.PublishDraftVersion(r.Context(), draft.ID)
	if errors.Is(err, pgx.ErrNoRows) {
		api.WriteError(w, http.StatusConflict, "NO_DRAFT", "draft no longer available; publish may have raced", nil)
		return
	}
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	api.WriteJSON(w, http.StatusOK, versionToResponse(published))
}

// ─── helpers ──────────────────────────────────────────────────────────────────

// resolveVariables fetches VariableDef records for the given UUID strings,
// verifying they all belong to companyID. Returns the defs and any field errors.
func (h *DefinitionsHandler) resolveVariables(r *http.Request, companyID string, ids []string) ([]domain.VariableDef, []api.FieldError) {
	if len(ids) == 0 {
		return nil, nil
	}
	varDefs := make([]domain.VariableDef, 0, len(ids))
	for i, idStr := range ids {
		varUUID, ok := scanUUID(idStr)
		if !ok {
			return nil, []api.FieldError{{
				Path:    "variableIds[" + defItoa(i) + "]",
				Code:    "INVALID_UUID",
				Message: "not a valid UUID: " + idStr,
			}}
		}
		row, err := h.DB.Q.GetVariableByID(r.Context(), gen.GetVariableByIDParams{
			ID:        varUUID,
			CompanyID: companyID,
		})
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, []api.FieldError{{
				Path:    "variableIds[" + defItoa(i) + "]",
				Code:    validator.CodeUnknownVariable,
				Message: "variable not found: " + idStr,
			}}
		}
		if err != nil {
			return nil, []api.FieldError{{
				Path:    "variableIds[" + defItoa(i) + "]",
				Code:    api.CodeInternal,
				Message: "database error looking up variable",
			}}
		}
		varDefs = append(varDefs, varRowToVariableDef(row))
	}
	return varDefs, nil
}

// varRowToVariableDef converts a gen.Variable row into a domain.VariableDef.
// Options are NOT loaded here — use rowsToVariableDefs for full options.
func varRowToVariableDef(row gen.Variable) domain.VariableDef {
	var def any
	if len(row.DefaultValue) > 0 && string(row.DefaultValue) != "null" {
		_ = json.Unmarshal(row.DefaultValue, &def)
	}
	return domain.VariableDef{
		ID:             uuidString(row.ID),
		CompanyID:      row.CompanyID,
		Key:            row.Key,
		Name:           row.Name,
		Type:           domain.VarType(row.ValueType),
		Required:       row.Required,
		Default:        def,
		DefaultPresent: len(row.DefaultValue) > 0,
		IsEnum:         row.IsEnum,
	}
}

// rowsToVariableDefs converts a slice of ListVariablesForVersionRow (variable + options joined)
// into a slice of domain.VariableDef with options populated. The rows are already
// sorted by (variable.key, option.sort_order) by the SQL query.
func rowsToVariableDefs(rows []gen.ListVariablesForVersionRow) []domain.VariableDef {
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
			vd := domain.VariableDef{
				ID:             idStr,
				CompanyID:      row.CompanyID,
				Key:            row.Key,
				Name:           row.Name,
				Type:           domain.VarType(row.ValueType),
				Required:       row.Required,
				Default:        def,
				DefaultPresent: len(row.DefaultValue) > 0,
				IsEnum:         row.IsEnum,
			}
			cur = &vd
		}
		// Append option if present (LEFT JOIN — OptionKey may be null).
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

// scanUUID parses a string into a pgtype.UUID. Returns (uuid, true) on success.
func scanUUID(s string) (pgtype.UUID, bool) {
	var u pgtype.UUID
	if err := u.Scan(s); err != nil {
		return pgtype.UUID{}, false
	}
	if !u.Valid {
		return pgtype.UUID{}, false
	}
	return u, true
}

// decodeDefJSON decodes JSON from a reader into v.
func decodeDefJSON(body io.Reader, v any) error {
	return json.NewDecoder(body).Decode(v)
}

// defItoa converts an int to its decimal string representation (no strconv import needed).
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
