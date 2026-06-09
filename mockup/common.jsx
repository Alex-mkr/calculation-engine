/* ===========================================================================
   Shared UI helpers for the Calculation Engine
   =========================================================================== */
const DS = window.MekariPixelDesignSystem_513218;
const { Button, Icon, IconButton, Badge, Tag, Card, Banner, Input, Select, Checkbox, Switch, Tabs, Tab, Tooltip } = DS;

/* ---- Modal (overlay + centered card) ---- */
function Modal({ title, subtitle, onClose, children, footer, width = 480, overflowVisible = false }) {
  React.useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose && onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose && onClose(); }}
      style={{
        position: 'fixed', inset: 0, zIndex: 100,
        background: 'var(--color-background-overlay, rgba(35,41,51,0.55))',
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24,
      }}
    >
      <div className="ce-pop" style={{
        width, maxWidth: '100%', maxHeight: '90vh', display: 'flex', flexDirection: 'column',
        background: 'var(--pxl-surface-card)', borderRadius: 'var(--pxl-radius-xl)',
        boxShadow: 'var(--pxl-shadow-lg)', overflow: overflowVisible ? 'visible' : 'hidden',
      }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, padding: '20px 24px 16px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span className="pxl-h2">{title}</span>
            {subtitle && <span className="pxl-body-sm" style={{ color: 'var(--pxl-text-secondary)' }}>{subtitle}</span>}
          </div>
          <IconButton ariaLabel="Close" variant="ghost" onClick={onClose}><Icon name="close" size={18} /></IconButton>
        </div>
        <div style={{ padding: '4px 24px 8px', overflow: overflowVisible ? 'visible' : 'auto' }}>{children}</div>
        {footer && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, padding: '16px 24px 20px' }}>{footer}</div>
        )}
      </div>
    </div>
  );
}

/* ---- Confirm dialog ---- */
function ConfirmDialog({ title, message, confirmLabel = 'Delete', onConfirm, onClose, destructive = true }) {
  return (
    <Modal title={title} onClose={onClose} width={420}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button variant={destructive ? 'destructive' : 'primary'} onClick={onConfirm}>{confirmLabel}</Button>
      </>}>
      <p className="pxl-body" style={{ color: 'var(--pxl-text-secondary)', margin: '4px 0 12px' }}>{message}</p>
    </Modal>
  );
}

/* ---- Overline / section label ---- */
function Overline({ children, style }) {
  return <span className="pxl-overline" style={style}>{children}</span>;
}

/* ---- Empty state ---- */
function EmptyState({ icon = 'fileText', title, message, action }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '56px 24px', gap: 6 }}>
      <div style={{ width: 56, height: 56, borderRadius: 'var(--pxl-radius-xl)', background: 'var(--pxl-surface-subtle)', display: 'grid', placeItems: 'center', marginBottom: 8, color: 'var(--pxl-icon-default)' }}>
        <Icon name={icon} size={26} />
      </div>
      <span className="pxl-h3">{title}</span>
      {message && <span className="pxl-body-sm" style={{ color: 'var(--pxl-text-secondary)', maxWidth: 360 }}>{message}</span>}
      {action && <div style={{ marginTop: 12 }}>{action}</div>}
    </div>
  );
}

/* ---- A small monospace token chip used for variable keys / formulas ---- */
function Token({ children, tone = 'neutral', onClick, title }) {
  const tones = {
    neutral:  { bg: 'var(--pxl-surface-subtle)',            fg: 'var(--pxl-text-default)',  bd: 'var(--pxl-border-default)' },
    brand:    { bg: 'var(--color-background-brand)',        fg: 'var(--pxl-text-brand)',    bd: 'var(--color-indigo-indigo200)' },
    violet:   { bg: 'var(--color-background-highlight)',    fg: 'var(--pxl-text-highlight)',bd: 'var(--color-violet-violet200, #ddd6fe)' },
    green:    { bg: 'var(--color-background-success)',      fg: 'var(--pxl-text-success)',  bd: 'var(--color-green-green300)' },
  };
  const t = tones[tone] || tones.neutral;
  return (
    <span className="ce-mono" onClick={onClick} title={title} style={{
      display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 7px', fontSize: 12.5, lineHeight: '18px',
      background: t.bg, color: t.fg, border: `1px solid ${t.bd}`, borderRadius: 'var(--pxl-radius-sm)',
      cursor: onClick ? 'pointer' : 'default', whiteSpace: 'nowrap', fontWeight: 500,
    }}>{children}</span>
  );
}

