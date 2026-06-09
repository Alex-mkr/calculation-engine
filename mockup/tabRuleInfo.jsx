/* ===========================================================================
   Tab: Rule Info — edit Company ID, Rule name, Description
   =========================================================================== */
function TabRuleInfo({ rule, onChange }) {
  const set = (patch) => onChange({ ...rule, ...patch });
  return (
    <div className="ce-fadein" style={{ maxWidth: 620, display: 'flex', flexDirection: 'column', gap: 20 }}>
      <Card padding="lg" elevation="xs" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span className="pxl-h3">Rule details</span>
          <span className="pxl-body-sm" style={{ color: 'var(--pxl-text-secondary)' }}>Identifying information for this calculation rule.</span>
        </div>
        <Input
          label="Company ID" required
          placeholder="e.g. CMP-1001"
          caption="Scopes the rule to a tenant / company."
          value={rule.companyId}
          onChange={(e) => set({ companyId: e.target.value })}
        />
        <Input
          label="Rule name" required
          placeholder="e.g. Vehicle Insurance Premium"
          value={rule.name}
          onChange={(e) => set({ name: e.target.value })}
        />
        <Field label="Description" caption="What this rule computes and when it applies.">
          <textarea
            rows={4}
            value={rule.description}
            onChange={(e) => set({ description: e.target.value })}
            placeholder="Describe the calculation…"
            style={{
              width: '100%', resize: 'vertical', padding: '10px 12px',
              border: '1px solid var(--pxl-border-default)', borderBottomWidth: 1.5,
              borderRadius: 'var(--pxl-radius-sm)', fontFamily: 'var(--pxl-font-family)',
              fontSize: 14, lineHeight: '20px', color: 'var(--pxl-text-default)', outline: 'none',
              background: 'var(--pxl-surface-card)',
            }}
            onFocus={(e) => { e.target.style.borderColor = 'var(--pxl-border-focused)'; e.target.style.boxShadow = 'var(--pxl-shadow-focus)'; }}
            onBlur={(e) => { e.target.style.borderColor = 'var(--pxl-border-default)'; e.target.style.boxShadow = 'none'; }}
          />
        </Field>
      </Card>
    </div>
  );
}

Object.assign(window, { TabRuleInfo });
