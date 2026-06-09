/* ===========================================================================
   Tab: Logic Setup — visual IF / ELSE-IF / ELSE builder with condition groups
   and leaf formulas.
   =========================================================================== */

function TabLogic({ rule, onChange }) {
  const vars = rule.variables;
  const varsByKey = React.useMemo(() => { const m = {}; vars.forEach(v => m[v.key] = v); return m; }, [vars]);
  const setLogic = (logic) => onChange({ ...rule, logic });

  const noVars = vars.length === 0;

  return (
    <div className="ce-fadein" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span className="pxl-h3">Logic setup</span>
          <span className="pxl-body-sm" style={{ color: 'var(--pxl-text-secondary)' }}>Build the rule tree: nested conditions choose which leaf formula produces the result.</span>
        </div>
      </div>

      {noVars ? (
        <Card padding="none" elevation="xs">
          <EmptyState icon="settings" title="Define variables first" message="The logic builder reads your variables to fill the condition dropdowns and formula tokens. Add a few on the Variables tab." />
        </Card>
      ) : (
        <>
          <Banner variant="info" title="How it reads">
            Each <b>IF</b> tests a condition group; if true the <b>THEN</b> result is used, otherwise the <b>ELSE</b> result. An ELSE can hold a final formula or another nested IF (an ELSE&nbsp;IF).
          </Banner>
          <RootNode node={rule.logic} vars={vars} varsByKey={varsByKey} onChange={setLogic} />
        </>
      )}
    </div>
  );
}

/* root can be a plain formula or a branch */
function RootNode({ node, vars, varsByKey, onChange }) {
  if (node.kind === 'leaf') {
    return (
      <Card padding="lg" elevation="xs" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <span className="pxl-label-semibold">Result formula</span>
          <Button variant="secondary" size="sm" leftIcon={<Icon name="plus" size={14} />}
            onClick={() => onChange({ ...newBranch(), then: newLeaf(node.formula || ''), otherwise: newLeaf('') })}>
            Add a condition
          </Button>
        </div>
        <FormulaEditor formula={node.formula} vars={vars} onChange={(formula) => onChange({ ...node, formula })} />
        <span className="pxl-label-sm" style={{ color: 'var(--pxl-text-secondary)' }}>This rule always returns this formula. Add a condition to branch the logic.</span>
      </Card>
    );
  }
  return <BranchCard node={node} vars={vars} varsByKey={varsByKey} onChange={onChange} depth={0}
    onUnwrap={() => onChange(node.then)} />;
}

/* ---------- a branch (IF / THEN / ELSE) ---------- */
function BranchCard({ node, vars, varsByKey, onChange, depth, label = 'IF', onUnwrap }) {
  const setCond = (condition) => onChange({ ...node, condition });
  const setThen = (then) => onChange({ ...node, then });
  const setElse = (otherwise) => onChange({ ...node, otherwise });
  const elseIsBranch = node.otherwise.kind === 'branch';

  return (
    <div style={{
      border: '1px solid var(--pxl-border-default)', borderRadius: 'var(--pxl-radius-lg)',
      background: 'var(--pxl-surface-card)', boxShadow: 'var(--pxl-shadow-xs)', overflow: 'hidden',
    }}>
      {/* IF header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '12px 14px', borderBottom: '1px solid var(--pxl-border-subtle)', background: 'var(--pxl-surface-subtle)' }}>
        <KeywordPill text={label} tone="brand" />
        {onUnwrap && (
          <Button variant="tertiary" size="sm" onClick={onUnwrap}>Remove condition</Button>
        )}
      </div>

      {/* condition */}
      <div style={{ padding: '14px' }}>
        <ConditionGroupEditor group={node.condition} vars={vars} varsByKey={varsByKey} onChange={setCond} depth={0} isRoot />
      </div>

      {/* THEN */}
      <ResultBlock label="THEN" tone="green" node={node.then} vars={vars} varsByKey={varsByKey} onChange={setThen} depth={depth} />

      {/* ELSE */}
      <ResultBlock label={elseIsBranch ? 'ELSE IF' : 'ELSE'} tone="neutral" node={node.otherwise} vars={vars} varsByKey={varsByKey} onChange={setElse} depth={depth} isElse />
    </div>
  );
}

