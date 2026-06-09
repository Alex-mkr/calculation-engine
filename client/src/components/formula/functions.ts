// Aggregate function catalogue — mirrors BUSINESS_CASE.md and the backend
// engine's allowed set. Keep in sync with server/internal/engine/*.go.

export interface FunctionDef {
  name: string;
  sig: string;
  desc: string;
}

export const FUNCTIONS: FunctionDef[] = [
  {
    name: "SUM",
    sig: "SUM({coll}, #.field)",
    desc: "Total a field across a collection.",
  },
  {
    name: "AVERAGE",
    sig: "AVERAGE({coll}, #.field)",
    desc: "Mean of a field.",
  },
  {
    name: "MIN",
    sig: "MIN({coll}, #.field)",
    desc: "Smallest value (also a scalar cap: MIN(a, b)).",
  },
  {
    name: "MAX",
    sig: "MAX({coll}, #.field)",
    desc: "Largest value.",
  },
  {
    name: "SUMIFS",
    sig: "SUMIFS({coll}, valueExpr, criteria)",
    desc: "Conditional sum.",
  },
  {
    name: "AVERAGEIFS",
    sig: "AVERAGEIFS({coll}, valueExpr, criteria)",
    desc: "Conditional mean.",
  },
  {
    name: "MINIFS",
    sig: "MINIFS({coll}, valueExpr, criteria)",
    desc: "Conditional minimum.",
  },
  {
    name: "MAXIFS",
    sig: "MAXIFS({coll}, valueExpr, criteria)",
    desc: "Conditional maximum.",
  },
];

export const FUNCTION_NAMES: string[] = FUNCTIONS.map((f) => f.name);
