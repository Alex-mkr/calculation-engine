// Package config implements the Configuration API HTTP surface — the internal
// endpoints used by the Next.js authoring client (README §14.1).
//
// Handlers are deliberately thin: parse → validate → query → render. Business
// rules live in internal/validator; persistence lives in internal/db.
package config

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/mekari/calculation-engine/server/internal/api"
	"github.com/mekari/calculation-engine/server/internal/db"
	"github.com/mekari/calculation-engine/server/internal/db/gen"
	"github.com/mekari/calculation-engine/server/internal/domain"
	"github.com/mekari/calculation-engine/server/internal/tenancy"
	"github.com/mekari/calculation-engine/server/internal/validator"
)

// VariablesHandler holds the per-handler dependencies. One per process is fine.
type VariablesHandler struct {
	DB *db.DB
}

// NewVariablesHandler constructs a handler. Kept separate from db.DB so tests
// can swap in a stub-free real connection.
func NewVariablesHandler(database *db.DB) *VariablesHandler {
	return &VariablesHandler{DB: database}
}

// VariableResponse is the wire shape returned by GET/POST/PUT. The field order
// here is the field order in the JSON output — fixed to keep snapshot tests
// stable.
type VariableResponse struct {
	ID        string                  `json:"id"`
	Key       string                  `json:"key"`
	Name      string                  `json:"name"`
	Type      domain.VarType          `json:"type"`
	Required  bool                    `json:"required"`
	Default   json.RawMessage         `json:"default"`
	IsEnum    bool                    `json:"isEnum"`
	Options   []OptionResponse        `json:"options"`
	CreatedAt string                  `json:"createdAt"`
}

// OptionResponse mirrors validator.OptionDTO on the wire (and domain.EnumOption
// internally). Decoded from the JSONB blob; rendered verbatim.
type OptionResponse struct {
	Key   string          `json:"key"`
	Value json.RawMessage `json:"value"`
}

// ListResponse is the wrapper for GET /v1/variables. We wrap (rather than
// return a bare array) so we can add pagination metadata later without a
// breaking change. `variables` is `[]` not `null` on empty.
type ListResponse struct {
	Variables []VariableResponse `json:"variables"`
}

// ─── routes ─────────────────────────────────────────────────────────────────

// Mount registers the /variables routes on the given (already-prefixed) router.
// The chi.Router passed in already has the tenancy middleware applied — see
// router.go.
func (h *VariablesHandler) Mount(r chi.Router) {
	r.Post("/variables", h.create)
	r.Get("/variables", h.list)
	r.Get("/variables/{id}", h.get)
	r.Put("/variables/{id}", h.update)
	r.Delete("/variables/{id}", h.delete)
}

// ─── handlers ───────────────────────────────────────────────────────────────

