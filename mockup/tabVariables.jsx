/* ===========================================================================
   Tab: Variables — CRUD for all six variable types
   =========================================================================== */
function TabVariables({ rule, onChange }) {
  const [editing, setEditing] = React.useState(null); // variable object or null
  const [confirm, setConfirm] = React.useState(null);

  const vars = rule.variables;
  const save = (v) => {
    const exists = vars.some(x => x.id === v.id);
    const next = exists ? vars.map(x => x.id === v.id ? v : x) : [...vars, v];
    onChange({ ...rule, variables: next });
    setEditing(null);
  };
  const remove = (id) => { onChange({ ...rule, variables: vars.filter(v => v.id !== id) }); setConfirm(null); };

  return (
    <div className="ce-fadein" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span className="pxl-h3">Variables</span>
          <span className="pxl-body-sm" style={{ color: 'var(--pxl-text-secondary)' }}>{vars.length} defined · these become the inputs on the Evaluate tab.</span>
        </div>
        <Button variant="primary" leftIcon={<Icon name="plus" size={16} />} onClick={() => setEditing(newVariable())}>Add variable</Button>
      </div>

      {vars.length === 0 ? (
        <Card padding="none" elevation="xs">
          <EmptyState icon="grid" title="No variables yet" message="Variables are the typed inputs your formulas and conditions read. Add the first one to get started."
            action={<Button variant="secondary" leftIcon={<Icon name="plus" size={16} />} onClick={() => setEditing(newVariable())}>Add variable</Button>} />
        </Card>
      ) : (
        <Card padding="none" elevation="xs" style={{ overflow: 'hidden' }}>
          {vars.map((v, i) => (
            <div key={v.id} className="ce-row-hover" style={{
              display: 'flex', alignItems: 'center', gap: 14, padding: '14px 18px',
              borderTop: i === 0 ? 'none' : '1px solid var(--pxl-border-subtle)',
            }}>
              <Token tone="brand">{v.key || '(unnamed)'}</Token>
              <div style={{ width: 116, flexShrink: 0 }}><TypeBadge type={v.type} /></div>
              <span className="pxl-body-sm" style={{ flex: 1, color: 'var(--pxl-text-secondary)', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {v.notes || <em style={{ color: 'var(--pxl-text-placeholder)' }}>No description</em>}
              </span>
              <VarSummary v={v} />
              {v.required
                ? <Badge variant="info">required</Badge>
                : <Badge variant="neutral">optional</Badge>}
              <div style={{ display: 'flex', gap: 2 }}>
                <IconButton ariaLabel="Edit variable" variant="ghost" onClick={() => setEditing(JSON.parse(JSON.stringify(v)))}><Icon name="edit" size={17} /></IconButton>
                <IconButton ariaLabel="Delete variable" variant="ghost" onClick={() => setConfirm(v)}><Icon name="trash" size={17} /></IconButton>
              </div>
            </div>
          ))}
        </Card>
      )}

      {editing && <VariableEditor variable={editing} existingKeys={vars.filter(v => v.id !== editing.id).map(v => v.key)} onSave={save} onClose={() => setEditing(null)} />}
      {confirm && <ConfirmDialog title="Delete variable" message={`Delete "${confirm.key}"? Conditions or formulas that reference it will need updating.`} onConfirm={() => remove(confirm.id)} onClose={() => setConfirm(null)} />}
    </div>
  );
}

function VarSummary({ v }) {
  let text = null;
  if (v.type === 'enum_string' || v.type === 'enum_float') text = `${v.options.length} options`;
  else if (v.type === 'array_string') text = `${v.elements.length} values`;
  else if (v.type === 'record_list') text = `${v.fields.length} fields`;
  if (!text) return <span style={{ width: 72, flexShrink: 0 }} />;
  return <span className="pxl-label-sm" style={{ width: 72, flexShrink: 0, color: 'var(--pxl-text-placeholder)', textAlign: 'right' }}>{text}</span>;
}

/* ---------- variable editor modal ---------- */
function VariableEditor({ variable, existingKeys, onSave, onClose }) {
  const [v, setV] = React.useState(variable);
  const set = (patch) => setV(p => ({ ...p, ...patch }));
  const [err, setErr] = React.useState('');

  const isNum = v.type === 'enum_float';
  const changeType = (type) => {
    // keep relevant sub-data; ensure arrays exist
    set({ type, options: v.options || [], elements: v.elements || [], fields: v.fields || [] });
  };

  const addOption = () => set({ options: [...v.options, { id: uid(), label: '', value: '' }] });
  const setOption = (id, patch) => set({ options: v.options.map(o => o.id === id ? { ...o, ...patch } : o) });
  const delOption = (id) => set({ options: v.options.filter(o => o.id !== id) });

  const [elInput, setElInput] = React.useState('');
  const addElement = () => { const t = elInput.trim(); if (t && !v.elements.includes(t)) { set({ elements: [...v.elements, t] }); setElInput(''); } };
  const delElement = (e) => set({ elements: v.elements.filter(x => x !== e) });

  const addField = () => set({ fields: [...v.fields, { id: uid(), key: '', type: 'float', notes: '' }] });
  const setField = (id, patch) => set({ fields: v.fields.map(f => f.id === id ? { ...f, ...patch } : f) });
  const delField = (id) => set({ fields: v.fields.filter(f => f.id !== id) });

  const submit = () => {
    const key = (v.key || '').trim();
    if (!key) return setErr('Variable key is required.');
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(key)) return setErr('Key must be a valid identifier (letters, digits, underscore; no spaces).');
    if (existingKeys.includes(key)) return setErr('A variable with this key already exists.');
    if ((v.type === 'enum_string' || v.type === 'enum_float') && v.options.some(o => o.label.trim() === '' || String(o.value).trim() === '')) return setErr('Every enum option needs a label and a value.');
    if (v.type === 'enum_float' && v.options.some(o => isNaN(Number(o.value)))) return setErr('Float-enum values must be numbers.');
    onSave({ ...v, key });
  };

  const meta = typeMeta(v.type);
  const isEnum = v.type === 'enum_string' || v.type === 'enum_float';

  return (
    <Modal
      title={existingKeys && variable.key ? 'Edit variable' : 'New variable'}
      subtitle={meta.desc}
      onClose={onClose}
      width={560}
      overflowVisible
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button variant="primary" onClick={submit}>Save variable</Button>
      </>}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16, paddingBottom: 4 }}>
        {err && <Banner variant="danger" title={err} />}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
          <Input label="Key" required placeholder="e.g. sum_insured" value={v.key} onChange={(e) => { set({ key: e.target.value }); setErr(''); }} />
          <Field label="Type" required>
            <Select options={VAR_TYPES.map(t => ({ value: t.value, label: t.label }))} value={v.type} onChange={changeType} />
          </Field>
        </div>
        <Input label="Description" placeholder="What this variable represents" value={v.notes} onChange={(e) => set({ notes: e.target.value })} />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', border: '1px solid var(--pxl-border-default)', borderRadius: 'var(--pxl-radius-md)' }}>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span className="pxl-label-semibold">Required</span>
            <span className="pxl-label-sm" style={{ color: 'var(--pxl-text-secondary)' }}>Must be supplied on evaluate, else a 422 error.</span>
          </div>
          <Switch checked={v.required} onChange={(e) => set({ required: e.target.checked })} />
        </div>

        {isEnum && (
          <Field label={`Enum options (${v.type === 'enum_float' ? 'numeric values' : 'string values'})`} caption={v.type === 'enum_float' ? 'Values are numbers used directly in formula arithmetic.' : 'Values are strings compared inside conditions.'}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 220, overflowY: 'auto' }}>
              {v.options.map(o => (
                <div key={o.id} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <Input placeholder="Label" value={o.label} onChange={(e) => setOption(o.id, { label: e.target.value })} style={{ flex: 1 }} />
                  <Input placeholder={isNum ? 'e.g. 130' : 'e.g. comprehensive'} value={o.value} onChange={(e) => setOption(o.id, { value: e.target.value })} style={{ flex: 1 }} />
                  <IconButton ariaLabel="Remove option" variant="ghost" onClick={() => delOption(o.id)}><Icon name="trash" size={16} /></IconButton>
                </div>
              ))}
              <Button variant="tertiary" size="sm" leftIcon={<Icon name="plus" size={14} />} onClick={addOption} style={{ alignSelf: 'flex-start' }}>Add option</Button>
            </div>
          </Field>
        )}

        {v.type === 'array_string' && (
          <Field label="Allowed element values" caption="The set of strings an instance can contain. Compared with IN / IS.">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {v.elements.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {v.elements.map(e => <Tag key={e} onRemove={() => delElement(e)}>{e}</Tag>)}
                </div>
              )}
              <div style={{ display: 'flex', gap: 8 }}>
                <Input placeholder="e.g. flood" value={elInput} onChange={(e) => setElInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addElement(); } }} style={{ flex: 1 }} />
                <Button variant="secondary" onClick={addElement}>Add</Button>
              </div>
            </div>
          </Field>
        )}

        {v.type === 'record_list' && (
          <Field label="Record fields" caption="Each record in the collection has these fields; aggregate them with SUM / SUMIFS / etc.">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 220, overflowY: 'auto' }}>
              {v.fields.map(f => (
                <div key={f.id} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <Input placeholder="field key (e.g. amount)" value={f.key} onChange={(e) => setField(f.id, { key: e.target.value })} style={{ flex: 1 }} />
                  <div style={{ width: 130, flexShrink: 0 }}>
                    <Select options={FIELD_TYPES} value={f.type} onChange={(val) => setField(f.id, { type: val })} />
                  </div>
                  <IconButton ariaLabel="Remove field" variant="ghost" onClick={() => delField(f.id)}><Icon name="trash" size={16} /></IconButton>
                </div>
              ))}
              <Button variant="tertiary" size="sm" leftIcon={<Icon name="plus" size={14} />} onClick={addField} style={{ alignSelf: 'flex-start' }}>Add field</Button>
            </div>
          </Field>
        )}
      </div>
    </Modal>
  );
}

Object.assign(window, { TabVariables });
