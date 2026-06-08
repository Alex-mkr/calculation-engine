package config

// case_types.go — Configuration API handlers for /v1/case-types.
//
// Endpoints (§14.1 case-types surface):
//   POST   /v1/case-types            create case type
//   GET    /v1/case-types            list all for company
//   GET    /v1/case-types/{id}       get single with values
//   PUT    /v1/case-types/{id}       update name + replace values wholesale
//   DELETE /v1/case-types/{id}       delete
//
// Tenancy: every path reads companyID from context (never from body).
// Cross-company access returns 404 to prevent existence leaks.

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/mekari/calculation-engine/server/internal/api"
	"github.com/mekari/calculation-engine/server/internal/db"
	"github.com/mekari/calculation-engine/server/internal/db/gen"
	"github.com/mekari/calculation-engine/server/internal/tenancy"
	"github.com/mekari/calculation-engine/server/internal/validator"
)

// CaseTypesHandler holds dependencies for the case-types surface.
type CaseTypesHandler struct {
	DB *db.DB
}

// NewCaseTypesHandler constructs a handler.
func NewCaseTypesHandler(database *db.DB) *CaseTypesHandler {
	return &CaseTypesHandler{DB: database}
}

// ─── Response types ──────────────────────────────────────────────────────────

// CaseTypeValueResponse is one value entry in the API response.
type CaseTypeValueResponse struct {
	VarKey    string          `json:"varKey"`
	ValueType string          `json:"valueType"`
	Value     json.RawMessage `json:"value"`
}

// CaseTypeResponse is the full case type response shape.
// The wire shape the frontend expects:
//
//	{ id, key, name, createdAt, values: [{varKey, valueType, value}] }
type CaseTypeResponse struct {
	ID        string                  `json:"id"`
	Key       string                  `json:"key"`
	Name      string                  `json:"name"`
	CreatedAt string                  `json:"createdAt"`
	Values    []CaseTypeValueResponse `json:"values"`
}

// CaseTypeListResponse wraps the list.
type CaseTypeListResponse struct {
	CaseTypes []CaseTypeResponse `json:"caseTypes"`
}

// ─── Mount ───────────────────────────────────────────────────────────────────

// Mount registers the /case-types routes on the router (already has tenancy middleware).
func (h *CaseTypesHandler) Mount(r chi.Router) {
	r.Post("/case-types", h.create)
	r.Get("/case-types", h.list)
	r.Get("/case-types/{id}", h.get)
	r.Put("/case-types/{id}", h.update)
	r.Delete("/case-types/{id}", h.delete)
}

// ─── Handlers ────────────────────────────────────────────────────────────────

func (h *CaseTypesHandler) create(w http.ResponseWriter, r *http.Request) {
	companyID, err := tenancy.CompanyIDFrom(r.Context())
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	req, ok := decodeCaseTypeCreate(r.Body)
	if !ok {
		api.WriteBadJSON(w, "request body is not valid JSON")
		return
	}

	if fieldErrs := validator.ValidateCaseTypeCreate(req); len(fieldErrs) > 0 {
		api.WriteValidationFailed(w, toAPIFieldErrors(fieldErrs))
		return
	}

	tx, err := h.DB.Pool.Begin(r.Context())
	if err != nil {
		api.WriteInternal(w, err)
		return
	}
	defer func() { _ = tx.Rollback(r.Context()) }()

	qtx := h.DB.Q.WithTx(tx)
	ct, err := qtx.CreateCaseType(r.Context(), gen.CreateCaseTypeParams{
		CompanyID: companyID,
		Key:       req.Key,
		Name:      req.Name,
	})
	if err != nil {
		if isUniqueViolation(err) {
			api.WriteConflict(w, api.CodeDuplicateKey, "case type with this key already exists")
			return
		}
		api.WriteInternal(w, err)
		return
	}

	valResponses, err := persistCaseTypeValues(r.Context(), qtx, ct.ID, req.Values)
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	if err := tx.Commit(r.Context()); err != nil {
		if isUniqueViolation(err) {
			api.WriteConflict(w, api.CodeDuplicateKey, "case type with this key already exists")
			return
		}
		api.WriteInternal(w, err)
		return
	}

	resp := buildCaseTypeResponse(ct, valResponses)
	api.WriteJSON(w, http.StatusCreated, resp)
}

