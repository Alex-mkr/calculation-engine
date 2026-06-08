// Package api holds shared HTTP helpers used by both the Configuration API
// (api/config) and the External Integration API (api/integration).
//
// The error envelope shape is fixed across every non-2xx response in this
// service. Keep it in sync with .claude/agents/backend-engineer.md and
// docs/plans/variables-crud.md — frontend pins on this contract.
package api

import (
	"encoding/json"
	"log/slog"
	"net/http"
)

// Top-level error codes — the envelope's outer code (the inner errors[] each
// carry their own field-level code).
const (
	CodeValidationFailed = "VALIDATION_FAILED"
	CodeNotFound         = "NOT_FOUND"
	CodeConflict         = "CONFLICT"
	CodeInUse            = "IN_USE"
	CodeDuplicateKey     = "DUPLICATE_KEY"
	CodeInvalidJSON      = "INVALID_JSON"
	CodeUnauthenticated  = "UNAUTHENTICATED"
	CodeInternal         = "INTERNAL_ERROR"
)

// Envelope is the on-wire shape for every non-2xx response.
//
//	{ "error": { "code": "...", "message": "...", "errors": [ {path, code, message} ] } }
type Envelope struct {
	Error ErrorBody `json:"error"`
}

// ErrorBody is the inner object. Errors is nil/omitted when the failure has no
// field-level breakdown (e.g. a plain 404).
type ErrorBody struct {
	Code    string       `json:"code"`
	Message string       `json:"message"`
	Errors  []FieldError `json:"errors,omitempty"`
}

// FieldError is one entry in the per-field breakdown. Mirrors validator.FieldError
// — duplicated here so api doesn't import validator (validator is a leaf).
type FieldError struct {
	Path    string `json:"path"`
	Code    string `json:"code"`
	Message string `json:"message"`
}

// WriteJSON marshals body and writes it with the given status. Any failure to
// marshal is logged and surfaced as a 500 with an empty body — this should
// never happen for our DTOs but we won't panic if it does.
func WriteJSON(w http.ResponseWriter, status int, body any) {
	buf, err := json.Marshal(body)
	if err != nil {
		slog.Error("api: encode response", "err", err)
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.WriteHeader(http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_, _ = w.Write(buf)
}

// WriteError emits the standard envelope with the given outer code/message and
// optional field-level details.
func WriteError(w http.ResponseWriter, status int, code, message string, fieldErrors []FieldError) {
	WriteJSON(w, status, Envelope{Error: ErrorBody{
		Code:    code,
		Message: message,
		Errors:  fieldErrors,
	}})
}

// WriteValidationFailed is a 422 with the standard validation outer code.
func WriteValidationFailed(w http.ResponseWriter, fieldErrors []FieldError) {
	WriteError(w, http.StatusUnprocessableEntity, CodeValidationFailed, "request failed validation", fieldErrors)
}

// WriteNotFound is a bare 404 (no field errors) — used uniformly for both "no
// such ID" and "cross-tenant access denied". Returning the same shape for both
// is intentional: it prevents an existence leak (README §17).
func WriteNotFound(w http.ResponseWriter, message string) {
	WriteError(w, http.StatusNotFound, CodeNotFound, message, nil)
}

// WriteConflict is a 409 with a specific code so the client can distinguish
// "duplicate key" from "row in use" without parsing the message.
func WriteConflict(w http.ResponseWriter, code, message string) {
	WriteError(w, http.StatusConflict, code, message, nil)
}

// WriteBadJSON is a 400 with INVALID_JSON when the body fails to decode at all.
// (Body-level type errors that the decoder catches are not field-level errors.)
func WriteBadJSON(w http.ResponseWriter, message string) {
	WriteError(w, http.StatusBadRequest, CodeInvalidJSON, message, nil)
}

// WriteInternal is a 500. Detail goes to slog; the client gets a stable
// message so we don't leak internals.
func WriteInternal(w http.ResponseWriter, err error) {
	slog.Error("api: internal error", "err", err)
	WriteError(w, http.StatusInternalServerError, CodeInternal, "internal server error", nil)
}
