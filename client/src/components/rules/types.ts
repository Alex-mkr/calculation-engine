// Local type that mirrors the DefinitionSummary shape returned by
// GET /v1/definitions and the DefinitionResponse returned by POST /v1/definitions.
// Keep in sync with server/internal/api/config/definitions.go DefinitionSummary.

export interface RuleSummary {
  id: string;
  key: string;
  name: string;
  description: string;
  companyId: string;
  createdAt: string;
}