func (h *CaseTypesHandler) list(w http.ResponseWriter, r *http.Request) {
	companyID, err := tenancy.CompanyIDFrom(r.Context())
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	rows, err := h.DB.Q.ListCaseTypesByCompany(r.Context(), companyID)
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	result := make([]CaseTypeResponse, 0, len(rows))
	if len(rows) == 0 {
		api.WriteJSON(w, http.StatusOK, CaseTypeListResponse{CaseTypes: result})
		return
	}

	// Bulk-fetch values for all case types to avoid N+1.
	// We load values per ID since ListCaseTypeValues takes a single ID.
	// For correctness and tenancy safety, iterate over the already-filtered rows.
	for _, row := range rows {
		vals, err := h.DB.Q.ListCaseTypeValues(r.Context(), row.ID)
		if err != nil {
			api.WriteInternal(w, err)
			return
		}
		valResponses := buildValueResponses(vals)
		result = append(result, buildCaseTypeResponse(row, valResponses))
	}

	api.WriteJSON(w, http.StatusOK, CaseTypeListResponse{CaseTypes: result})
}

func (h *CaseTypesHandler) get(w http.ResponseWriter, r *http.Request) {
	companyID, err := tenancy.CompanyIDFrom(r.Context())
	if err != nil {
		api.WriteInternal(w, err)
		return
	}
	id, ok := parseUUIDParam(r, "id")
	if !ok {
		api.WriteNotFound(w, "case type not found")
		return
	}

	ct, err := h.DB.Q.GetCaseTypeByID(r.Context(), gen.GetCaseTypeByIDParams{ID: id, CompanyID: companyID})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			api.WriteNotFound(w, "case type not found")
			return
		}
		api.WriteInternal(w, err)
		return
	}

	vals, err := h.DB.Q.ListCaseTypeValues(r.Context(), ct.ID)
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	resp := buildCaseTypeResponse(ct, buildValueResponses(vals))
	api.WriteJSON(w, http.StatusOK, resp)
}

func (h *CaseTypesHandler) update(w http.ResponseWriter, r *http.Request) {
	companyID, err := tenancy.CompanyIDFrom(r.Context())
	if err != nil {
		api.WriteInternal(w, err)
		return
	}
	id, ok := parseUUIDParam(r, "id")
	if !ok {
		api.WriteNotFound(w, "case type not found")
		return
	}

	// Load the existing row first: ensures cross-tenant access returns 404
	// before we touch any user input, and provides the persisted key for
	// immutability enforcement.
	existing, err := h.DB.Q.GetCaseTypeByID(r.Context(), gen.GetCaseTypeByIDParams{ID: id, CompanyID: companyID})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			api.WriteNotFound(w, "case type not found")
			return
		}
		api.WriteInternal(w, err)
		return
	}

	req, ok := decodeCaseTypeUpdate(r.Body)
	if !ok {
		api.WriteBadJSON(w, "request body is not valid JSON")
		return
	}

	if fieldErrs := validator.ValidateCaseTypeUpdate(req, existing.Key); len(fieldErrs) > 0 {
		api.WriteValidationFailed(w, toAPIFieldErrors(fieldErrs))
		return
	}

	tx, err := h.DB.Pool.Begin(r.Context())
	if err != nil {
		api.WriteInternal(w, err)
		return
	}
	defer func() { _ = tx.Rollback(r.Context()) }()

	qtx := h.DB.Q.WithTx(tx)
	ct, err := qtx.UpdateCaseType(r.Context(), gen.UpdateCaseTypeParams{
		ID:        existing.ID,
		CompanyID: companyID,
		Name:      req.Name,
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			api.WriteNotFound(w, "case type not found")
			return
		}
		api.WriteInternal(w, err)
		return
	}

	// Replace values wholesale: delete then insert.
	if err := qtx.DeleteCaseTypeValues(r.Context(), ct.ID); err != nil {
		api.WriteInternal(w, err)
		return
	}

	valResponses, err := persistCaseTypeValues(r.Context(), qtx, ct.ID, req.Values)
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	if err := tx.Commit(r.Context()); err != nil {
		api.WriteInternal(w, err)
		return
	}

	resp := buildCaseTypeResponse(ct, valResponses)
	api.WriteJSON(w, http.StatusOK, resp)
}

