package config

import (
	"errors"
	"fmt"
	"io"
	"net/http"

	"encoding/json"

	"github.com/jackc/pgx/v5"

	"github.com/mekari/calculation-engine/server/internal/api"
	"github.com/mekari/calculation-engine/server/internal/db/gen"
)

// updateInfoRequest is the wire shape for PUT /v1/definitions/{id}.
// Fields use *Present flags so absent fields leave the current value unchanged.
type updateInfoRequest struct {
	Name        *string `json:"name"`
	Description *string `json:"description"`
	CompanyID   *string `json:"companyId"`

	// presence flags — set true when the key appears in the raw JSON body.
	NamePresent        bool `json:"-"`
	DescriptionPresent bool `json:"-"`
	CompanyIDPresent   bool `json:"-"`
}

// decodeUpdateInfo decodes a PUT request body for definition info, tracking
// presence of each field so absent fields can fall back to existing values.
func decodeUpdateInfo(body io.Reader) (*updateInfoRequest, error) {
	raw, err := io.ReadAll(body)
	if err != nil {
		return nil, err
	}

	var rawMap map[string]json.RawMessage
	if err := json.Unmarshal(raw, &rawMap); err != nil {
		return nil, err
	}

	req := &updateInfoRequest{}
	_, req.NamePresent = rawMap["name"]
	_, req.DescriptionPresent = rawMap["description"]
	_, req.CompanyIDPresent = rawMap["companyId"]

	if err := json.Unmarshal(raw, req); err != nil {
		return nil, err
	}
	return req, nil
}

// updateInfo handles PUT /v1/definitions/{id}.
// It reads the current row, applies only the fields that are present in the
// request body, validates them, then issues UpdateDefinitionInfo.
func (h *DefinitionsHandler) updateInfo(w http.ResponseWriter, r *http.Request) {
	defID, ok := parseUUIDParam(r, "id")
	if !ok {
		api.WriteNotFound(w, "definition not found")
		return
	}

	cur, err := h.DB.Q.GetDefinitionByID(r.Context(), defID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			api.WriteNotFound(w, "definition not found")
			return
		}
		api.WriteInternal(w, err)
		return
	}

	req, err := decodeUpdateInfo(r.Body)
	if err != nil {
		api.WriteBadJSON(w, "request body is not valid JSON")
		return
	}

	// Read-modify-write: start from the existing values.
	name := cur.Name
	description := cur.Description
	companyID := cur.CompanyID

	if req.NamePresent {
		if req.Name != nil {
			name = *req.Name
		} else {
			name = ""
		}
	}
	if req.DescriptionPresent {
		if req.Description != nil {
			description = *req.Description
		} else {
			description = ""
		}
	}
	if req.CompanyIDPresent {
		if req.CompanyID != nil {
			companyID = *req.CompanyID
		} else {
			companyID = ""
		}
	}

	// Validate the final merged values.
	var fieldErrs []api.FieldError
	if req.NamePresent && len([]rune(name)) == 0 {
		fieldErrs = append(fieldErrs, api.FieldError{
			Path:    "name",
			Code:    "MISSING_FIELD",
			Message: "Name is required (1–200 characters).",
		})
	}
	if len([]rune(name)) > 200 {
		fieldErrs = append(fieldErrs, api.FieldError{
			Path:    "name",
			Code:    "INVALID_VALUE",
			Message: fmt.Sprintf("Name is %d characters; maximum is 200.", len([]rune(name))),
		})
	}
	if len([]rune(description)) > 2000 {
		fieldErrs = append(fieldErrs, api.FieldError{
			Path:    "description",
			Code:    "INVALID_VALUE",
			Message: fmt.Sprintf("Description is %d characters; maximum is 2000.", len([]rune(description))),
		})
	}
	if len([]rune(companyID)) > 200 {
		fieldErrs = append(fieldErrs, api.FieldError{
			Path:    "companyId",
			Code:    "INVALID_VALUE",
			Message: fmt.Sprintf("companyId is %d characters; maximum is 200.", len([]rune(companyID))),
		})
	}
	for _, rn := range companyID {
		if rn < 32 && rn != '\t' {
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

	updated, err := h.DB.Q.UpdateDefinitionInfo(r.Context(), gen.UpdateDefinitionInfoParams{
		ID:          defID,
		Name:        name,
		Description: description,
		CompanyID:   companyID,
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			api.WriteNotFound(w, "definition not found")
			return
		}
		api.WriteInternal(w, err)
		return
	}

	// Load versions to build a full DefinitionResponse.
	versions, err := h.DB.Q.ListVersionsByDefinition(r.Context(), updated.ID)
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
		ID:          uuidString(updated.ID),
		Key:         updated.Key,
		Name:        updated.Name,
		Description: updated.Description,
		CompanyID:   updated.CompanyID,
		CreatedAt:   createdAtString(updated.CreatedAt),
		Draft:       draft,
		Versions:    versionResponses,
	})
}
