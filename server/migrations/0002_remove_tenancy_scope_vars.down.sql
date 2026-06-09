-- Rollback 0002: restore company_id columns, definition_variable join table, indexes.

ALTER TABLE case_type
    DROP CONSTRAINT case_type_key_key,
    ADD COLUMN company_id TEXT NOT NULL DEFAULT '',
    ADD CONSTRAINT case_type_company_id_key_key UNIQUE (company_id, key);
CREATE INDEX idx_case_type_company ON case_type (company_id);

DROP INDEX IF EXISTS idx_variable_definition;
ALTER TABLE variable
    DROP CONSTRAINT variable_definition_id_key_key,
    DROP COLUMN definition_id,
    ADD COLUMN company_id TEXT NOT NULL DEFAULT '',
    ADD CONSTRAINT variable_company_id_key_key UNIQUE (company_id, key);
CREATE INDEX idx_variable_company ON variable (company_id);

CREATE TABLE definition_variable (
    version_id   UUID NOT NULL REFERENCES definition_version(id) ON DELETE CASCADE,
    variable_id  UUID NOT NULL REFERENCES variable(id) ON DELETE CASCADE,
    PRIMARY KEY (version_id, variable_id)
);

ALTER TABLE definition
    DROP CONSTRAINT definition_key_key,
    ADD COLUMN company_id TEXT NOT NULL DEFAULT '',
    ADD CONSTRAINT definition_company_id_key_key UNIQUE (company_id, key);
CREATE INDEX idx_definition_company ON definition (company_id);