/* ---------- THEN / ELSE result slot: a formula or a nested branch ---------- */
function ResultBlock({ label, tone, node, vars, varsByKey, onChange, depth, isElse }) {
  const isBranch = node.kind === 'branch';
  return (
    <div style={{ borderTop: '1px solid var(--pxl-border-subtle)', padding: '14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <KeywordPill text={label} tone={isBranch && isElse ? 'brand' : tone} />
        <Segmented size="sm"
          options={[{ value: 'leaf', label: 'Formula' }, { value: 'branch', label: 'Nested IF' }]}
          value={isBranch ? 'branch' : 'leaf'}
          onChange={(mode) => {
            if (mode === 'branch' && !isBranch) onChange({ ...newBranch(), then: newLeaf(node.formula || ''), otherwise: newLeaf('') });
            else if (mode === 'leaf' && isBranch) onChange(newLeaf(node.then && node.then.kind === 'leaf' ? node.then.formula : ''));
          }}
        />
      </div>
      {isBranch
        ? <div style={{ paddingLeft: 12, borderLeft: '2px solid var(--color-indigo-indigo200, #c7d0f5)' }}>
            <BranchCard node={node} vars={vars} varsByKey={varsByKey} onChange={onChange} depth={depth + 1} label={isElse ? 'ELSE IF' : 'IF'} />
          </div>
        : <FormulaEditor formula={node.formula} vars={vars} onChange={(formula) => onChange({ ...node, formula })} />}
    </div>
  );
}

/* ---------- condition group (AND / OR with nested groups) ---------- */
function ConditionGroupEditor({ group, vars, varsByKey, onChange, depth, isRoot, onRemove }) {
  const setChild = (id, child) => onChange({ ...group, children: group.children.map(c => c.id === id ? child : c) });
  const delChild = (id) => onChange({ ...group, children: group.children.filter(c => c.id !== id) });
  const addCmp = () => onChange({ ...group, children: [...group.children, newComparison(vars[0] ? vars[0].key : '')] });
  const addGroup = () => onChange({ ...group, children: [...group.children, newGroup(group.op === 'AND' ? 'OR' : 'AND')] });

  const accent = group.op === 'AND' ? 'var(--color-indigo-indigo400, #8a98e8)' : 'var(--color-violet-violet400, #a78bfa)';

  return (
    <div style={{
      border: `1px solid var(--pxl-border-default)`, borderLeft: `3px solid ${accent}`,
      borderRadius: 'var(--pxl-radius-md)', background: isRoot ? 'var(--pxl-surface-subtle)' : 'var(--pxl-surface-card)', padding: 12,
      display: 'flex', flexDirection: 'column', gap: 10,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Segmented size="sm" options={[{ value: 'AND', label: 'AND' }, { value: 'OR', label: 'OR' }]} value={group.op} onChange={(op) => onChange({ ...group, op })} />
          <span className="pxl-label-sm" style={{ color: 'var(--pxl-text-secondary)' }}>
            {group.op === 'AND' ? 'all must be true' : 'any may be true'}
          </span>
        </div>
        {onRemove && <IconButton ariaLabel="Remove group" variant="ghost" onClick={onRemove}><Icon name="trash" size={16} /></IconButton>}
      </div>

      {group.children.length === 0 && (
        <span className="pxl-label-sm" style={{ color: 'var(--pxl-text-placeholder)', padding: '2px 0' }}>No conditions yet — add one below.</span>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {group.children.map((c, i) => (
          <div key={c.id} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {i > 0 && <Connector op={group.op} />}
            {c.kind === 'cmp'
              ? <ComparisonRow cmp={c} vars={vars} varsByKey={varsByKey} onChange={(nc) => setChild(c.id, nc)} onRemove={() => delChild(c.id)} />
              : <ConditionGroupEditor group={c} vars={vars} varsByKey={varsByKey} onChange={(ng) => setChild(c.id, ng)} depth={depth + 1} onRemove={() => delChild(c.id)} />}
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 8 }}>
        <Button variant="tertiary" size="sm" leftIcon={<Icon name="plus" size={14} />} onClick={addCmp}>Condition</Button>
        {depth < 2 && <Button variant="tertiary" size="sm" leftIcon={<Icon name="plus" size={14} />} onClick={addGroup}>Group</Button>}
      </div>
    </div>
  );
}

function Connector({ op }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, paddingLeft: 2 }}>
      <span className="pxl-label-sm-semibold" style={{ color: op === 'AND' ? 'var(--pxl-text-brand)' : 'var(--pxl-text-highlight)', fontSize: 11, letterSpacing: '0.04em' }}>{op}</span>
      <span style={{ flex: 1, height: 1, background: 'var(--pxl-border-subtle)' }} />
    </div>
  );
}

/* ---------- single comparison row ---------- */
function ComparisonRow({ cmp, vars, varsByKey, onChange, onRemove }) {
  const v = varsByKey[cmp.variable];
  const ops = v ? opsForType(v.type) : SCALAR_OPS;

  const onVarChange = (key) => {
    const nv = varsByKey[key];
    const validOps = nv ? opsForType(nv.type) : SCALAR_OPS;
    const op = validOps.some(o => o.value === cmp.operator) ? cmp.operator : validOps[0].value;
    onChange({ ...cmp, variable: key, operator: op, value: '', list: [] });
  };

  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, background: 'var(--pxl-surface-card)', border: '1px solid var(--pxl-border-default)', borderRadius: 'var(--pxl-radius-md)', padding: 8 }}>
      <div style={{ width: 168, flexShrink: 0 }}>
        <Select placeholder="variable" options={vars.map(x => ({ value: x.key, label: x.key }))} value={cmp.variable} onChange={onVarChange} />
      </div>
      <div style={{ width: 132, flexShrink: 0 }}>
        <Select placeholder="op" options={ops} value={cmp.operator} onChange={(op) => onChange({ ...cmp, operator: op })} />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <ValueControl cmp={cmp} v={v} onChange={onChange} />
      </div>
      <IconButton ariaLabel="Remove condition" variant="ghost" onClick={onRemove}><Icon name="trash" size={16} /></IconButton>
    </div>
  );
}

function ValueControl({ cmp, v, onChange }) {
  if (!v) return <Input disabled placeholder="select a variable first" />;
  if (cmp.operator === 'IN' || cmp.operator === 'IS') {
    const toggle = (e) => { const has = cmp.list.includes(e); onChange({ ...cmp, list: has ? cmp.list.filter(x => x !== e) : [...cmp.list, e] }); };
    return (
      <div style={{ minHeight: 36, display: 'flex', alignItems: 'center', padding: '4px 0' }}>
        <ChipPicker options={v.elements} selected={cmp.list} onToggle={toggle} emptyHint="no element values defined" />
      </div>
    );
  }
  if (v.type === 'enum_string' || v.type === 'enum_float') {
    return <Select placeholder="value" options={v.options.map(o => ({ value: String(o.value), label: `${o.label}  ·  ${o.value}` }))} value={String(cmp.value)} onChange={(val) => onChange({ ...cmp, value: val })} />;
  }
  if (v.type === 'float') {
    return <Input type="number" placeholder="number" value={cmp.value} onChange={(e) => onChange({ ...cmp, value: e.target.value })} />;
  }
  if (v.type === 'array_string' || v.type === 'record_list') {
    return <Input disabled placeholder={`use IN / IS with ${typeMeta(v.type).short}`} />;
  }
  return <Input placeholder="text" value={cmp.value} onChange={(e) => onChange({ ...cmp, value: e.target.value })} />;
}

/* ---------- keyword pill (IF / THEN / ELSE) ---------- */
function KeywordPill({ text, tone }) {
  const tones = {
    brand:   { bg: 'var(--pxl-bg-brand)',  fg: '#fff' },
    green:   { bg: 'var(--pxl-bg-success)', fg: '#fff' },
    neutral: { bg: 'var(--color-gray-neutral700, #475569)', fg: '#fff' },
  };
  const t = tones[tone] || tones.neutral;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', height: 22, padding: '0 10px', borderRadius: 'var(--pxl-radius-sm)', background: t.bg, color: t.fg, fontFamily: 'var(--pxl-font-family)', fontSize: 11.5, fontWeight: 700, letterSpacing: '0.06em' }}>{text}</span>
  );
}

