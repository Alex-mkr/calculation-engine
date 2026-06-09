-- Queries for case_type + case_type_value (master data).
--
-- No company_id filter — tenancy has been removed.
-- case_type_value rows are owned by their case_type (cascade on delete).

-- name: CreateCaseType :one
INSERT INTO case_type (key, name)
VALUES ($1, $2)
RETURNING id, key, name, created_at;

-- name: GetCaseTypeByID :one
SELECT id, key, name, created_at FROM case_type
WHERE id = $1;

-- name: GetCaseTypeByKey :one
SELECT id, key, name, created_at FROM case_type
WHERE key = $1;

-- name: ListCaseTypes :many
SELECT id, key, name, created_at FROM case_type
ORDER BY created_at DESC;

-- name: UpdateCaseType :one
UPDATE case_type
SET name = $2
WHERE id = $1
RETURNING id, key, name, created_at;

-- name: DeleteCaseType :execrows
DELETE FROM case_type
WHERE id = $1;

-- ── case_type_value ──────────────────────────────────────────────────────────

-- name: InsertCaseTypeValue :exec
INSERT INTO case_type_value (case_type_id, var_key, value_type, value)
VALUES ($1, $2, $3, $4)
ON CONFLICT (case_type_id, var_key) DO UPDATE
SET value_type = EXCLUDED.value_type,
    value = EXCLUDED.value;

-- name: DeleteCaseTypeValues :exec
DELETE FROM case_type_value WHERE case_type_id = $1;

-- name: ListCaseTypeValues :many
SELECT case_type_id, var_key, value_type, value FROM case_type_value
WHERE case_type_id = $1
ORDER BY var_key;

-- name: GetCaseTypeWithValues :many
-- Returns all values for a case_type in one query (for evaluate).
SELECT v.case_type_id, v.var_key, v.value_type, v.value
FROM case_type ct
JOIN case_type_value v ON v.case_type_id = ct.id
WHERE ct.key = $1
ORDER BY v.var_key;
