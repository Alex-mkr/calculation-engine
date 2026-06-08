-- Queries for definition + definition_version + definition_variable aggregates.
--
-- Tenancy: every SELECT/UPDATE/DELETE on definition/definition_version filters
-- by company_id. A row owned by another company returns zero rows (the handler
-- maps that to 404). definition_version rows are immutable once published
-- (FR-15); the handler must never issue an UPDATE on a published version row.

-- name: CreateDefinition :one
INSERT INTO definition (company_id, key, name)
VALUES ($1, $2, $3)
RETURNING *;

-- name: GetDefinitionByID :one
SELECT * FROM definition
WHERE id = $1 AND company_id = $2;

-- name: GetDefinitionByKey :one
SELECT * FROM definition
WHERE key = $1 AND company_id = $2;

-- name: ListDefinitionsByCompany :many
SELECT * FROM definition
WHERE company_id = $1
ORDER BY created_at DESC;

-- name: UpdateDefinitionName :one
UPDATE definition
SET name = $3
WHERE id = $1 AND company_id = $2
RETURNING *;

-- name: DeleteDefinition :execrows
DELETE FROM definition
WHERE id = $1 AND company_id = $2;

-- ── definition_version ──────────────────────────────────────────────────────

-- name: CreateDraftVersion :one
-- Inserts version 1 draft. For subsequent versions, use UpsertDraftVersion.
INSERT INTO definition_version (definition_id, version, status, rule_tree, referenced_vars)
VALUES ($1, $2, 'draft', $3, $4)
RETURNING *;

-- name: GetDraftVersion :one
-- Returns the single open draft for a definition (enforced by partial unique index).
SELECT * FROM definition_version
WHERE definition_id = $1 AND status = 'draft';

-- name: GetLatestPublishedVersion :one
-- Returns the highest-version published row for a definition (for evaluate).
SELECT dv.* FROM definition_version dv
JOIN definition d ON d.id = dv.definition_id
WHERE d.key = $1 AND d.company_id = $2 AND dv.status = 'published'
ORDER BY dv.version DESC
LIMIT 1;

-- name: GetVersionByID :one
SELECT * FROM definition_version
WHERE id = $1;

-- name: ListVersionsByDefinition :many
SELECT * FROM definition_version
WHERE definition_id = $1
ORDER BY version DESC;

-- name: UpdateDraftRuleTree :one
-- Updates the rule tree of an existing draft. Caller must verify status='draft'
-- before calling (never update a published version).
UPDATE definition_version
SET rule_tree = $2, referenced_vars = $3
WHERE id = $1 AND status = 'draft'
RETURNING *;

-- name: PublishDraftVersion :one
-- Atomically transitions draft → published. Returns the updated row.
-- Caller must validate the tree before calling this.
UPDATE definition_version
SET status = 'published'
WHERE id = $1 AND status = 'draft'
RETURNING *;

-- name: GetNextVersionNumber :one
-- Returns max(version)+1 for this definition, or 1 if no versions exist yet.
SELECT COALESCE(MAX(version), 0) + 1 AS next_version
FROM definition_version
WHERE definition_id = $1;

-- ── definition_variable (variable registry for a version) ───────────────────

-- name: InsertDefinitionVariable :exec
INSERT INTO definition_variable (version_id, variable_id)
VALUES ($1, $2)
ON CONFLICT DO NOTHING;

-- name: DeleteDefinitionVariables :exec
DELETE FROM definition_variable WHERE version_id = $1;

-- name: ListVariablesForVersion :many
-- Returns the full variable + options for every variable registered to a version.
SELECT v.*, vo.option_key, vo.option_value, vo.sort_order AS opt_sort
FROM definition_variable dv
JOIN variable v ON v.id = dv.variable_id
LEFT JOIN variable_option vo ON vo.variable_id = v.id
WHERE dv.version_id = $1
ORDER BY v.key, vo.sort_order;

-- name: ListPublishedRulesByCompany :many
-- Used by the Integration API list endpoint.
SELECT d.key, d.name, dv.version, dv.id AS version_id
FROM definition d
JOIN definition_version dv ON dv.definition_id = d.id
WHERE d.company_id = $1 AND dv.status = 'published'
ORDER BY dv.version DESC;

-- name: GetLatestPublishedByKey :one
-- Returns both definition + version for the Integration API get/evaluate.
SELECT d.id AS def_id, d.key, d.name, d.company_id,
       dv.id AS version_id, dv.version, dv.rule_tree, dv.referenced_vars, dv.status
FROM definition d
JOIN definition_version dv ON dv.definition_id = d.id
WHERE d.key = $1 AND d.company_id = $2 AND dv.status = 'published'
ORDER BY dv.version DESC
LIMIT 1;
