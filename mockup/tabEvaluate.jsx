/* ===========================================================================
   Tab: Evaluate — typed inputs per variable, calculate, result + trace + errors
   =========================================================================== */

function TabEvaluate({ rule }) {
  const vars = rule.variables;
  const [inputs, setInputs] = React.useState(() => initInputs(vars));
  const [out, setOut] = React.useState(null);

  React.useEffect(() => { setInputs(initInputs(vars)); setOut(null); }, [rule.id]);

  const set = (key, val) => setInputs(p => ({ ...p, [key]: val }));
  const run = () => setOut(evaluateRule(rule, inputs));
  const fillSample = () => { setInputs(sampleInputs(vars)); setOut(null); };
  const clear = () => { setInputs(initInputs(vars)); setOut(null); };

  const noVars = vars.length === 0;

  return (
    <div className="ce-fadein" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.1fr) minmax(0, 0.9fr)', gap: 20, alignItems: 'start' }}>
      {/* inputs */}
      <Card padding="lg" elevation="xs" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span className="pxl-h3">Inputs</span>
            <span className="pxl-body-sm" style={{ color: 'var(--pxl-text-secondary)' }}>Supply a value for each variable, then calculate.</span>
          </div>
          {!noVars && <Button variant="tertiary" size="sm" onClick={fillSample}>Fill sample</Button>}
        </div>

        {noVars ? (
          <EmptyState icon="settings" title="No variables to evaluate" message="Add variables on the Variables tab — they appear here as input fields." />
        ) : (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {vars.map(v => <InputControl key={v.id} v={v} value={inputs[v.key]} onChange={(val) => set(v.key, val)} />)}
            </div>
            <div style={{ display: 'flex', gap: 8, paddingTop: 4 }}>
              <Button variant="primary" leftIcon={<Icon name="barChart" size={16} />} onClick={run}>Calculate</Button>
              <Button variant="secondary" onClick={clear}>Clear</Button>
            </div>
          </>
        )}
      </Card>

      {/* result */}
      <div style={{ position: 'sticky', top: 16, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <ResultPanel out={out} />
      </div>
    </div>
  );
}

function initInputs(vars) {
  const o = {};
  vars.forEach(v => { o[v.key] = (v.type === 'array_string' || v.type === 'record_list') ? [] : ''; });
  return o;
}

function sampleInputs(vars) {
  const o = {};
  vars.forEach(v => {
    if (v.type === 'enum_string' || v.type === 'enum_float') o[v.key] = v.options[0] ? String(v.options[0].value) : '';
    else if (v.type === 'array_string') o[v.key] = [];
    else if (v.type === 'record_list') o[v.key] = [];
    else if (v.type === 'float') {
      const k = v.key.toLowerCase();
      if (/(sum|price|value|amount|spend|assured|insured|purchase|list)/.test(k)) o[v.key] = '200000';
      else if (/age/.test(k)) o[v.key] = '3';
      else if (/(claim|count|month|qty|quantity|active)/.test(k)) o[v.key] = '0';
      else o[v.key] = '100';
    }
    else o[v.key] = '';
  });
  return o;
}

/* ---------- per-variable input control ---------- */
function InputControl({ v, value, onChange }) {
  const head = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
      <span className="pxl-label-semibold">{v.key}{v.required && <span style={{ color: 'var(--pxl-text-danger)', marginLeft: 2 }}>*</span>}</span>
      <TypeBadge type={v.type} />
    </div>
  );

  if (v.type === 'enum_string' || v.type === 'enum_float') {
    return <div>{head}<Select placeholder="Select…" options={v.options.map(o => ({ value: String(o.value), label: `${o.label}  ·  ${o.value}` }))} value={String(value || '')} onChange={onChange} />{caption(v)}</div>;
  }
  if (v.type === 'array_string') {
    const toggle = (e) => { const has = (value || []).includes(e); onChange(has ? value.filter(x => x !== e) : [...(value || []), e]); };
    return <div>{head}<ChipPicker options={v.elements} selected={value || []} onToggle={toggle} emptyHint="no element values defined" />{caption(v)}</div>;
  }
  if (v.type === 'record_list') {
    return <div>{head}<RecordListInput v={v} value={value || []} onChange={onChange} />{caption(v)}</div>;
  }
  if (v.type === 'float') {
    return <div>{head}<Input type="number" placeholder="0" value={value} onChange={(e) => onChange(e.target.value)} />{caption(v)}</div>;
  }
  return <div>{head}<Input placeholder="text value" value={value} onChange={(e) => onChange(e.target.value)} />{caption(v)}</div>;
}

function caption(v) {
  if (!v.notes) return null;
  return <span className="pxl-label-sm" style={{ color: 'var(--pxl-text-secondary)', display: 'block', marginTop: 6 }}>{v.notes}</span>;
}

