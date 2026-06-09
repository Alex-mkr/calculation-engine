-- Migration 0003: align schema with the visual mockup.
--
-- Changes:
--   definition: add description (free text) and company_id (metadata label).
--   variable:   add description (free text) and element_values (JSONB array of
--               strings, for array_string variables only).
--
-- IMPORTANT: definition.company_id is a per-rule metadata label shown in the
-- mockup's "Company ID" column. It is NOT a tenancy filter — no query should
-- ever use it in a WHERE clause for row-level isolation.

ALTER TABLE definition
    ADD COLUMN description TEXT NOT NULL DEFAULT '',
    -- per-rule label from the mockup UI; NOT a tenancy filter
    ADD COLUMN company_id  TEXT NOT NULL DEFAULT '';

ALTER TABLE variable
    ADD COLUMN description    TEXT  NOT NULL DEFAULT '',
    ADD COLUMN element_values JSONB;          -- nullable; non-null only for array_string