/* ---- Type badge for a variable ---- */
function TypeBadge({ type }) {
  const m = typeMeta(type);
  const variant = ({ string: 'neutral', float: 'info', array_string: 'neutral', enum_string: 'highlight', enum_float: 'highlight', record_list: 'warning' })[type] || 'neutral';
  return <Badge variant={variant}>{m.short}</Badge>;
}

/* ---- a labelled field wrapper (for custom controls) ---- */
function Field({ label, required, caption, children, style }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, ...style }}>
      {label && (
        <label className="pxl-label-semibold" style={{ color: 'var(--pxl-text-default)' }}>
          {label}{required && <span style={{ color: 'var(--pxl-text-danger)', marginLeft: 2 }}>*</span>}
        </label>
      )}
      {children}
      {caption && <span className="pxl-label-sm" style={{ color: 'var(--pxl-text-secondary)' }}>{caption}</span>}
    </div>
  );
}

/* ---- segmented control (AND / OR, etc.) ---- */
function Segmented({ options, value, onChange, size = 'md' }) {
  const h = size === 'sm' ? 28 : 34;
  return (
    <div style={{ display: 'inline-flex', padding: 2, gap: 2, background: 'var(--pxl-surface-subtle)', borderRadius: 'var(--pxl-radius-md)', border: '1px solid var(--pxl-border-default)' }}>
      {options.map(o => {
        const active = o.value === value;
        return (
          <button key={o.value} type="button" onClick={() => onChange(o.value)} style={{
            height: h, padding: '0 12px', border: 'none', cursor: 'pointer', borderRadius: 'var(--pxl-radius-sm)',
            background: active ? 'var(--pxl-surface-card)' : 'transparent',
            boxShadow: active ? 'var(--pxl-shadow-xs)' : 'none',
            color: active ? 'var(--pxl-text-default)' : 'var(--pxl-text-secondary)',
            fontFamily: 'var(--pxl-font-family)', fontSize: 13, fontWeight: 600,
            transition: 'all var(--pxl-duration-fast) var(--pxl-ease-standard)',
          }}>{o.label}</button>
        );
      })}
    </div>
  );
}

/* ---- multi-select chip picker (for array_string element selection) ---- */
function ChipPicker({ options, selected, onToggle, emptyHint = 'No options' }) {
  if (!options || options.length === 0) return <span className="pxl-body-sm" style={{ color: 'var(--pxl-text-placeholder)' }}>{emptyHint}</span>;
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
      {options.map(o => {
        const on = selected.includes(o);
        return (
          <button key={o} type="button" onClick={() => onToggle(o)} className="ce-mono" style={{
            display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 10px', fontSize: 12.5,
            borderRadius: 'var(--pxl-radius-full)', cursor: 'pointer', fontWeight: 500,
            border: `1px solid ${on ? 'var(--color-indigo-indigo300, #b4bef0)' : 'var(--pxl-border-default)'}`,
            background: on ? 'var(--color-background-brand)' : 'var(--pxl-surface-card)',
            color: on ? 'var(--pxl-text-brand)' : 'var(--pxl-text-secondary)',
            transition: 'all var(--pxl-duration-fast) var(--pxl-ease-standard)',
          }}>
            {on && <Icon name="check" size={13} />}{o}
          </button>
        );
      })}
    </div>
  );
}

Object.assign(window, { DS, Modal, ConfirmDialog, Overline, EmptyState, Token, TypeBadge, Field, Segmented, ChipPicker });
