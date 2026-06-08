-- Queries for case_type + case_type_value (master data).
--
-- Tenancy: case_type is company-scoped. Every query filters by company_id.
-- case_type_value rows are owned by their case_type (cascade on delete).

-- name: CreateCaseType :one
INSERT INTO case_type (company_id, key, name)
VALUES ($1, $2, $3)
RETURNING *;

-- name: GetCaseTypeByID :one
SELECT * FROM case_type
WHERE id = $1 AND company_id = $2;

-- name: GetCaseTypeByKey :one
SELECT * FROM case_type
WHERE key = $1 AND company_id = $2;

-- name: ListCaseTypesByCompany :many
SELECT * FROM case_type
WHERE company_id = $1
ORDER BY created_at DESC;

-- name: UpdateCaseType :one
UPDATE case_type
SET name = $3
WHERE id = $1 AND company_id = $2
RETURNING *;

-- name: DeleteCaseType :execrows
DELETE FROM case_type
WHERE id = $1 AND company_id = $2;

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
SELECT * FROM case_type_value
WHERE case_type_id = $1
ORDER BY var_key;

-- name: GetCaseTypeWithValues :many
-- Returns all values for a case_type in one query (for evaluate).
SELECT v.*
FROM case_type ct
JOIN case_type_value v ON v.case_type_id = ct.id
WHERE ct.key = $1 AND ct.company_id = $2
ORDER BY v.var_key;