/* ===========================================================================
   Block-based formula editor
   The formula string is the source of truth. It is tokenized into blocks:
   variables ({key}) and functions render as interactive chips; everything else
   (numbers, operators, parens) is editable text between them.
   =========================================================================== */
const feIsChip = (t) => t.t === 'var' || t.t === 'fn';

function feTokenize(str) {
  str = str || '';
  const fnRe = new RegExp('^(' + FUNCTION_NAMES.join('|') + ')(?![A-Za-z0-9_])');
  const out = [];
  let i = 0;
  while (i < str.length) {
    if (str[i] === '{') {
      const end = str.indexOf('}', i);
      if (end !== -1) { out.push({ t: 'var', key: str.slice(i + 1, end) }); i = end + 1; continue; }
    }
    const m = str.slice(i).match(fnRe);
    if (m) {
      let p = i + m[1].length;
      while (str[p] === ' ') p++;
      if (str[p] === '(') {
        let depth = 0, q = p;
        for (; q < str.length; q++) { if (str[q] === '(') depth++; else if (str[q] === ')') { depth--; if (depth === 0) { q++; break; } } }
        out.push({ t: 'fn', name: m[1], args: str.slice(p + 1, Math.max(p + 1, q - 1)) });
        i = q; continue;
      }
      out.push({ t: 'text', value: m[1] }); i += m[1].length; continue;
    }
    let j = i, buf = '';
    while (j < str.length) {
      if (str[j] === '{') break;
      if (str.slice(j).match(fnRe)) break;
      buf += str[j]; j++;
    }
    if (j === i) { buf = str[i]; j = i + 1; }
    out.push({ t: 'text', value: buf }); i = j;
  }
  return out;
}
const feSerialize = (toks) => toks.map(t => t.t === 'var' ? `{${t.key}}` : t.t === 'fn' ? `${t.name}(${t.args || ''})` : t.value).join('');

