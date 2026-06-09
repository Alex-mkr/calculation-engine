package config

import (
	"errors"
	"net/http"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/mekari/calculation-engine/server/internal/api"
	"github.com/mekari/calculation-engine/server/internal/db/gen"
)

func (h *VariablesHandler) list(w http.ResponseWriter, r *http.Request) {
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

	rows, err := h.DB.Q.ListVariablesByDefinition(r.Context(), defID)
	if err != nil {
		api.WriteInternal(w, err)
		return
	}

	out := ListVariablesResponse{Variables: make([]VariableResponse, 0, len(rows))}
	if len(rows) == 0 {
		api.WriteJSON(w, http.StatusOK, out)
		return
	}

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
		resp, err := buildVarResponseFromGen(row, opts)
		if err != nil {
			api.WriteInternal(w, err)
			return
		}
		out.Variables = append(out.Variables, resp)
	}
	api.WriteJSON(w, http.StatusOK, out)
}

func (h *VariablesHandler) get(w http.ResponseWriter, r *http.Request) {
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

	row, err := h.DB.Q.GetVariableByID(r.Context(), gen.GetVariableByIDParams{ID: varID, DefinitionID: defID})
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
	resp, err := buildVarResponseFromGetRow(row, opts)
	if err != nil {
		api.WriteInternal(w, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, resp)
}
