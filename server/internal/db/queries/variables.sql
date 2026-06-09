-- Queries for the variable + variable_option aggregate.
--
-- Variables are scoped to a definition (definition_id FK).
-- No company_id filter — tenancy has been removed.
-- variable_option rows cascade on variable delete via the migration's FK.

-- name: CreateVariable :one
INSERT INTO variable (definition_id, key, name, value_type, required, default_value, is_enum, description, element_values)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
RETURNING id, definition_id, key, name, value_type, required, default_value, is_enum, description, element_values, created_at;

-- name: InsertVariableOption :exec
INSERT INTO variable_option (variable_id, option_key, option_value, sort_order)
VALUES ($1, $2, $3, $4);

-- name: GetVariableByID :one
SELECT id, definition_id, key, name, value_type, required, default_value, is_enum, description, element_values, created_at
FROM variable
WHERE id = $1 AND definition_id = $2;

-- name: ListVariablesByDefinition :many
SELECT id, definition_id, key, name, value_type, required, default_value, is_enum, description, element_values, created_at
FROM variable
WHERE definition_id = $1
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
-- statement on purpose.
UPDATE variable
SET name = $3,
    required = $4,
    default_value = $5,
    is_enum = $6,
    description = $7,
    element_values = $8
WHERE id = $1 AND definition_id = $2
RETURNING id, definition_id, key, name, value_type, required, default_value, is_enum, description, element_values, created_at;

-- name: DeleteVariableOptions :exec
DELETE FROM variable_option WHERE variable_id = $1;

-- name: DeleteVariable :execrows
DELETE FROM variable WHERE id = $1 AND definition_id = $2;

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

-- name: ListVariablesByDefinitionWithOptions :many
-- Returns the full variable + options for every variable belonging to a definition.
SELECT v.id, v.definition_id, v.key, v.name, v.value_type, v.required, v.default_value,
       v.is_enum, v.description, v.element_values, v.created_at,
       vo.option_key, vo.option_value, vo.sort_order AS opt_sort
FROM variable v
LEFT JOIN variable_option vo ON vo.variable_id = v.id
WHERE v.definition_id = $1
ORDER BY v.key, vo.sort_order;
