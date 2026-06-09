/* ===========================================================================
   RuleDetail — header + 4 tabs (Rule Info, Variables, Logic Setup, Evaluate)
   =========================================================================== */
function RuleDetail({ rule, onChange, onBack, initialTab = 'info' }) {
  const [tab, setTab] = React.useState(initialTab);

  const tabs = [
    { id: 'info', label: 'Rule info' },
    { id: 'variables', label: 'Variables', badge: rule.variables.length || undefined },
    { id: 'logic', label: 'Logic setup' },
    { id: 'evaluate', label: 'Evaluate' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100%' }}>
      {/* breadcrumb / header */}
      <div style={{ background: 'var(--pxl-surface-card)', borderBottom: '1px solid var(--pxl-border-default)' }}>
        <div style={{ maxWidth: 1100, margin: '0 auto', padding: '0 32px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 0 4px' }}>
            <button onClick={onBack} className="pxl-textlink" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--pxl-text-secondary)', fontFamily: 'var(--pxl-font-family)', fontSize: 13, fontWeight: 600 }}>
              <Icon name="chevronLeft" size={16} /> All rules
            </button>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, padding: '4px 0 16px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span className="pxl-h1" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{rule.name || 'Untitled rule'}</span>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--pxl-text-success)' }}>
                <Icon name="checkCircle" size={16} /><span className="pxl-label-sm-semibold" style={{ color: 'var(--pxl-text-success)' }}>Saved</span>
              </span>
            </div>
          </div>
          <Tabs items={tabs} activeId={tab} onChange={setTab} style={{ border: 'none' }} />
        </div>
      </div>

      {/* tab body */}
      <div style={{ flex: 1, background: 'var(--pxl-surface-subtle)' }}>
        <div style={{ maxWidth: 1100, margin: '0 auto', padding: '28px 32px 64px' }}>
          {tab === 'info' && <TabRuleInfo rule={rule} onChange={onChange} />}
          {tab === 'variables' && <TabVariables rule={rule} onChange={onChange} />}
          {tab === 'logic' && <TabLogic rule={rule} onChange={onChange} />}
          {tab === 'evaluate' && <TabEvaluate rule={rule} />}
        </div>
      </div>
    </div>
  );
}

Object.assign(window, { RuleDetail });
