/* ===========================================================================
   Calculation Engine — data model, seed data, and the (mock + scalar) evaluator
   Exposed on window so every babel script can read it.
   =========================================================================== */

const uid = () => Math.random().toString(36).slice(2, 9);

/* ---- variable type catalogue ---- */
const VAR_TYPES = [
  { value: 'string',       label: 'String',          short: 'string',       desc: 'Free-text value, compared in conditions.' },
  { value: 'float',        label: 'Float',           short: 'float',        desc: 'Decimal number, used directly in arithmetic.' },
  { value: 'array_string', label: 'Array of strings',short: 'array_string', desc: 'A list of selectable string values. Use IN / IS in conditions.' },
  { value: 'enum_string',  label: 'Enum (string)',   short: 'enum · string',desc: 'Pick-one; the value is a string, compared in conditions.' },
  { value: 'enum_float',   label: 'Enum (float)',    short: 'enum · float', desc: 'Pick-one; the value is a number, consumed directly in formulas.' },
  { value: 'record_list',  label: 'Record list',     short: 'record_list',  desc: 'A collection of records. Aggregate with SUM / SUMIFS / etc.' },
];
const typeMeta = (t) => VAR_TYPES.find(v => v.value === t) || VAR_TYPES[0];

const FIELD_TYPES = [
  { value: 'float', label: 'Float' },
  { value: 'string', label: 'String' },
];

/* ---- operators ---- */
const SCALAR_OPS = [
  { value: '==', label: '== (equals)' },
  { value: '!=', label: '!= (not equal)' },
  { value: '>',  label: '> (greater than)' },
  { value: '>=', label: '>= (at least)' },
  { value: '<',  label: '< (less than)' },
  { value: '<=', label: '<= (at most)' },
];
const ARRAY_OPS = [
  { value: 'IN', label: 'IN (contains any of)' },
  { value: 'IS', label: 'IS (contains all of)' },
];
const opsForType = (t) => (t === 'array_string' ? ARRAY_OPS : SCALAR_OPS);

/* ---- aggregate / function reference (for the formula palette) ---- */
const FUNCTIONS = [
  { name: 'SUM',        sig: 'SUM({coll}, #.field)',                       desc: 'Total a field across a collection.' },
  { name: 'AVERAGE',    sig: 'AVERAGE({coll}, #.field)',                   desc: 'Mean of a field.' },
  { name: 'MIN',        sig: 'MIN({coll}, #.field)',                       desc: 'Smallest value (also a scalar cap: MIN(a, b)).' },
  { name: 'MAX',        sig: 'MAX({coll}, #.field)',                       desc: 'Largest value.' },
  { name: 'SUMIFS',     sig: 'SUMIFS({coll}, valueExpr, criteria)',        desc: 'Conditional sum.' },
  { name: 'AVERAGEIFS', sig: 'AVERAGEIFS({coll}, valueExpr, criteria)',    desc: 'Conditional mean.' },
  { name: 'MINIFS',     sig: 'MINIFS({coll}, valueExpr, criteria)',        desc: 'Conditional minimum.' },
  { name: 'MAXIFS',     sig: 'MAXIFS({coll}, valueExpr, criteria)',        desc: 'Conditional maximum.' },
];
const FUNCTION_NAMES = FUNCTIONS.map(f => f.name);

/* ---- node / condition factories ---- */
const newComparison = (variable = '') => ({ id: uid(), kind: 'cmp', variable, operator: '==', value: '', list: [] });
const newGroup = (op = 'AND') => ({ id: uid(), kind: 'group', op, children: [] });
const newLeaf = (formula = '') => ({ id: uid(), kind: 'leaf', formula });
const newBranch = () => ({ id: uid(), kind: 'branch', condition: newGroup('AND'), then: newLeaf(''), otherwise: newLeaf('') });

const newVariable = (over = {}) => ({
  id: uid(), key: '', type: 'float', required: true, notes: '',
  options: [], elements: [], fields: [], ...over,
});