/* ---------- record_list input: repeatable rows ---------- */
function RecordListInput({ v, value, onChange }) {
  const fields = v.fields;
  const addRow = () => { const row = {}; fields.forEach(f => row[f.key] = ''); onChange([...value, row]); };
  const setCell = (i, key, val) => onChange(value.map((r, idx) => idx === i ? { ...r, [key]: val } : r));
  const delRow = (i) => onChange(value.filter((_, idx) => idx !== i));

  if (fields.length === 0) return <span className="pxl-body-sm" style={{ color: 'var(--pxl-text-placeholder)' }}>Define record fields on the Variables tab first.</span>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, border: '1px solid var(--pxl-border-default)', borderRadius: 'var(--pxl-radius-md)', padding: 10 }}>
      {value.length === 0 && <span className="pxl-label-sm" style={{ color: 'var(--pxl-text-placeholder)' }}>No records — add one below.</span>}
      {value.map((row, i) => (
        <div key={i} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          {fields.map(f => (
            <div key={f.id} style={{ flex: 1, minWidth: 0 }}>
              <Input size="sm" type={f.type === 'float' ? 'number' : 'text'} placeholder={f.key} value={row[f.key] ?? ''} onChange={(e) => setCell(i, f.key, e.target.value)} />
            </div>
          ))}
          <IconButton ariaLabel="Remove record" variant="ghost" onClick={() => delRow(i)}><Icon name="close" size={15} /></IconButton>
        </div>
      ))}
      <Button variant="tertiary" size="sm" leftIcon={<Icon name="plus" size={14} />} onClick={addRow} style={{ alignSelf: 'flex-start' }}>Add record</Button>
    </div>
  );
}

/* ---------- result panel ---------- */
function ResultPanel({ out }) {
  if (!out) {
    return (
      <Card padding="lg" elevation="xs" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, textAlign: 'center', padding: '40px 24px' }}>
        <div style={{ width: 48, height: 48, borderRadius: 'var(--pxl-radius-xl)', background: 'var(--pxl-surface-subtle)', display: 'grid', placeItems: 'center', color: 'var(--pxl-icon-default)' }}>
          <Icon name="barChart" size={22} />
        </div>
        <span className="pxl-label-semibold">No result yet</span>
        <span className="pxl-body-sm" style={{ color: 'var(--pxl-text-secondary)', maxWidth: 240 }}>Fill the inputs and press Calculate to run the rule.</span>
      </Card>
    );
  }

  return (
    <div className="ce-pop" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {out.ok ? (
        <Card padding="lg" elevation="sm" style={{ background: 'var(--color-background-success)', border: '1px solid var(--color-green-green300)', display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Icon name="checkCircle" size={18} color="var(--pxl-icon-success)" />
            <span className="pxl-overline" style={{ color: 'var(--pxl-text-success)' }}>Result</span>
            {out.mock && <Badge variant="warning">aggregate preview</Badge>}
          </div>
          <span style={{ fontFamily: 'var(--pxl-font-family)', fontSize: 38, lineHeight: '44px', fontWeight: 700, color: 'var(--pxl-text-default)', letterSpacing: '-0.01em' }}>{fmtNum(out.result)}</span>
          {out.mock && <span className="pxl-label-sm" style={{ color: 'var(--pxl-text-secondary)' }}>Formula uses an aggregate function — this is a mocked preview value, not a live computation.</span>}
        </Card>
      ) : (
        <Banner variant="danger" title={`422 · ${out.error}`}>
          The engine stopped before producing a result. Fix the input or rule and run again.
        </Banner>
      )}

      {out.trace && out.trace.length > 0 && (
        <Card padding="md" elevation="xs" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <span className="pxl-overline">Evaluation trace</span>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {out.trace.map((t, i) => <TraceRow key={i} t={t} />)}
            {!out.ok && <div style={{ paddingLeft: 4, display: 'flex', alignItems: 'center', gap: 6, color: 'var(--pxl-text-danger)' }}><Icon name="alertCircle" size={15} /><span className="pxl-label-sm-semibold" style={{ color: 'var(--pxl-text-danger)' }}>halted: {out.error}</span></div>}
          </div>
        </Card>
      )}
    </div>
  );
}

function TraceRow({ t }) {
  const pad = { paddingLeft: 4 + (t.depth || 0) * 16 };
  if (t.type === 'cond') {
    return (
      <div style={{ ...pad, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span className="ce-mono" style={{ fontSize: 12.5, color: 'var(--pxl-text-secondary)' }}>{t.label}</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', height: 18, padding: '0 7px', borderRadius: 999, fontSize: 11, fontWeight: 700,
          background: t.result ? 'var(--color-background-success)' : 'var(--color-background-danger)',
          color: t.result ? 'var(--pxl-text-success)' : 'var(--pxl-text-danger)' }}>{t.result ? 'true' : 'false'}</span>
      </div>
    );
  }
  if (t.type === 'path') {
    return <div style={{ ...pad, display: 'flex', alignItems: 'center', gap: 6, color: 'var(--pxl-text-placeholder)' }}>
      <Icon name="arrowRight" size={13} /><span className="pxl-label-sm-semibold" style={{ fontSize: 11, letterSpacing: '0.06em', color: 'var(--pxl-text-secondary)' }}>{t.text}</span>
    </div>;
  }
  // result
  return (
    <div style={{ ...pad, display: 'flex', flexDirection: 'column', gap: 3, padding: '6px 8px', background: 'var(--pxl-surface-subtle)', borderRadius: 'var(--pxl-radius-sm)' }}>
      <span className="ce-mono" style={{ fontSize: 12.5, color: 'var(--pxl-text-default)' }}>{t.formula || '(empty)'}</span>
      {!t.mock && t.substituted && t.substituted !== t.formula && (
        <span className="ce-mono" style={{ fontSize: 12, color: 'var(--pxl-text-secondary)' }}>= {t.substituted} = <b>{fmtNum(t.value)}</b></span>
      )}
      {t.mock && <span className="pxl-label-sm" style={{ color: 'var(--pxl-text-placeholder)' }}>aggregate preview → {fmtNum(t.value)}</span>}
    </div>
  );
}

Object.assign(window, { TabEvaluate });