/* ---- function argument helpers (collection / field / criteria) ---- */
const FN_IS_IFS = (name) => /IFS$/.test(name);
function feSplitTop(s) {
  const res = []; let d = 0, cur = '';
  for (const ch of (s || '')) { if (ch === '(') d++; if (ch === ')') d--; if (ch === ',' && d === 0) { res.push(cur); cur = ''; } else cur += ch; }
  res.push(cur); return res.map(x => x.trim());
}
function feParseFn(name, args) {
  const parts = feSplitTop(args);
  const coll = ((parts[0] || '').match(/\{([A-Za-z0-9_]+)\}/) || [])[1] || '';
  const c = { coll, field: '', valueField: '', critField: '', critOp: '==', critVal: '' };
  if (FN_IS_IFS(name)) {
    c.valueField = ((parts[1] || '').match(/#\.([A-Za-z0-9_]+)/) || [])[1] || '';
    const cm = (parts[2] || '').match(/#\.([A-Za-z0-9_]+)\s*(==|!=|>=|<=|>|<)\s*(.+)/);
    if (cm) { c.critField = cm[1]; c.critOp = cm[2]; c.critVal = cm[3].trim().replace(/^["']|["']$/g, ''); }
  } else {
    c.field = ((parts[1] || '').match(/#\.([A-Za-z0-9_]+)/) || [])[1] || '';
  }
  return c;
}
function feBuildFn(name, c) {
  const coll = c.coll ? `{${c.coll}}` : '{}';
  if (!FN_IS_IFS(name)) return `${coll}, #.${c.field || 'field'}`;
  const cv = (c.critVal !== '' && !isNaN(Number(c.critVal))) ? c.critVal : `"${c.critVal}"`;
  return `${coll}, #.${c.valueField || 'field'}, #.${c.critField || 'field'} ${c.critOp} ${cv}`;
}

function fePad(toks) {
  if (toks.length === 0) return [{ t: 'text', value: '' }];
  const out = [];
  if (feIsChip(toks[0])) out.push({ t: 'text', value: '' });
  toks.forEach((tk, idx) => {
    out.push(tk);
    const next = toks[idx + 1];
    if (feIsChip(tk) && (!next || feIsChip(next))) out.push({ t: 'text', value: '' });
  });
  if (feIsChip(out[out.length - 1])) out.push({ t: 'text', value: '' });
  return out;
}
function feAbsOffset(toks, idx, caret) {
  let off = 0;
  for (let k = 0; k < idx; k++) off += feSerialize([toks[k]]).length;
  return off + caret;
}
function feLocate(toks, target) {
  let off = 0;
  for (let k = 0; k < toks.length; k++) {
    const len = feSerialize([toks[k]]).length;
    if (toks[k].t === 'text' && target <= off + len) return { idx: k, caret: target - off };
    off += len;
  }
  for (let k = toks.length - 1; k >= 0; k--) if (toks[k].t === 'text') return { idx: k, caret: toks[k].value.length };
  return { idx: 0, caret: 0 };
}

/* ---- a variable / function block ---- */
function FormulaChip({ kind, label, sub, known, onOpen, onRemove }) {
  const ref = React.useRef(null);
  const [hover, setHover] = React.useState(false);
  const palette = kind === 'fn'
    ? { bg: 'var(--color-background-success)', fg: 'var(--pxl-text-success)', bd: 'var(--color-green-green300)' }
    : known
      ? { bg: 'var(--color-background-brand)', fg: 'var(--pxl-text-brand)', bd: 'var(--color-indigo-indigo300, #b4bef0)' }
      : { bg: 'var(--color-background-danger)', fg: 'var(--pxl-text-danger)', bd: 'var(--color-red-red300)' };
  return (
    <span
      ref={ref}
      className="ce-mono"
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => { e.stopPropagation(); onOpen(ref.current.getBoundingClientRect()); }}
      title={kind === 'fn' ? 'Function — click to switch' : (known ? 'Variable — click to switch' : 'Unknown variable — click to fix')}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 4, height: 24, padding: '0 4px 0 8px',
        background: palette.bg, color: palette.fg, border: `1px solid ${palette.bd}`,
        borderRadius: 'var(--pxl-radius-sm)', fontSize: 12.5, fontWeight: 600, cursor: 'pointer',
        userSelect: 'none', whiteSpace: 'nowrap',
      }}
    >
      {kind === 'fn'
        ? <span style={{ letterSpacing: '0.02em' }}>{label}<span style={{ opacity: 0.7, fontWeight: 500 }}>({sub || '…'})</span></span>
        : label}
      <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={(e) => { e.stopPropagation(); onRemove(); }}
        aria-label="Remove block"
        style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 15, height: 15, border: 'none', background: hover ? 'rgba(0,0,0,0.08)' : 'transparent', borderRadius: 3, cursor: 'pointer', color: 'inherit', padding: 0, opacity: hover ? 1 : 0.55 }}>
        <svg width="9" height="9" viewBox="0 0 14 14" fill="none"><path d="M1 1L13 13M13 1L1 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
      </button>
    </span>
  );
}

/* ---- fixed-position popover to switch a chip's value ---- */
function ChipMenu({ menu, vars, onPick, onRemove, onClose }) {
  React.useEffect(() => {
    const h = (e) => { if (!e.target.closest('[data-chipmenu]')) onClose(); };
    const k = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('mousedown', h, true);
    document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', h, true); document.removeEventListener('keydown', k); };
  }, [onClose]);

  const items = menu.kind === 'var'
    ? vars.map(v => ({ value: v.key, label: v.key, sub: typeMeta(v.type).short }))
    : FUNCTIONS.map(f => ({ value: f.name, label: f.name, sub: f.sig }));

  const left = Math.min(menu.rect.left, window.innerWidth - 280);
  const top = Math.min(menu.rect.bottom + 4, window.innerHeight - 320);

  return ReactDOM.createPortal(
    <div data-chipmenu style={{
      position: 'fixed', top, left, zIndex: 300, width: 264, maxHeight: 300, overflowY: 'auto',
      background: 'var(--pxl-surface-card)', border: '1px solid var(--pxl-border-default)',
      borderRadius: 'var(--pxl-radius-md)', boxShadow: 'var(--pxl-shadow-md)', padding: 4,
    }}>
      <div className="pxl-overline" style={{ padding: '6px 8px 4px' }}>{menu.kind === 'var' ? 'Switch variable' : 'Switch function'}</div>
      {items.length === 0 && <div className="pxl-label-sm" style={{ padding: '6px 8px', color: 'var(--pxl-text-placeholder)' }}>None defined</div>}
      {items.map(it => (
        <button key={it.value} type="button" className="ce-row-hover"
          onClick={() => onPick(it.value)}
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, width: '100%', padding: '7px 8px', border: 'none', background: 'transparent', borderRadius: 'var(--pxl-radius-sm)', cursor: 'pointer', textAlign: 'left' }}>
          <span className="ce-mono" style={{ fontSize: 12.5, color: 'var(--pxl-text-default)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{it.label}</span>
          <span className="pxl-label-sm" style={{ color: 'var(--pxl-text-placeholder)', flexShrink: 0 }}>{it.sub}</span>
        </button>
      ))}
      <div style={{ height: 1, background: 'var(--pxl-border-subtle)', margin: '4px 0' }} />
      <button type="button" className="ce-row-hover" onClick={onRemove}
        style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '7px 8px', border: 'none', background: 'transparent', borderRadius: 'var(--pxl-radius-sm)', cursor: 'pointer', color: 'var(--pxl-text-danger)' }}>
        <Icon name="trash" size={15} /><span className="pxl-label-sm-semibold" style={{ color: 'var(--pxl-text-danger)' }}>Remove block</span>
      </button>
    </div>,
    document.body
  );
}

/* ---- fixed-position popover to configure a function's parameters ---- */
function FnConfigMenu({ menu, token, vars, onChangeArgs, onRemove, onClose }) {
  React.useEffect(() => {
    const h = (e) => { if (!e.target.closest('[data-chipmenu]') && !e.target.closest('[role="listbox"]')) onClose(); };
    const k = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('mousedown', h, true);
    document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', h, true); document.removeEventListener('keydown', k); };
  }, [onClose]);

  const name = token.name;
  const isIfs = FN_IS_IFS(name);
  const c = feParseFn(name, token.args);
  const recordVars = vars.filter(v => v.type === 'record_list');
  const collVar = recordVars.find(v => v.key === c.coll);
  const fields = collVar ? collVar.fields : [];
  const fieldOpts = fields.map(f => ({ value: f.key, label: `${f.key} · ${f.type}` }));

  const set = (patch) => onChangeArgs(feBuildFn(name, { ...c, ...patch }));

  const left = Math.min(menu.rect.left, window.innerWidth - 320);
  const top = Math.min(menu.rect.bottom + 4, window.innerHeight - 360);

  return ReactDOM.createPortal(
    <div data-chipmenu style={{
      position: 'fixed', top, left, zIndex: 300, width: 300,
      background: 'var(--pxl-surface-card)', border: '1px solid var(--pxl-border-default)',
      borderRadius: 'var(--pxl-radius-md)', boxShadow: 'var(--pxl-shadow-md)', padding: 12,
      display: 'flex', flexDirection: 'column', gap: 12,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Token tone="green">{name}</Token>
        <span className="pxl-label-sm" style={{ color: 'var(--pxl-text-secondary)' }}>{isIfs ? 'conditional aggregate' : 'aggregate'}</span>
      </div>

      {recordVars.length === 0 && (
        <span className="pxl-label-sm" style={{ color: 'var(--pxl-text-danger)' }}>No record-list variables yet. Add one on the Variables tab to aggregate over.</span>
      )}

      <Field label="Collection">
        <Select placeholder="record list…" options={recordVars.map(v => ({ value: v.key, label: v.key }))} value={c.coll} onChange={(val) => set({ coll: val, field: '', valueField: '', critField: '' })} />
      </Field>

      {!isIfs ? (
        <Field label="Field to aggregate">
          <Select placeholder="field…" options={fieldOpts} value={c.field} onChange={(val) => set({ field: val })} />
        </Field>
      ) : (
        <>
          <Field label="Value field (summed/averaged)">
            <Select placeholder="field…" options={fieldOpts} value={c.valueField} onChange={(val) => set({ valueField: val })} />
          </Field>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span className="pxl-label-semibold">Criteria</span>
            <div style={{ display: 'flex', gap: 6 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <Select placeholder="field" options={fieldOpts} value={c.critField} onChange={(val) => set({ critField: val })} />
              </div>
              <div style={{ width: 78, flexShrink: 0 }}>
                <Select options={SCALAR_OPS.map(o => ({ value: o.value, label: o.value }))} value={c.critOp} onChange={(val) => set({ critOp: val })} />
              </div>
            </div>
            <Input placeholder="value (e.g. approved or 100)" value={c.critVal} onChange={(e) => set({ critVal: e.target.value })} />
          </div>
        </>
      )}

      <div style={{ height: 1, background: 'var(--pxl-border-subtle)' }} />
      <button type="button" className="ce-row-hover" onClick={onRemove}
        style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 6px', border: 'none', background: 'transparent', borderRadius: 'var(--pxl-radius-sm)', cursor: 'pointer', color: 'var(--pxl-text-danger)' }}>
        <Icon name="trash" size={15} /><span className="pxl-label-sm-semibold" style={{ color: 'var(--pxl-text-danger)' }}>Remove function</span>
      </button>
    </div>,
    document.body
  );
}

function FormulaEditor({ formula, vars, onChange }) {
  const tokens = fePad(feTokenize(formula));
  const inputRefs = React.useRef({});
  const focusRef = React.useRef({ idx: 0, caret: 0 });
  const pendingFocus = React.useRef(null);
  const [menu, setMenu] = React.useState(null);
  const [showFns, setShowFns] = React.useState(false);

  React.useLayoutEffect(() => {
    if (pendingFocus.current != null) {
      const { idx, caret } = pendingFocus.current;
      const el = inputRefs.current[idx];
      if (el) { el.focus(); const p = caret == null ? el.value.length : caret; try { el.setSelectionRange(p, p); } catch (e) {} }
      pendingFocus.current = null;
    }
  });

  const onTextChange = (idx, value) => {
    const toks = tokens.map(t => ({ ...t }));
    toks[idx] = { t: 'text', value };
    onChange(feSerialize(toks));
  };

  const onTextKeyDown = (idx, e) => {
    const el = e.target;
    if (e.key === 'Backspace' && el.selectionStart === 0 && el.selectionEnd === 0 && idx > 0) {
      e.preventDefault();
      const toks = tokens.map(t => ({ ...t }));
      const off = feAbsOffset(tokens, idx - 1, 0); // where the removed chip began
      toks.splice(idx - 1, 1);
      const str = feSerialize(toks);
      pendingFocus.current = feLocate(fePad(feTokenize(str)), off);
      onChange(str);
    }
  };

  const removeAt = (idx) => {
    const toks = tokens.map(t => ({ ...t }));
    const off = feAbsOffset(tokens, idx, 0);
    toks.splice(idx, 1);
    const str = feSerialize(toks);
    pendingFocus.current = feLocate(fePad(feTokenize(str)), off);
    setMenu(null);
    onChange(str);
  };

  const pickChip = (idx, kind, value) => {
    const toks = tokens.map(t => ({ ...t }));
    toks[idx] = kind === 'var' ? { t: 'var', key: value } : { t: 'fn', name: value };
    setMenu(null);
    onChange(feSerialize(toks));
  };

  const updateFnArgs = (idx, newArgs) => {
    const toks = tokens.map(t => ({ ...t }));
    toks[idx] = { t: 'fn', name: toks[idx].name, args: newArgs };
    onChange(feSerialize(toks));
  };

  const insert = (str) => {
    const cur = formula || '';
    const f = focusRef.current;
    let off;
    if (f && f.idx != null && tokens[f.idx] && tokens[f.idx].t === 'text') {
      off = feAbsOffset(tokens, f.idx, f.caret != null ? Math.min(f.caret, tokens[f.idx].value.length) : tokens[f.idx].value.length);
    } else off = cur.length;
    const next = cur.slice(0, off) + str + cur.slice(off);
    pendingFocus.current = feLocate(fePad(feTokenize(next)), off + str.length);
    onChange(next);
  };

  const insertFn = (name) => {
    const rl = vars.find(v => v.type === 'record_list');
    const f0 = rl && rl.fields[0] ? rl.fields[0].key : '';
    const c = { coll: rl ? rl.key : '', field: f0, valueField: f0, critField: f0, critOp: '==', critVal: '' };
    insert(`${name}(${feBuildFn(name, c)})`);
  };

  const lastTextIdx = () => { for (let k = tokens.length - 1; k >= 0; k--) if (tokens[k].t === 'text') return k; return 0; };
  const empty = tokens.length === 1 && tokens[0].t === 'text' && tokens[0].value === '';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div
        className="ce-formula-box"
        onMouseDown={(e) => { if (e.target === e.currentTarget) { const i = lastTextIdx(); const el = inputRefs.current[i]; if (el) { e.preventDefault(); el.focus(); el.setSelectionRange(el.value.length, el.value.length); } } }}
        style={{
          display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 4, minHeight: 44, padding: '8px 10px',
          border: '1px solid var(--pxl-border-default)', borderBottomWidth: 1.5, borderRadius: 'var(--pxl-radius-sm)',
          background: 'var(--pxl-surface-card)', cursor: 'text',
        }}
      >
        {tokens.map((tk, idx) => {
          if (tk.t === 'var') {
            const known = vars.some(v => v.key === tk.key);
            return <FormulaChip key={idx} kind="var" label={tk.key || '?'} known={known}
              onOpen={(rect) => setMenu({ idx, kind: 'var', rect })} onRemove={() => removeAt(idx)} />;
          }
          if (tk.t === 'fn') {
            const cfg = feParseFn(tk.name, tk.args);
            const sub = FN_IS_IFS(tk.name) ? `${cfg.coll || '?'} · ${cfg.valueField || '?'}` : `${cfg.coll || '?'} · ${cfg.field || '?'}`;
            return <FormulaChip key={idx} kind="fn" label={tk.name} sub={sub} known
              onOpen={(rect) => setMenu({ idx, kind: 'fn', rect })} onRemove={() => removeAt(idx)} />;
          }
          return (
            <input
              key={idx}
              ref={(el) => { inputRefs.current[idx] = el; }}
              value={tk.value}
              placeholder={empty ? 'Type numbers & operators · insert variables below' : ''}
              onChange={(e) => onTextChange(idx, e.target.value)}
              onKeyDown={(e) => onTextKeyDown(idx, e)}
              onFocus={(e) => { focusRef.current = { idx, caret: e.target.selectionStart }; }}
              onClick={(e) => { focusRef.current = { idx, caret: e.target.selectionStart }; }}
              onKeyUp={(e) => { focusRef.current = { idx, caret: e.target.selectionStart }; }}
              className="ce-mono"
              spellCheck={false}
              size={Math.max(tk.value.length, 1)}
              style={{
                border: 'none', outline: 'none', background: 'transparent', fontSize: 13.5, lineHeight: '24px',
                color: 'var(--pxl-text-default)', padding: 0, minWidth: empty ? '70%' : '6px',
                fontFamily: 'inherit',
              }}
            />
          );
        })}
      </div>

      {menu && menu.kind === 'var' && (
        <ChipMenu menu={menu} vars={vars}
          onPick={(value) => pickChip(menu.idx, menu.kind, value)}
          onRemove={() => removeAt(menu.idx)}
          onClose={() => setMenu(null)} />
      )}
      {menu && menu.kind === 'fn' && tokens[menu.idx] && tokens[menu.idx].t === 'fn' && (
        <FnConfigMenu menu={menu} token={tokens[menu.idx]} vars={vars}
          onChangeArgs={(args) => updateFnArgs(menu.idx, args)}
          onRemove={() => removeAt(menu.idx)}
          onClose={() => setMenu(null)} />
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        <span className="pxl-label-sm" style={{ color: 'var(--pxl-text-placeholder)', marginRight: 2 }}>Insert:</span>
        {vars.map(v => {
          const numeric = v.type === 'float' || v.type === 'enum_float';
          return <Token key={v.id} tone={numeric ? 'brand' : 'neutral'} onClick={() => insert(`{${v.key}}`)} title={`${typeMeta(v.type).short} · click to insert as a block`}>{v.key}</Token>;
        })}
        <span style={{ width: 1, height: 18, background: 'var(--pxl-border-default)', margin: '0 2px' }} />
        {['+', '−', '×', '÷', '^', '(', ')'].map((s) => {
          const map = { '−': ' - ', '×': ' * ', '÷': ' / ', '+': ' + ' };
          return <Token key={s} onClick={() => insert(map[s] || s)}>{s}</Token>;
        })}
        <button type="button" onClick={() => setShowFns(s => !s)} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--pxl-text-link)', fontFamily: 'var(--pxl-font-family)', fontSize: 12, fontWeight: 600 }}>
          <Icon name="pieChart" size={13} /> Functions <Icon name={showFns ? 'chevronUp' : 'chevronDown'} size={13} />
        </button>
      </div>
      {showFns && (
        <div className="ce-fadein" style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: 10, background: 'var(--pxl-surface-subtle)', borderRadius: 'var(--pxl-radius-md)', border: '1px solid var(--pxl-border-subtle)' }}>
          {FUNCTIONS.map(f => (
            <div key={f.name} className="ce-row-hover" onClick={() => insertFn(f.name)} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '4px 6px', borderRadius: 'var(--pxl-radius-sm)', cursor: 'pointer' }}>
              <Token tone="green">{f.name}</Token>
              <span className="ce-mono" style={{ fontSize: 12, color: 'var(--pxl-text-secondary)' }}>{f.sig}</span>
              <span className="pxl-label-sm" style={{ color: 'var(--pxl-text-placeholder)', marginLeft: 'auto' }}>{f.desc}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

Object.assign(window, { TabLogic });
