/* ===========================================================================
   RulesList — root table of rules + create-rule modal
   =========================================================================== */
function RulesList({ rules, onOpen, onCreate, onDelete }) {
  const [creating, setCreating] = React.useState(false);
  const [confirm, setConfirm] = React.useState(null);
  const [query, setQuery] = React.useState('');

  const filtered = rules.filter(r => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (r.name + ' ' + r.companyId + ' ' + r.description).toLowerCase().includes(q);
  });

  return (
    <div style={{ minHeight: '100%', background: 'var(--pxl-surface-subtle)' }}>
      {/* product header strip */}
      <div style={{ background: 'var(--pxl-surface-card)', borderBottom: '1px solid var(--pxl-border-default)' }}>
        <div style={{ maxWidth: 1100, margin: '0 auto', padding: '16px 32px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 32, height: 32, borderRadius: 'var(--pxl-radius-md)', background: 'var(--pxl-bg-brand)', display: 'grid', placeItems: 'center', color: '#fff', flexShrink: 0 }}>
            <span className="ce-mono" style={{ fontWeight: 700, fontSize: 14 }}>fx</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span className="pxl-label-semibold" style={{ lineHeight: '18px' }}>Calculation Engine</span>
            <span className="pxl-label-sm" style={{ color: 'var(--pxl-text-secondary)' }}>Rule configuration</span>
          </div>
        </div>
      </div>

      <div style={{ maxWidth: 1100, margin: '0 auto', padding: '32px 32px 64px' }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, marginBottom: 20 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span className="pxl-h1">Rules</span>
            <span className="pxl-body" style={{ color: 'var(--pxl-text-secondary)' }}>{rules.length} calculation {rules.length === 1 ? 'rule' : 'rules'} across your companies.</span>
          </div>
          <Button variant="primary" leftIcon={<Icon name="plus" size={16} />} onClick={() => setCreating(true)}>Create rule</Button>
        </div>

        <div style={{ marginBottom: 14, maxWidth: 320 }}>
          <Input placeholder="Search rules…" value={query} onChange={(e) => setQuery(e.target.value)} prefix={<Icon name="search" size={16} />} />
        </div>

        <Card padding="none" elevation="xs" style={{ overflow: 'hidden' }}>
          {/* table header */}
          <div style={{ display: 'grid', gridTemplateColumns: '150px 1fr 1.4fr 96px', gap: 16, padding: '12px 20px', borderBottom: '1px solid var(--pxl-border-default)', background: 'var(--pxl-surface-subtle)' }}>
            {['Company ID', 'Rule name', 'Description', 'Action'].map((h, i) => (
              <span key={h} className="pxl-overline" style={{ textAlign: i === 3 ? 'right' : 'left' }}>{h}</span>
            ))}
          </div>

          {filtered.length === 0 ? (
            <EmptyState icon="fileText" title={query ? 'No matching rules' : 'No rules yet'} message={query ? 'Try a different search term.' : 'Create your first calculation rule to define its variables and logic.'}
              action={!query && <Button variant="secondary" leftIcon={<Icon name="plus" size={16} />} onClick={() => setCreating(true)}>Create rule</Button>} />
          ) : filtered.map((r, i) => (
            <div key={r.id} className="ce-row-hover" onClick={() => onOpen(r.id)} style={{
              display: 'grid', gridTemplateColumns: '150px 1fr 1.4fr 96px', gap: 16, alignItems: 'center',
              padding: '16px 20px', borderTop: i === 0 ? 'none' : '1px solid var(--pxl-border-subtle)', cursor: 'pointer',
            }}>
              <Token tone="neutral">{r.companyId}</Token>
              <span className="pxl-label-semibold" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.name}</span>
              <span className="pxl-body-sm" style={{ color: 'var(--pxl-text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.description || '—'}</span>
              <div style={{ display: 'flex', gap: 2, justifyContent: 'flex-end' }} onClick={(e) => e.stopPropagation()}>
                <Tooltip label="Edit"><IconButton ariaLabel="Edit rule" variant="ghost" onClick={() => onOpen(r.id)}><Icon name="edit" size={17} /></IconButton></Tooltip>
                <Tooltip label="Delete"><IconButton ariaLabel="Delete rule" variant="ghost" onClick={() => setConfirm(r)}><Icon name="trash" size={17} /></IconButton></Tooltip>
              </div>
            </div>
          ))}
        </Card>
      </div>

      {creating && <CreateRuleModal onClose={() => setCreating(false)} onCreate={(data) => { setCreating(false); onCreate(data); }} />}
      {confirm && <ConfirmDialog title="Delete rule" message={`Delete "${confirm.name}"? This removes its variables and logic permanently.`} onConfirm={() => { onDelete(confirm.id); setConfirm(null); }} onClose={() => setConfirm(null)} />}
    </div>
  );
}

/* ---------- create rule modal ---------- */
function CreateRuleModal({ onClose, onCreate }) {
  const [companyId, setCompanyId] = React.useState('');
  const [name, setName] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [err, setErr] = React.useState('');

  const submit = () => {
    if (!companyId.trim()) return setErr('Company ID is required.');
    if (!name.trim()) return setErr('Rule name is required.');
    onCreate({ companyId: companyId.trim(), name: name.trim(), description: description.trim() });
  };

  return (
    <Modal title="Create rule" subtitle="You can edit everything and add variables & logic next." onClose={onClose} width={480}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button variant="primary" onClick={submit}>Create &amp; continue</Button>
      </>}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16, paddingBottom: 4 }}>
        {err && <Banner variant="danger" title={err} />}
        <Input label="Company ID" required placeholder="e.g. CMP-1001" value={companyId} onChange={(e) => { setCompanyId(e.target.value); setErr(''); }} />
        <Input label="Rule name" required placeholder="e.g. Vehicle Insurance Premium" value={name} onChange={(e) => { setName(e.target.value); setErr(''); }} />
        <Field label="Description">
          <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What does this rule compute?"
            style={{ width: '100%', resize: 'vertical', padding: '10px 12px', border: '1px solid var(--pxl-border-default)', borderBottomWidth: 1.5, borderRadius: 'var(--pxl-radius-sm)', fontFamily: 'var(--pxl-font-family)', fontSize: 14, lineHeight: '20px', color: 'var(--pxl-text-default)', outline: 'none', background: 'var(--pxl-surface-card)' }}
            onFocus={(e) => { e.target.style.borderColor = 'var(--pxl-border-focused)'; e.target.style.boxShadow = 'var(--pxl-shadow-focus)'; }}
            onBlur={(e) => { e.target.style.borderColor = 'var(--pxl-border-default)'; e.target.style.boxShadow = 'none'; }}
          />
        </Field>
      </div>
    </Modal>
  );
}

Object.assign(window, { RulesList });
