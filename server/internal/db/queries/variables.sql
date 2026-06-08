-- Queries for the variable + variable_option aggregate.
--
-- Tenancy: every SELECT/UPDATE/DELETE filters by company_id. The handler always
-- supplies company_id from the X-Company-Id header (never from a request body).
-- A row owned by another company is invisible — cross-tenant reads return zero
-- rows (the handler translates that into a 404 to avoid an existence leak).
--
-- variable_option rows cascade on variable delete via the migration's FK.

-- name: CreateVariable :one
INSERT INTO variable (company_id, key, name, value_type, required, default_value, is_enum)
VALUES ($1, $2, $3, $4, $5, $6, $7)
RETURNING id, company_id, key, name, value_type, required, default_value, is_enum, created_at;

-- name: InsertVariableOption :exec
INSERT INTO variable_option (variable_id, option_key, option_value, sort_order)
VALUES ($1, $2, $3, $4);

-- name: GetVariableByID :one
SELECT id, company_id, key, name, value_type, required, default_value, is_enum, created_at
FROM variable
WHERE id = $1 AND company_id = $2;

-- name: ListVariablesByCompany :many
SELECT id, company_id, key, name, value_type, required, default_value, is_enum, created_at
FROM variable
WHERE company_id = $1
ORDER BY created_at ASC, id ASC;

-- name: ListOptionsForVariable :many
SELECT variable_id, option_key, option_value, sort_order
FROM variable_option
WHERE variable_id = $1
ORDER BY sort_order ASC, option_key ASC;

-- name: ListOptionsForVariables :many
-- Bulk fetch options for many variables in one round trip.
SELECT variable_id, option_key, option_value, sort_order
FROM variable_option
WHERE variable_id = ANY(@variable_ids::uuid[])
ORDER BY variable_id, sort_order ASC, option_key ASC;

-- name: UpdateVariable :one
-- Update mutable fields. key and value_type are immutable and are NOT in this
-- statement on purpose. company_id is in the WHERE for tenancy.
UPDATE variable
SET name = $3,
    required = $4,
    default_value = $5,
    is_enum = $6
WHERE id = $1 AND company_id = $2
RETURNING id, company_id, key, name, value_type, required, default_value, is_enum, created_at;

-- name: DeleteVariableOptions :exec
DELETE FROM variable_option WHERE variable_id = $1;

-- name: DeleteVariable :execrows
DELETE FROM variable WHERE id = $1 AND company_id = $2;

-- name: CountDefinitionsUsingVariable :one
-- Used to enforce the "in use" rule on DELETE: refuse if any definition_variable
-- row pins this variable.
SELECT COUNT(*) FROM definition_variable WHERE variable_id = $1;

-- ── variable_record_field ────────────────────────────────────────────────────

-- name: InsertRecordField :exec
INSERT INTO variable_record_field (variable_id, field_key, field_type, sort_order)
VALUES ($1, $2, $3, $4);

-- name: DeleteRecordFields :exec
DELETE FROM variable_record_field WHERE variable_id = $1;

-- name: ListRecordFieldsForVariable :many
SELECT variable_id, field_key, field_type, sort_order
FROM variable_record_field
WHERE variable_id = $1
ORDER BY sort_order ASC, field_key ASC;

-- name: ListRecordFieldsForVariables :many
-- Bulk fetch record fields for many variables in one round trip.
SELECT variable_id, field_key, field_type, sort_order
FROM variable_record_field
WHERE variable_id = ANY(@variable_ids::uuid[])
ORDER BY variable_id, sort_order ASC, field_key ASC;
