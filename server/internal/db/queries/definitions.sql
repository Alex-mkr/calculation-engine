-- Queries for definition + definition_version aggregates.
--
-- No company_id filter — tenancy has been removed.
-- definition.company_id is a metadata label (per mockup), not a tenancy field.
-- definition_version rows are immutable once published (FR-15);
-- the handler must never issue an UPDATE on a published version row.

-- name: CreateDefinition :one
INSERT INTO definition (key, name, description, company_id)
VALUES ($1, $2, $3, $4)
RETURNING id, key, name, description, company_id, created_at;

-- name: GetDefinitionByID :one
SELECT id, key, name, description, company_id, created_at FROM definition
WHERE id = $1;

-- name: GetDefinitionByKey :one
SELECT id, key, name, description, company_id, created_at FROM definition
WHERE key = $1;

-- name: ListDefinitions :many
SELECT id, key, name, description, company_id, created_at FROM definition
ORDER BY created_at DESC;

-- name: UpdateDefinitionInfo :one
UPDATE definition
SET name = $2,
    description = $3,
    company_id = $4
WHERE id = $1
RETURNING id, key, name, description, company_id, created_at;

-- name: DeleteDefinition :execrows
DELETE FROM definition
WHERE id = $1;

-- ── definition_version ──────────────────────────────────────────────────────

-- name: CreateDraftVersion :one
-- Inserts version 1 draft. For subsequent versions, use UpdateDraftRuleTree.
INSERT INTO definition_version (definition_id, version, status, rule_tree, referenced_vars)
VALUES ($1, $2, 'draft', $3, $4)
RETURNING id, definition_id, version, status, rule_tree, referenced_vars, created_at;

-- name: GetDraftVersion :one
-- Returns the single open draft for a definition (enforced by partial unique index).
SELECT id, definition_id, version, status, rule_tree, referenced_vars, created_at
FROM definition_version
WHERE definition_id = $1 AND status = 'draft';

-- name: GetLatestPublishedVersion :one
-- Returns the highest-version published row for a definition (for evaluate).
SELECT dv.id, dv.definition_id, dv.version, dv.status, dv.rule_tree, dv.referenced_vars, dv.created_at
FROM definition_version dv
JOIN definition d ON d.id = dv.definition_id
WHERE d.key = $1 AND dv.status = 'published'
ORDER BY dv.version DESC
LIMIT 1;

-- name: GetVersionByID :one
SELECT id, definition_id, version, status, rule_tree, referenced_vars, created_at
FROM definition_version
WHERE id = $1;

-- name: ListVersionsByDefinition :many
SELECT id, definition_id, version, status, rule_tree, referenced_vars, created_at
FROM definition_version
WHERE definition_id = $1
ORDER BY version DESC;

-- name: UpdateDraftRuleTree :one
-- Updates the rule tree of an existing draft. Caller must verify status='draft'
-- before calling (never update a published version).
UPDATE definition_version
SET rule_tree = $2, referenced_vars = $3
WHERE id = $1 AND status = 'draft'
RETURNING id, definition_id, version, status, rule_tree, referenced_vars, created_at;

-- name: PublishDraftVersion :one
-- Atomically transitions draft → published. Returns the updated row.
-- Caller must validate the tree before calling this.
UPDATE definition_version
SET status = 'published'
WHERE id = $1 AND status = 'draft'
RETURNING id, definition_id, version, status, rule_tree, referenced_vars, created_at;

-- name: GetNextVersionNumber :one
-- Returns max(version)+1 for this definition, or 1 if no versions exist yet.
SELECT COALESCE(MAX(version), 0) + 1 AS next_version
FROM definition_version
WHERE definition_id = $1;

-- name: ListPublishedRules :many
-- Used by the Integration API list endpoint. Returns ONE row per definition
-- (the latest published version), even when a rule has multiple published
-- versions in its history. DISTINCT ON keeps the highest-version row.
SELECT DISTINCT ON (d.id)
       d.key, d.name, d.description, d.company_id,
       dv.version, dv.id AS version_id, d.id AS def_id
FROM definition d
JOIN definition_version dv ON dv.definition_id = d.id
WHERE dv.status = 'published'
ORDER BY d.id, dv.version DESC;

-- name: GetLatestPublishedByKey :one
-- Returns both definition + version for the Integration API get/evaluate.
SELECT d.id AS def_id, d.key, d.name, d.description, d.company_id,
       dv.id AS version_id, dv.version, dv.rule_tree, dv.referenced_vars, dv.status
FROM definition d
JOIN definition_version dv ON dv.definition_id = d.id
WHERE d.key = $1 AND dv.status = 'published'
ORDER BY dv.version DESC
LIMIT 1;
