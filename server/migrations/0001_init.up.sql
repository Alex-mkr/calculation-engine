-- Initial schema for the calculation engine. Mirrors SPEC.md §13.
--
-- BUSINESS_CASE.md is the authority: variable value types are 'string',
-- 'float', 'array_string', and 'record_list'. The schema rejects anything
-- outside that closed set via a CHECK constraint.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- A logical definition (rule), independent of version.
CREATE TABLE definition (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id  TEXT NOT NULL,
    key         TEXT NOT NULL,
    name        TEXT NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (company_id, key)
);
CREATE INDEX idx_definition_company ON definition (company_id);

-- Immutable, versioned content.
CREATE TABLE definition_version (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    definition_id   UUID NOT NULL REFERENCES definition(id) ON DELETE CASCADE,
    version         INT  NOT NULL,
    status          TEXT NOT NULL CHECK (status IN ('draft', 'published', 'archived')),
    rule_tree       JSONB NOT NULL,
    referenced_vars TEXT[] NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (definition_id, version)
);
CREATE INDEX idx_definition_version_def_status ON definition_version (definition_id, status);

-- At most one draft per definition. Two drafts diverge; the editor model is
-- always "edit the open draft". A partial unique index expresses that cleanly.
CREATE UNIQUE INDEX uq_definition_version_one_draft
    ON definition_version (definition_id)
    WHERE status = 'draft';

-- DAG edges for formula-to-formula references.
CREATE TABLE definition_dependency (
    version_id          UUID NOT NULL REFERENCES definition_version(id) ON DELETE CASCADE,
    depends_on_def_id   UUID NOT NULL REFERENCES definition(id) ON DELETE CASCADE,
    PRIMARY KEY (version_id, depends_on_def_id)
);

-- Variables are defined before being referenced (FR-16). Company-scoped.
CREATE TABLE variable (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id    TEXT NOT NULL,
    key           TEXT NOT NULL,
    name          TEXT NOT NULL,
    value_type    TEXT NOT NULL CHECK (value_type IN ('string', 'float', 'array_string', 'record_list')),
    required      BOOLEAN NOT NULL DEFAULT true,
    default_value JSONB,
    is_enum       BOOLEAN NOT NULL DEFAULT false,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (company_id, key)
);
CREATE INDEX idx_variable_company ON variable (company_id);

-- Enum options (FR-18): key (label) + value (used in evaluation).
CREATE TABLE variable_option (
    variable_id  UUID NOT NULL REFERENCES variable(id) ON DELETE CASCADE,
    option_key   TEXT NOT NULL,
    option_value JSONB NOT NULL,
    sort_order   INT  NOT NULL DEFAULT 0,
    PRIMARY KEY (variable_id, option_key)
);

-- record_list field schema (FR-23). One row per declared field on the
-- variable; variables of any other type have zero rows here.
CREATE TABLE variable_record_field (
    variable_id  UUID NOT NULL REFERENCES variable(id) ON DELETE CASCADE,
    field_key    TEXT NOT NULL,
    field_type   TEXT NOT NULL CHECK (field_type IN ('string', 'float')),
    sort_order   INT  NOT NULL DEFAULT 0,
    PRIMARY KEY (variable_id, field_key)
);

-- Which variables a given definition version references.
CREATE TABLE definition_variable (
    version_id   UUID NOT NULL REFERENCES definition_version(id) ON DELETE CASCADE,
    variable_id  UUID NOT NULL REFERENCES variable(id) ON DELETE CASCADE,
    PRIMARY KEY (version_id, variable_id)
);

-- Master data: case types (company-scoped).
CREATE TABLE case_type (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id  TEXT NOT NULL,
    key         TEXT NOT NULL,
    name        TEXT NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (company_id, key)
);
CREATE INDEX idx_case_type_company ON case_type (company_id);

-- Each case type supplies a set of typed key:value pairs.
CREATE TABLE case_type_value (
    case_type_id  UUID NOT NULL REFERENCES case_type(id) ON DELETE CASCADE,
    var_key       TEXT NOT NULL,
    value_type    TEXT NOT NULL CHECK (value_type IN ('float', 'string', 'bool', 'array_string')),
    value         JSONB NOT NULL,
    PRIMARY KEY (case_type_id, var_key)
);
