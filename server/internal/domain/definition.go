// Package domain — definition type. Mirrors SPEC §7 and the R1 mockup fields.
package domain

// Definition is the domain representation of a rule definition (the
// header-level record, independent of any version).
//
// CompanyID is a per-rule metadata label shown in the mockup's "Company ID"
// column. It is NOT a tenancy filter — no query should ever use it in a WHERE
// clause for row-level isolation.
type Definition struct {
	ID          string // UUID; empty until persisted
	Key         string // snake_case identifier; immutable after create
	Name        string // human label; 1..200 chars
	Description string // free text; up to 2000 chars
	CompanyID   string // metadata label from mockup; up to 200 chars; not a tenancy filter
	CreatedAt   string // RFC3339
}
