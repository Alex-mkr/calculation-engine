-- Migration 0002: remove tenancy columns and re-scope variables to definitions.
--
-- Changes:
--  1. definition: drop company_id, change UNIQUE (company_id, key) → UNIQUE (key).
--  2. variable: drop company_id, add definition_id FK, change UNIQUE to (definition_id, key).
--  3. case_type: drop company_id, change UNIQUE (company_id, key) → UNIQUE (key).
--  4. Drop definition_variable join table (variables are now direct children of definition).
--  5. Drop all company-scoped indexes.
--
-- definition_version and definition_dependency are unchanged.

-- ── 1. definition ────────────────────────────────────────────────────────────

ALTER TABLE definition
    DROP CONSTRAINT definition_company_id_key_key,
    DROP COLUMN company_id,
    ADD CONSTRAINT definition_key_key UNIQUE (key);

DROP INDEX IF EXISTS idx_definition_company;

-- ── 2. variable ──────────────────────────────────────────────────────────────

-- Drop the join table first (it references variable).
DROP TABLE IF EXISTS definition_variable;

-- Drop old constraints and column.
ALTER TABLE variable
    DROP CONSTRAINT variable_company_id_key_key,
    DROP COLUMN company_id,
    ADD COLUMN definition_id UUID NOT NULL REFERENCES definition(id) ON DELETE CASCADE,
    ADD CONSTRAINT variable_definition_id_key_key UNIQUE (definition_id, key);

DROP INDEX IF EXISTS idx_variable_company;
CREATE INDEX idx_variable_definition ON variable (definition_id);

-- ── 3. case_type ─────────────────────────────────────────────────────────────

ALTER TABLE case_type
    DROP CONSTRAINT case_type_company_id_key_key,
    DROP COLUMN company_id,
    ADD CONSTRAINT case_type_key_key UNIQUE (key);

DROP INDEX IF EXISTS idx_case_type_company;
