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

func (h *VariablesHandler) update(w http.ResponseWriter, r *http.Request) {
	defID, ok := parseUUIDParam(r, "definitionId")
	if !ok {
		api.WriteNotFound(w, "variable not found")
		return
	}
	varID, ok := parseUUIDParam(r, "varId")
	if !ok {
		api.WriteNotFound(w, "variable not found")
		return
	}

	existingRow, err := h.DB.Q.GetVariableByID(r.Context(), gen.GetVariableByIDParams{ID: varID, DefinitionID: defID})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			api.WriteNotFound(w, "variable not found")
			return
		}
		api.WriteInternal(w, err)
		return
	}
	existing := &domain.VariableDef{
		ID:           uuidString(existingRow.ID),
		DefinitionID: uuidString(existingRow.DefinitionID),
		Key:          existingRow.Key,
		Name:         existingRow.Name,
		Type:         domain.VarType(existingRow.ValueType),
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

	// For update, use the existing type (immutable) when computing element_values.
	effectiveType := existing.Type
	elemJSON, err := elementsToJSON(effectiveType, req.Elements)
	if err != nil {
		api.WriteInternal(w, err)
		return
	}
	// If type is not array_string, always reset element_values to NULL.
	if effectiveType != domain.VarTypeArrayString {
		elemJSON = nil
	}

	tx, err := h.DB.Pool.Begin(r.Context())
	if err != nil {
		api.WriteInternal(w, err)
		return
	}
	defer func() { _ = tx.Rollback(r.Context()) }()

	qtx := h.DB.Q.WithTx(tx)
	row, err := qtx.UpdateVariable(r.Context(), gen.UpdateVariableParams{
		ID:            existingRow.ID,
		DefinitionID:  defID,
		Name:          req.Name,
		Required:      req.Required,
		DefaultValue:  defJSON,
		IsEnum:        req.IsEnum,
		Description:   req.Description,
		ElementValues: elemJSON,
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			api.WriteNotFound(w, "variable not found")
			return
		}
		api.WriteInternal(w, err)
		return
	}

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

	resp, err := buildVarResponseFromUpdate(row, optionsFromDTO(req.Options))
	if err != nil {
		api.WriteInternal(w, err)
		return
	}
	resp.Fields = fieldsFromDTO(req.Fields)
	api.WriteJSON(w, http.StatusOK, resp)
}