/* ===========================================================================
   SEED — Case 1: Vehicle Insurance Premium  (the one fully-worked example)
   =========================================================================== */
function seedVehicleRule() {
  const vars = [
    newVariable({ key: 'sum_insured',  type: 'float', required: true,  notes: 'Vehicle value / sum insured' }),
    newVariable({ key: 'vehicle_age',  type: 'float', required: true,  notes: 'Years since manufacture' }),
    newVariable({ key: 'claims_count', type: 'float', required: true,  notes: 'At-fault claims in last 3 years' }),
    newVariable({ key: 'coverage_type', type: 'enum_string', required: true, notes: 'Cover level — used in conditions',
      options: [ { id: uid(), label: 'Comprehensive', value: 'comprehensive' }, { id: uid(), label: 'Third Party Only', value: 'third_party' } ] }),
    newVariable({ key: 'region', type: 'enum_float', required: true, notes: 'Region loading (percent points) — used in formula',
      options: [ { id: uid(), label: 'Metro / High Risk', value: '130' }, { id: uid(), label: 'Urban', value: '110' }, { id: uid(), label: 'Rural / Low Risk', value: '100' } ] }),
    newVariable({ key: 'addons', type: 'array_string', required: false, notes: 'Selected optional add-ons',
      elements: ['roadside', 'windscreen', 'flood'] }),
  ];

  // group: claims_count >= 2  OR  ( vehicle_age > 12 AND addons IN ("flood") )
  const innerAnd = { ...newGroup('AND'), children: [
    { ...newComparison('vehicle_age'), operator: '>', value: '12' },
    { ...newComparison('addons'), operator: 'IN', list: ['flood'] },
  ]};
  const orGroup = { ...newGroup('OR'), children: [
    { ...newComparison('claims_count'), operator: '>=', value: '2' },
    innerAnd,
  ]};

  const compElse = {
    ...newBranch(),
    condition: orGroup,
    then: newLeaf('{sum_insured} * 0.025 * ({region} / 100) * 1.25'),
    otherwise: newLeaf('{sum_insured} * 0.025 * ({region} / 100)'),
  };

  const root = {
    ...newBranch(),
    condition: { ...newGroup('AND'), children: [ { ...newComparison('coverage_type'), operator: '==', value: 'third_party' } ] },
    then: newLeaf('{region} * 10'),
    otherwise: compElse,
  };

  return {
    id: uid(),
    companyId: 'CMP-1001',
    name: 'Vehicle Insurance Premium',
    description: 'Annual motor premium. Third-party is a flat regional rate; comprehensive applies a base rate scaled by the region loading, with a high-risk surcharge.',
    variables: vars,
    logic: root,
    updatedAt: 'Today',
  };
}

/* a few additional rows so the table reads like a real workspace (logic left empty) */
function seedStubRules() {
  return [
    { id: uid(), companyId: 'CMP-1001', name: 'Health + Life Premium', description: 'Selects a premium by plan, age band and smoker status; combined plan adds life + health parts.', variables: [], logic: newLeaf(''), updatedAt: '2 days ago' },
    { id: uid(), companyId: 'CMP-2044', name: 'Discount & Quotation', description: 'Order total with segment factor and a promo discount applied as a float enum.', variables: [], logic: newLeaf(''), updatedAt: '5 days ago' },
    { id: uid(), companyId: 'CMP-2044', name: 'Fleet Insurance (aggregate)', description: 'Sums comprehensive premiums across a fleet record-list, with a >10k fleet discount.', variables: [], logic: newLeaf(''), updatedAt: '1 week ago' },
  ];
}

function seedRules() {
  return [ seedVehicleRule(), ...seedStubRules() ];
}

/* ===========================================================================
   EVALUATOR
   - Validates inputs (422-style errors).
   - Walks the IF/ELSE tree, recording a trace.
   - Real arithmetic for scalar formulas; aggregate formulas return a
     deterministic mock preview (flagged), per the "mock only" scope.
   =========================================================================== */

