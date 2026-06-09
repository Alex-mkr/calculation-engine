/* ===========================================================================
   App root — routing between the rules list and a rule's detail view
   =========================================================================== */
function App() {
  const [rules, setRules] = React.useState(() => seedRules());
  const [openId, setOpenId] = React.useState(null);
  const [tabHint, setTabHint] = React.useState('info');

  const openRule = (id, tab = 'info') => { setTabHint(tab); setOpenId(id); window.scrollTo(0, 0); };
  const back = () => setOpenId(null);

  const updateRule = (updated) => setRules(rs => rs.map(r => r.id === updated.id ? updated : r));

  const createRule = (data) => {
    const r = { id: uid(), variables: [], logic: newLeaf(''), updatedAt: 'Just now', ...data };
    setRules(rs => [r, ...rs]);
    openRule(r.id, 'info');
  };

  const deleteRule = (id) => setRules(rs => rs.filter(r => r.id !== id));

  const current = rules.find(r => r.id === openId);

  return current
    ? <RuleDetail rule={current} onChange={updateRule} onBack={back} initialTab={tabHint} />
    : <RulesList rules={rules} onOpen={(id) => openRule(id, 'info')} onCreate={createRule} onDelete={deleteRule} />;
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