func (h *VariablesHandler) create(w http.ResponseWriter, r *http.Request) {
	companyID, err := tenancy.CompanyIDFrom(r.Context())
	if err != nil {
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

	// Transactional: variable + options must be inserted atomically. A failed
	// option insert with the variable already persisted would leave a broken
	// enum (declared enum, zero options).
	tx, err := h.DB.Pool.Begin(r.Context())
	if err != nil {
		api.WriteInternal(w, err)
		return
	}
	defer func() { _ = tx.Rollback(r.Context()) }() // no-op if committed

	qtx := h.DB.Q.WithTx(tx)
	row, err := qtx.CreateVariable(r.Context(), gen.CreateVariableParams{
		CompanyID:    companyID,
		Key:          req.Key,
		Name:         req.Name,
		ValueType:    string(req.Type),
		Required:     req.Required,
		DefaultValue: defJSON,
		IsEnum:       req.IsEnum,
	})
	if err != nil {
		if isUniqueViolation(err) {
			api.WriteConflict(w, api.CodeDuplicateKey, "variable with this key already exists")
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

	// Persist record fields for record_list variables.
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
		// 23505 here is the (variable_id, option_key) collision — already
		// caught by the validator's duplicate-option-key check, so this is a
		// concurrent-create race we can surface as 409 too.
		if isUniqueViolation(err) {
			api.WriteConflict(w, api.CodeDuplicateKey, "variable with this key already exists")
			return
		}
		api.WriteInternal(w, err)
		return
	}

	resp, err := buildResponse(row, optionsFromDTO(req.Options))
	if err != nil {
		api.WriteInternal(w, err)
		return
	}
	api.WriteJSON(w, http.StatusCreated, resp)
}

func (h *VariablesHandler) list(w http.ResponseWriter, r *http.Request) {
	companyID, err := tenancy.CompanyIDFrom(r.Context())
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	rows, err := h.DB.Q.ListVariablesByCompany(r.Context(), companyID)
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	out := ListResponse{Variables: make([]VariableResponse, 0, len(rows))}
	if len(rows) == 0 {
		api.WriteJSON(w, http.StatusOK, out)
		return
	}

	// Bulk-fetch options once. Avoids N+1 even on the worst-case all-enum tenant.
	ids := make([]pgtype.UUID, len(rows))
	for i, row := range rows {
		ids[i] = row.ID
	}
	allOpts, err := h.DB.Q.ListOptionsForVariables(r.Context(), ids)
	if err != nil {
		api.WriteInternal(w, err)
		return
	}
	byID := make(map[string][]gen.VariableOption, len(rows))
	for _, opt := range allOpts {
		key := uuidString(opt.VariableID)
		byID[key] = append(byID[key], opt)
	}

	for _, row := range rows {
		opts := byID[uuidString(row.ID)]
		resp, err := buildResponseFromGen(row, opts)
		if err != nil {
			api.WriteInternal(w, err)
			return
		}
		out.Variables = append(out.Variables, resp)
	}
	api.WriteJSON(w, http.StatusOK, out)
}

func (h *VariablesHandler) get(w http.ResponseWriter, r *http.Request) {
	companyID, err := tenancy.CompanyIDFrom(r.Context())
	if err != nil {
		api.WriteInternal(w, err)
		return
	}
	id, ok := parseUUIDParam(r, "id")
	if !ok {
		// Malformed UUID is indistinguishable from "no such row" to the caller.
		// 404 keeps the existence-leak surface flat.
		api.WriteNotFound(w, "variable not found")
		return
	}

	row, err := h.DB.Q.GetVariableByID(r.Context(), gen.GetVariableByIDParams{ID: id, CompanyID: companyID})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			api.WriteNotFound(w, "variable not found")
			return
		}
		api.WriteInternal(w, err)
		return
	}
	opts, err := h.DB.Q.ListOptionsForVariable(r.Context(), row.ID)
	if err != nil {
		api.WriteInternal(w, err)
		return
	}
	resp, err := buildResponseFromGen(row, opts)
	if err != nil {
		api.WriteInternal(w, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, resp)
}

func (h *VariablesHandler) update(w http.ResponseWriter, r *http.Request) {
	companyID, err := tenancy.CompanyIDFrom(r.Context())
	if err != nil {
		api.WriteInternal(w, err)
		return
	}
	id, ok := parseUUIDParam(r, "id")
	if !ok {
		api.WriteNotFound(w, "variable not found")
		return
	}

	// Load the row up front so the validator can enforce immutability against
	// the persisted key/type — and so cross-tenant access returns 404 *before*
	// we touch any user input.
	existingRow, err := h.DB.Q.GetVariableByID(r.Context(), gen.GetVariableByIDParams{ID: id, CompanyID: companyID})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			api.WriteNotFound(w, "variable not found")
			return
		}
		api.WriteInternal(w, err)
		return
	}
	existing := &domain.VariableDef{
		ID:        uuidString(existingRow.ID),
		CompanyID: existingRow.CompanyID,
		Key:       existingRow.Key,
		Name:      existingRow.Name,
		Type:      domain.VarType(existingRow.ValueType),
	}

	req, fieldErrs, ok := decodeUpdate(r.Body)
	if !ok {
		api.WriteBadJSON(w, "request body is not valid JSON")
		return
	}
	if len(fieldErrs) == 0 {
		fieldErrs = validator.ValidateUpdate(req, existing)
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

	qtx := h.DB.Q.WithTx(tx)
	row, err := qtx.UpdateVariable(r.Context(), gen.UpdateVariableParams{
		ID:           existingRow.ID,
		CompanyID:    companyID,
		Name:         req.Name,
		Required:     req.Required,
		DefaultValue: defJSON,
		IsEnum:       req.IsEnum,
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			api.WriteNotFound(w, "variable not found")
			return
		}
		api.WriteInternal(w, err)
		return
	}

	// Replace the option set wholesale. The PUT semantics in the plan are
	// "update name/required/default/options" — the option array is the new
	// truth, not a delta.
	if err := qtx.DeleteVariableOptions(r.Context(), row.ID); err != nil {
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

	// Replace record fields wholesale (same semantics as options).
	if err := qtx.DeleteRecordFields(r.Context(), row.ID); err != nil {
		api.WriteInternal(w, err)
		return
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
		api.WriteInternal(w, err)
		return
	}

	resp, err := buildResponse(row, optionsFromDTO(req.Options))
	if err != nil {
		api.WriteInternal(w, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, resp)
}

func (h *VariablesHandler) delete(w http.ResponseWriter, r *http.Request) {
	companyID, err := tenancy.CompanyIDFrom(r.Context())
	if err != nil {
		api.WriteInternal(w, err)
		return
	}
	id, ok := parseUUIDParam(r, "id")
	if !ok {
		api.WriteNotFound(w, "variable not found")
		return
	}

	// Refuse if referenced by any definition_variable row. We check before
	// issuing DELETE so the response carries IN_USE rather than a generic FK
	// violation; the racing-publish window is acceptable in beta (no
	// publishes exist yet).
	row, err := h.DB.Q.GetVariableByID(r.Context(), gen.GetVariableByIDParams{ID: id, CompanyID: companyID})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			api.WriteNotFound(w, "variable not found")
			return
		}
		api.WriteInternal(w, err)
		return
	}
	count, err := h.DB.Q.CountDefinitionsUsingVariable(r.Context(), row.ID)
	if err != nil {
		api.WriteInternal(w, err)
		return
	}
	if count > 0 {
		api.WriteConflict(w, api.CodeInUse, "variable is referenced by one or more definitions")
		return
	}

	affected, err := h.DB.Q.DeleteVariable(r.Context(), gen.DeleteVariableParams{ID: row.ID, CompanyID: companyID})
	if err != nil {
		api.WriteInternal(w, err)
		return
	}
	if affected == 0 {
		// Concurrent delete or tenant mismatch (defense-in-depth: shouldn't
		// happen because we just confirmed the row above).
		api.WriteNotFound(w, "variable not found")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// ─── decoding helpers ───────────────────────────────────────────────────────

// decodeCreate decodes the create-request DTO from the body. It distinguishes
// "default omitted" from "default null" by parsing into a json.RawMessage map
// first and then mapping into the typed DTO.
//
// Returns (req, fieldErrs, ok). ok=false ⇒ body was unparseable; the handler
// emits a 400 (not a 422). fieldErrs is non-empty when a value is well-formed
// JSON but has the wrong shape (e.g. options not an array).
func decodeCreate(body io.Reader) (*CreateRequest, []validator.FieldError, bool) {
	raw, err := io.ReadAll(body)
	if err != nil {
		return nil, nil, false
	}
	if len(raw) == 0 {
		return nil, []validator.FieldError{{Path: "", Code: validator.CodeInvalidJSON, Message: "request body is empty"}}, true
	}

	// First pass: catch totally malformed JSON before we look at field types.
	var rawMap map[string]json.RawMessage
	if err := json.Unmarshal(raw, &rawMap); err != nil {
		return nil, nil, false
	}

	out := &CreateRequest{}
	// Parse known typed fields from the rawMap with explicit defaults — we want
	// to reject e.g. options=42 (type mismatch) as a structured error, not as a
	// 400. Anything truly unparseable is caught by the second decode below.
	if err := json.Unmarshal(raw, out); err != nil {
		// JSON shape error inside a typed field (e.g. type=42). Surface as a
		// 400-tier failure — the field-level path doesn't help here.
		return nil, nil, false
	}

	// Default-present detection: was the key present at all?
	if rawDef, present := rawMap["default"]; present {
		out.DefaultPresent = true
		// rawMap returns nil for explicit `null`; we already store nil in
		// out.Default thanks to the typed unmarshal. We must, however, set
		// DefaultPresent=true even when the typed unmarshal stored nil.
		_ = rawDef
	}

	return out, nil, true
}

// decodeUpdate is the analogous helper for PUT. Same omitted-vs-null trick,
// plus tracking which of key/type the caller supplied so the validator can
// enforce immutability correctly.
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

// CreateRequest re-exports validator.CreateRequest so callers don't reach into
// internal/validator for an HTTP DTO. The redeclaration is intentional — type
// aliases simplify the import graph.
type CreateRequest = validator.CreateRequest

// UpdateRequest aliases the validator's update DTO for the same reason.
type UpdateRequest = validator.UpdateRequest

// ─── response builders ─────────────────────────────────────────────────────

func buildResponse(row gen.Variable, opts []validator.OptionDTO) (VariableResponse, error) {
	respOpts := make([]OptionResponse, 0, len(opts))
	for _, opt := range opts {
		val, err := json.Marshal(opt.Value)
		if err != nil {
			return VariableResponse{}, err
		}
		respOpts = append(respOpts, OptionResponse{Key: opt.Key, Value: val})
	}
	return assembleResponse(row, respOpts)
}

func buildResponseFromGen(row gen.Variable, opts []gen.VariableOption) (VariableResponse, error) {
	respOpts := make([]OptionResponse, 0, len(opts))
	for _, opt := range opts {
		// option_value is JSONB — pass through verbatim. Empty bytes (should
		// not happen) render as JSON null for safety.
		val := opt.OptionValue
		if len(val) == 0 {
			val = []byte("null")
		}
		respOpts = append(respOpts, OptionResponse{Key: opt.OptionKey, Value: json.RawMessage(val)})
	}
	return assembleResponse(row, respOpts)
}

func assembleResponse(row gen.Variable, opts []OptionResponse) (VariableResponse, error) {
	def := row.DefaultValue
	if len(def) == 0 {
		def = []byte("null")
	}
	createdAt := ""
	if row.CreatedAt.Valid {
		createdAt = row.CreatedAt.Time.UTC().Format("2006-01-02T15:04:05.000000Z")
	}
	return VariableResponse{
		ID:        uuidString(row.ID),
		Key:       row.Key,
		Name:      row.Name,
		Type:      domain.VarType(row.ValueType),
		Required:  row.Required,
		Default:   json.RawMessage(def),
		IsEnum:    row.IsEnum,
		Options:   opts,
		CreatedAt: createdAt,
	}, nil
}

func optionsFromDTO(in []validator.OptionDTO) []validator.OptionDTO {
	// Preserve order; the request order *is* the sort order on store.
	return append([]validator.OptionDTO(nil), in...)
}

// ─── plumbing ───────────────────────────────────────────────────────────────

// defaultToJSON encodes the typed default into JSONB bytes for storage. If the
// caller omitted the field entirely, we store SQL NULL (nil bytes). If the
// caller supplied explicit null, we likewise store SQL NULL — the engine
// treats both as "no default declared" on resolve.
func defaultToJSON(v any, present bool) ([]byte, error) {
	if !present || v == nil {
		return nil, nil
	}
	return json.Marshal(v)
}

// isUniqueViolation reports whether err is a Postgres 23505 (duplicate key).
// pgx wraps the underlying *pgconn.PgError; we unwrap and check the code.
func isUniqueViolation(err error) bool {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		return pgErr.Code == "23505"
	}
	return false
}

// parseUUIDParam reads the named URL param as a UUID. Returns (uuid, true) on
// success, (zero, false) on malformed input. Handlers map false to 404 — a
// malformed UUID is indistinguishable from "no such row" to the caller, and
// returning 400 vs 404 leaks "this could be a real ID someday".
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

// toAPIFieldErrors converts validator field errors into the shared API shape
// (different package, same fields — by design, to keep the validator a leaf).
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

// Compile-time check: ensure context.Context is imported and used somewhere
// — sqlc-generated funcs all take one as the first argument.
var _ context.Context