function fmtNum(n) {
  if (n == null || isNaN(n)) return String(n);
  const r = Math.round(n * 100) / 100;
  return r.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

class EngineError extends Error { constructor(msg) { super(msg); this.is422 = true; } }

function coerceVarValue(v, raw) {
  // returns the value to use in conditions / formulas, validating membership
  if (v.type === 'enum_float') {
    if (raw === '' || raw == null) throw new EngineError(`Missing required variable \`${v.key}\``);
    const opt = v.options.find(o => String(o.value) === String(raw));
    if (!opt) throw new EngineError(`\`${raw}\` is not a member of \`${v.key}\` options`);
    return Number(opt.value);
  }
  if (v.type === 'enum_string') {
    if (raw === '' || raw == null) throw new EngineError(`Missing required variable \`${v.key}\``);
    const opt = v.options.find(o => String(o.value) === String(raw));
    if (!opt) throw new EngineError(`\`${raw}\` is not a member of \`${v.key}\` options`);
    return opt.value;
  }
  if (v.type === 'array_string') return Array.isArray(raw) ? raw : [];
  if (v.type === 'record_list') return Array.isArray(raw) ? raw : [];
  if (v.type === 'float') {
    if (raw === '' || raw == null) throw new EngineError(`Missing required variable \`${v.key}\``);
    const n = Number(raw);
    if (isNaN(n)) throw new EngineError(`\`${v.key}\` must be a number`);
    return n;
  }
  // string
  if (raw === '' || raw == null) throw new EngineError(`Missing required variable \`${v.key}\``);
  return raw;
}

function evalComparison(cmp, ctx) {
  const v = ctx.varsByKey[cmp.variable];
  if (!v) throw new EngineError(`Condition refers to unknown variable \`${cmp.variable || '—'}\``);
  const left = ctx.values[cmp.variable];
  let result, detail;
  if (cmp.operator === 'IN' || cmp.operator === 'IS') {
    const arr = Array.isArray(left) ? left : [];
    const list = cmp.list || [];
    if (cmp.operator === 'IN') result = list.some(x => arr.includes(x));
    else result = list.every(x => arr.includes(x));
    detail = `[${arr.join(', ') || '∅'}] ${cmp.operator} (${list.join(', ')})`;
  } else {
    const rhsVar = v.type === 'enum_float' || v.type === 'float';
    const rv = rhsVar ? Number(cmp.value) : cmp.value;
    const lv = left;
    switch (cmp.operator) {
      case '==': result = String(lv) === String(rv); break;
      case '!=': result = String(lv) !== String(rv); break;
      case '>':  result = Number(lv) >  Number(rv); break;
      case '>=': result = Number(lv) >= Number(rv); break;
      case '<':  result = Number(lv) <  Number(rv); break;
      case '<=': result = Number(lv) <= Number(rv); break;
      default: result = false;
    }
    const disp = (v.type === 'enum_string' || v.type === 'string') ? `"${lv}" ${cmp.operator} "${rv}"` : `${lv} ${cmp.operator} ${rv}`;
    detail = disp;
  }
  return { result, detail };
}

function evalCondition(node, ctx) {
  if (node.kind === 'cmp') {
    const { result, detail } = evalComparison(node, ctx);
    return { result, label: detail };
  }
  // group
  const kids = node.children || [];
  if (kids.length === 0) return { result: true, label: '(empty group → true)' };
  const parts = kids.map(c => evalCondition(c, ctx));
  const result = node.op === 'AND' ? parts.every(p => p.result) : parts.some(p => p.result);
  const label = parts.map(p => p.label).join(`  ${node.op}  `);
  return { result, label: `(${label})` };
}

function evalFormula(formula, ctx) {
  const f = (formula || '').trim();
  if (!f) throw new EngineError('Formula is empty');
  const usesFn = FUNCTION_NAMES.some(n => new RegExp(`\\b${n}\\s*\\(`).test(f));
  if (usesFn) {
    // mock preview for aggregate formulas (real aggregation is out of scope)
    let seed = 0;
    Object.values(ctx.rawInputs).forEach(val => {
      if (Array.isArray(val)) val.forEach(r => { if (r && typeof r === 'object') Object.values(r).forEach(x => { const n = Number(x); if (!isNaN(n)) seed += n; }); });
      else { const n = Number(val); if (!isNaN(n)) seed += n; }
    });
    const mock = Math.round((seed * 0.9 + 100) * 100) / 100;
    return { value: mock, mock: true, substituted: f };
  }
  // scalar: substitute {var} → numeric value
  let sub = f.replace(/\{(\w+)\}/g, (m, k) => {
    const v = ctx.varsByKey[k];
    if (!v) throw new EngineError(`Formula refers to unknown variable \`${k}\``);
    const val = ctx.values[k];
    if (typeof val !== 'number') throw new EngineError(`\`${k}\` is not numeric and can't be used in arithmetic`);
    return `(${val})`;
  });
  const substituted = sub;
  sub = sub.replace(/\^/g, '**');
  if (!/^[-+*/().\d\s]|\*\*/.test(sub) || /[a-zA-Z]/.test(sub.replace(/\*\*/g, ''))) {
    throw new EngineError('Formula contains unsupported tokens');
  }
  let value;
  try { value = Function('"use strict";return (' + sub + ')')(); }
  catch (e) { throw new EngineError('Could not evaluate the formula expression'); }
  if (!isFinite(value)) throw new EngineError('Division by zero (denominator evaluates to 0)');
  return { value, mock: false, substituted };
}

function evalNode(node, ctx, trace, depth) {
  if (node.kind === 'leaf') {
    const r = evalFormula(node.formula, ctx);
    trace.push({ type: 'result', depth, formula: node.formula, substituted: r.substituted, value: r.value, mock: r.mock });
    return r.value;
  }
  // branch
  const cond = evalCondition(node.condition, ctx);
  trace.push({ type: 'cond', depth, label: cond.label, result: cond.result });
  if (cond.result) {
    trace.push({ type: 'path', depth, text: 'THEN' });
    return evalNode(node.then, ctx, trace, depth + 1);
  }
  trace.push({ type: 'path', depth, text: node.otherwise.kind === 'branch' ? 'ELSE IF' : 'ELSE' });
  return evalNode(node.otherwise, ctx, trace, depth + 1);
}

function evaluateRule(rule, rawInputs) {
  const trace = [];
  try {
    const varsByKey = {};
    rule.variables.forEach(v => { varsByKey[v.key] = v; });

    // validate + coerce required variables actually referenced are present
    const values = {};
    rule.variables.forEach(v => {
      const raw = rawInputs[v.key];
      const empty = raw === '' || raw == null || (Array.isArray(raw) && raw.length === 0);
      if (v.required && empty && v.type !== 'array_string' && v.type !== 'record_list') {
        throw new EngineError(`Missing required variable \`${v.key}\``);
      }
      values[v.key] = coerceVarValue(v, raw);
    });

    const ctx = { varsByKey, values, rawInputs };
    const result = evalNode(rule.logic, ctx, trace, 0);
    return { ok: true, result, trace, mock: trace.some(t => t.type === 'result' && t.mock) };
  } catch (e) {
    return { ok: false, error: e.is422 ? e.message : 'Unexpected error: ' + e.message, code: 422, trace };
  }
}

Object.assign(window, {
  uid, VAR_TYPES, typeMeta, FIELD_TYPES, SCALAR_OPS, ARRAY_OPS, opsForType,
  FUNCTIONS, FUNCTION_NAMES,
  newComparison, newGroup, newLeaf, newBranch, newVariable,
  seedRules, seedVehicleRule, evaluateRule, fmtNum,
});
