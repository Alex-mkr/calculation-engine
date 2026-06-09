-- Rollback 0003: remove columns added by the mockup-alignment migration.

ALTER TABLE variable
    DROP COLUMN IF EXISTS element_values,
    DROP COLUMN IF EXISTS description;

ALTER TABLE definition
    DROP COLUMN IF EXISTS company_id,
    DROP COLUMN IF EXISTS description;