func (h *CaseTypesHandler) delete(w http.ResponseWriter, r *http.Request) {
	companyID, err := tenancy.CompanyIDFrom(r.Context())
	if err != nil {
		api.WriteInternal(w, err)
		return
	}
	id, ok := parseUUIDParam(r, "id")
	if !ok {
		api.WriteNotFound(w, "case type not found")
		return
	}

	affected, err := h.DB.Q.DeleteCaseType(r.Context(), gen.DeleteCaseTypeParams{ID: id, CompanyID: companyID})
	if err != nil {
		api.WriteInternal(w, err)
		return
	}
	if affected == 0 {
		api.WriteNotFound(w, "case type not found")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

// persistCaseTypeValues inserts values for a case type within the caller's
// transaction. Returns the response-ready slice, or an error.
func persistCaseTypeValues(ctx context.Context, qtx *gen.Queries, ctID pgtype.UUID, values []validator.CaseTypeValueDTO) ([]CaseTypeValueResponse, error) {
	result := make([]CaseTypeValueResponse, 0, len(values))
	for _, v := range values {
		valJSON, err := json.Marshal(v.Value)
		if err != nil {
			return nil, err
		}
		if err := qtx.InsertCaseTypeValue(ctx, gen.InsertCaseTypeValueParams{
			CaseTypeID: ctID,
			VarKey:     v.VarKey,
			ValueType:  v.ValueType,
			Value:      valJSON,
		}); err != nil {
			return nil, err
		}
		result = append(result, CaseTypeValueResponse{
			VarKey:    v.VarKey,
			ValueType: v.ValueType,
			Value:     json.RawMessage(valJSON),
		})
	}
	return result, nil
}

func buildValueResponses(vals []gen.CaseTypeValue) []CaseTypeValueResponse {
	result := make([]CaseTypeValueResponse, 0, len(vals))
	for _, v := range vals {
		val := v.Value
		if len(val) == 0 {
			val = []byte("null")
		}
		result = append(result, CaseTypeValueResponse{
			VarKey:    v.VarKey,
			ValueType: v.ValueType,
			Value:     json.RawMessage(val),
		})
	}
	return result
}

func buildCaseTypeResponse(ct gen.CaseType, vals []CaseTypeValueResponse) CaseTypeResponse {
	createdAt := ""
	if ct.CreatedAt.Valid {
		createdAt = ct.CreatedAt.Time.UTC().Format("2006-01-02T15:04:05.000000Z")
	}
	if vals == nil {
		vals = []CaseTypeValueResponse{}
	}
	return CaseTypeResponse{
		ID:        uuidString(ct.ID),
		Key:       ct.Key,
		Name:      ct.Name,
		CreatedAt: createdAt,
		Values:    vals,
	}
}

// ─── Decoders ────────────────────────────────────────────────────────────────

func decodeCaseTypeCreate(body io.Reader) (*validator.CaseTypeCreateRequest, bool) {
	raw, err := io.ReadAll(body)
	if err != nil || len(raw) == 0 {
		return nil, false
	}
	var req validator.CaseTypeCreateRequest
	if err := json.Unmarshal(raw, &req); err != nil {
		return nil, false
	}
	return &req, true
}

func decodeCaseTypeUpdate(body io.Reader) (*validator.CaseTypeUpdateRequest, bool) {
	raw, err := io.ReadAll(body)
	if err != nil || len(raw) == 0 {
		return nil, false
	}
	var rawMap map[string]json.RawMessage
	if err := json.Unmarshal(raw, &rawMap); err != nil {
		return nil, false
	}
	var req validator.CaseTypeUpdateRequest
	if err := json.Unmarshal(raw, &req); err != nil {
		return nil, false
	}
	if _, present := rawMap["key"]; present {
		req.KeyPresent = true
	}
	return &req, true
}
