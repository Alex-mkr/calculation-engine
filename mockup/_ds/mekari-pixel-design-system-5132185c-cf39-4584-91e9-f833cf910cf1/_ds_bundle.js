/* @ds-bundle: {"format":3,"namespace":"MekariPixelDesignSystem_513218","components":[{"name":"OfficelessLogo","sourcePath":"components/brand/OfficelessLogo.jsx"},{"name":"MekariLogo","sourcePath":"components/brand/OfficelessLogo.jsx"},{"name":"Avatar","sourcePath":"components/core/Avatar.jsx"},{"name":"AvatarGroup","sourcePath":"components/core/Avatar.jsx"},{"name":"Button","sourcePath":"components/core/Button.jsx"},{"name":"Icon","sourcePath":"components/core/Icon.jsx"},{"name":"IconButton","sourcePath":"components/core/IconButton.jsx"},{"name":"Tag","sourcePath":"components/core/Tag.jsx"},{"name":"Badge","sourcePath":"components/feedback/Badge.jsx"},{"name":"Banner","sourcePath":"components/feedback/Banner.jsx"},{"name":"Toast","sourcePath":"components/feedback/Toast.jsx"},{"name":"Tooltip","sourcePath":"components/feedback/Tooltip.jsx"},{"name":"Checkbox","sourcePath":"components/forms/Checkbox.jsx"},{"name":"Radio","sourcePath":"components/forms/Checkbox.jsx"},{"name":"Input","sourcePath":"components/forms/Input.jsx"},{"name":"Select","sourcePath":"components/forms/Select.jsx"},{"name":"Switch","sourcePath":"components/forms/Switch.jsx"},{"name":"HeaderBar","sourcePath":"components/navigation/HeaderBar.jsx"},{"name":"Sidebar","sourcePath":"components/navigation/Sidebar.jsx"},{"name":"Tabs","sourcePath":"components/navigation/Tabs.jsx"},{"name":"Tab","sourcePath":"components/navigation/Tabs.jsx"},{"name":"Card","sourcePath":"components/surface/Card.jsx"},{"name":"CardHeader","sourcePath":"components/surface/Card.jsx"}],"sourceHashes":{"components/brand/OfficelessLogo.jsx":"b538f55dfa72","components/core/Avatar.jsx":"e1b9783b3077","components/core/Button.jsx":"884292a48716","components/core/Icon.jsx":"ac696f2764b4","components/core/IconButton.jsx":"2d2f9fbe8ef0","components/core/Tag.jsx":"ec9aa124b2ff","components/feedback/Badge.jsx":"6f840484564c","components/feedback/Banner.jsx":"f9b0f8b9e6ad","components/feedback/Toast.jsx":"822c75f57220","components/feedback/Tooltip.jsx":"57cae4bb4820","components/forms/Checkbox.jsx":"886854c9bad4","components/forms/Input.jsx":"8f9964be22e4","components/forms/Select.jsx":"272bc3401b9e","components/forms/Switch.jsx":"f0a840b6ab85","components/navigation/HeaderBar.jsx":"f8d7d0c785da","components/navigation/Sidebar.jsx":"fa959e543535","components/navigation/Tabs.jsx":"a864af7cfdf3","components/surface/Card.jsx":"bf14b79d5963","ui_kits/officeless/App.jsx":"e7197a507f3c","ui_kits/officeless/Dashboard.jsx":"8a2a2fe171a7","ui_kits/officeless/Directory.jsx":"04167ec44c63","ui_kits/officeless/EmployeeDrawer.jsx":"e5ab16622f0c","ui_kits/officeless/data.jsx":"57a7df257577"},"inlinedExternals":[],"unexposedExports":[]} */

(() => {

const __ds_ns = (window.MekariPixelDesignSystem_513218 = window.MekariPixelDesignSystem_513218 || {});

const __ds_scope = {};

(__ds_ns.__errors = __ds_ns.__errors || []);

// components/brand/OfficelessLogo.jsx
try { (() => {
/**
 * Mekari Officeless full lockup, inline SVG so it inherits CSS color.
 * Default brand-mark color: var(--pxl-brand-officeless).
 */
function OfficelessLogo({
  size = 34,
  color,
  className,
  style
}) {
  return /*#__PURE__*/React.createElement("span", {
    className: className,
    style: {
      display: 'inline-flex',
      alignItems: 'center',
      gap: 8,
      ...style
    }
  }, /*#__PURE__*/React.createElement("svg", {
    width: size,
    height: size,
    viewBox: "0 0 17.5 15.7",
    fill: "currentColor",
    style: {
      color: color || 'var(--pxl-brand-officeless)'
    }
  }, /*#__PURE__*/React.createElement("path", {
    d: "M 17.226 6.833 L 13.867 1.017 C 13.504 0.388 12.832 0 12.106 0 L 5.39 0 C 4.663 0 3.992 0.387 3.629 1.017 L 0.272 6.833 C -0.091 7.462 -0.091 8.237 0.272 8.866 L 3.631 14.682 C 3.994 15.311 4.665 15.699 5.392 15.699 L 12.108 15.699 C 12.835 15.699 13.506 15.312 13.869 14.682 L 17.228 8.866 C 17.591 8.237 17.591 7.462 17.228 6.833 Z M 8.749 11.353 C 6.814 11.353 5.245 9.784 5.245 7.849 C 5.245 5.914 6.814 4.345 8.749 4.345 C 10.684 4.345 12.253 5.914 12.253 7.849 C 12.253 9.784 10.684 11.353 8.749 11.353 Z"
  })), /*#__PURE__*/React.createElement("span", {
    style: {
      display: 'flex',
      flexDirection: 'column',
      lineHeight: 1,
      gap: 2
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: 'var(--pxl-font-family)',
      fontSize: Math.max(10, size * 0.4),
      fontWeight: 500,
      color: 'rgb(158,158,158)',
      letterSpacing: '-0.01em'
    }
  }, "mekari"), /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: 'var(--pxl-font-family)',
      fontSize: Math.max(14, size * 0.6),
      fontWeight: 700,
      color: 'var(--color-gray-slate1000)',
      letterSpacing: '-0.02em'
    }
  }, "officeless")));
}

/** Mekari core asterisk + 'mekari' wordmark (the parent brand lockup). */
function MekariLogo({
  size = 32,
  color,
  className,
  style
}) {
  return /*#__PURE__*/React.createElement("span", {
    className: className,
    style: {
      display: 'inline-flex',
      alignItems: 'center',
      gap: 6,
      ...style
    }
  }, /*#__PURE__*/React.createElement("svg", {
    width: size,
    height: size,
    viewBox: "0 0 17.5 15.5",
    fill: "currentColor",
    style: {
      color: color || 'var(--pxl-brand-mekari)'
    }
  }, /*#__PURE__*/React.createElement("path", {
    d: "M 16.302 6.445 L 12.343 5.668 L 13.644 1.841 C 13.874 1.174 13.711 0.501 13.126 0.163 C 12.541 -0.174 11.87 0.038 11.414 0.554 L 8.751 3.591 L 6.088 0.554 C 5.62 0.031 4.957 -0.169 4.376 0.163 C 3.79 0.498 3.626 1.181 3.858 1.841 L 5.157 5.666 L 5.156 5.666 L 1.197 6.444 C 0.504 6.576 0.002 7.071 0 7.747 C -0.002 8.422 0.518 8.898 1.191 9.036 L 5.156 9.814 L 3.857 13.64 C 3.627 14.307 3.79 14.98 4.375 15.318 C 4.96 15.656 5.631 15.443 6.087 14.928 L 8.75 11.89 L 11.413 14.928 C 11.881 15.45 12.544 15.651 13.125 15.318 C 13.711 14.983 13.875 14.3 13.643 13.64 L 12.344 9.815 L 16.309 9.037 C 16.983 8.899 17.502 8.423 17.5 7.747 C 17.498 7.072 16.996 6.577 16.303 6.445 Z"
  })), /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: 'var(--pxl-font-family)',
      fontSize: size * 0.7,
      fontWeight: 700,
      color: 'var(--color-gray-slate1000)',
      letterSpacing: '-0.02em',
      lineHeight: 1
    }
  }, "mekari"));
}
Object.assign(__ds_scope, { OfficelessLogo, MekariLogo });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/brand/OfficelessLogo.jsx", error: String((e && e.message) || e) }); }

// components/core/Avatar.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/**
 * Mekari Pixel avatar — square photo with 8-px corner radius, optional status dot.
 * Sizes: 24 / 32 / 40 / 56 / 80.
 */
function Avatar({
  src,
  name = '',
  size = 32,
  status,
  // 'online' | 'offline' | 'away' | undefined
  shape = 'square',
  // 'square' | 'circle'
  className,
  style
}) {
  const radius = shape === 'circle' ? '50%' : size <= 32 ? 6 : 8;
  const initials = name.trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  const bgIdx = (name.charCodeAt(0) || 0) % 5;
  const palettes = [{
    bg: 'var(--color-indigo-indigo200)',
    fg: 'var(--color-indigo-indigo800)'
  }, {
    bg: 'var(--color-emerald-emerald200)',
    fg: 'var(--color-emerald-emerald800)'
  }, {
    bg: 'var(--color-violet-violet200)',
    fg: 'var(--color-violet-violet800)'
  }, {
    bg: 'var(--color-orange-orange200)',
    fg: 'var(--color-orange-orange800)'
  }, {
    bg: 'var(--color-teal-teal200)',
    fg: 'var(--color-teal-teal800)'
  }];
  const {
    bg,
    fg
  } = palettes[bgIdx];
  const statusColor = {
    online: 'var(--pxl-bg-success)',
    offline: 'var(--color-gray-neutral500)',
    away: 'var(--pxl-bg-warning)'
  }[status];
  return /*#__PURE__*/React.createElement("span", {
    className: className,
    style: {
      position: 'relative',
      display: 'inline-flex',
      width: size,
      height: size,
      flexShrink: 0,
      ...style
    }
  }, src ? /*#__PURE__*/React.createElement("img", {
    src: src,
    alt: name,
    style: {
      width: size,
      height: size,
      objectFit: 'cover',
      borderRadius: radius,
      display: 'block'
    }
  }) : /*#__PURE__*/React.createElement("span", {
    style: {
      width: size,
      height: size,
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: bg,
      color: fg,
      borderRadius: radius,
      fontFamily: 'var(--pxl-font-family)',
      fontWeight: 600,
      fontSize: Math.max(10, Math.floor(size * 0.4)),
      lineHeight: 1
    }
  }, initials || '?'), statusColor && /*#__PURE__*/React.createElement("span", {
    style: {
      position: 'absolute',
      right: -1,
      bottom: -1,
      width: Math.max(8, Math.floor(size * 0.28)),
      height: Math.max(8, Math.floor(size * 0.28)),
      background: statusColor,
      border: '2px solid var(--pxl-surface-card)',
      borderRadius: '50%'
    }
  }));
}

/**
 * Stack a row of avatars (max N visible, then a "+more" pill).
 */
function AvatarGroup({
  avatars = [],
  max = 4,
  size = 32,
  className,
  style
}) {
  const visible = avatars.slice(0, max);
  const extra = avatars.length - visible.length;
  const overlap = Math.floor(size * 0.3);
  return /*#__PURE__*/React.createElement("span", {
    className: className,
    style: {
      display: 'inline-flex',
      alignItems: 'center',
      ...style
    }
  }, visible.map((a, i) => /*#__PURE__*/React.createElement("span", {
    key: i,
    style: {
      marginLeft: i === 0 ? 0 : -overlap,
      boxShadow: '0 0 0 2px var(--pxl-surface-card)',
      borderRadius: size <= 32 ? 6 : 8
    }
  }, /*#__PURE__*/React.createElement(Avatar, _extends({}, a, {
    size: size
  })))), extra > 0 && /*#__PURE__*/React.createElement("span", {
    style: {
      marginLeft: -overlap,
      boxShadow: '0 0 0 2px var(--pxl-surface-card)',
      width: size,
      height: size,
      borderRadius: size <= 32 ? 6 : 8,
      background: 'var(--color-gray-neutral200)',
      color: 'var(--pxl-text-secondary)',
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontFamily: 'var(--pxl-font-family)',
      fontWeight: 600,
      fontSize: Math.max(10, Math.floor(size * 0.36))
    }
  }, "+", extra));
}
Object.assign(__ds_scope, { Avatar, AvatarGroup });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/core/Avatar.jsx", error: String((e && e.message) || e) }); }

// components/core/Button.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/**
 * Mekari Pixel button.
 * Variants: primary (indigo solid), secondary (outlined), tertiary (text only), destructive (red solid).
 * Sizes: sm (28h) · md (36h, default) · lg (44h).
 */
function Button({
  variant = 'primary',
  size = 'md',
  type = 'button',
  disabled = false,
  fullWidth = false,
  leftIcon = null,
  rightIcon = null,
  loading = false,
  children,
  className,
  style,
  onClick,
  ...rest
}) {
  const variantStyle = {
    primary: {
      background: 'var(--pxl-bg-brand)',
      color: 'var(--pxl-text-inverse)',
      border: '1px solid var(--pxl-bg-brand)'
    },
    secondary: {
      background: 'var(--pxl-surface-card)',
      color: 'var(--pxl-text-default)',
      border: '1px solid var(--pxl-border-default)'
    },
    tertiary: {
      background: 'transparent',
      color: 'var(--pxl-text-link)',
      border: '1px solid transparent'
    },
    destructive: {
      background: 'var(--pxl-bg-danger)',
      color: 'var(--pxl-text-inverse)',
      border: '1px solid var(--pxl-bg-danger)'
    },
    ghost: {
      background: 'transparent',
      color: 'var(--pxl-text-default)',
      border: '1px solid transparent'
    }
  }[variant];
  const sizeStyle = {
    sm: {
      height: 28,
      padding: '0 10px',
      fontSize: 12,
      lineHeight: '16px',
      borderRadius: 4,
      gap: 6
    },
    md: {
      height: 36,
      padding: '0 14px',
      fontSize: 14,
      lineHeight: '20px',
      borderRadius: 6,
      gap: 8
    },
    lg: {
      height: 44,
      padding: '0 18px',
      fontSize: 14,
      lineHeight: '20px',
      borderRadius: 6,
      gap: 8
    }
  }[size];
  return /*#__PURE__*/React.createElement("button", _extends({
    type: type,
    disabled: disabled || loading,
    onClick: onClick,
    "data-variant": variant,
    className: `pxl-button pxl-button--${variant} ${className || ''}`,
    style: {
      fontFamily: 'var(--pxl-font-family)',
      fontWeight: 600,
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      whiteSpace: 'nowrap',
      cursor: disabled || loading ? 'not-allowed' : 'pointer',
      userSelect: 'none',
      transition: 'background var(--pxl-duration-fast) var(--pxl-ease-standard), transform var(--pxl-duration-fast) var(--pxl-ease-standard)',
      outline: 'none',
      opacity: disabled ? 0.4 : 1,
      width: fullWidth ? '100%' : undefined,
      ...variantStyle,
      ...sizeStyle,
      ...style
    }
  }, rest), loading && /*#__PURE__*/React.createElement("span", {
    style: {
      width: 14,
      height: 14,
      borderRadius: '50%',
      border: '2px solid currentColor',
      borderTopColor: 'transparent',
      animation: 'pxl-spin 0.7s linear infinite',
      display: 'inline-block',
      flexShrink: 0
    }
  }), !loading && leftIcon && /*#__PURE__*/React.createElement("span", {
    style: {
      display: 'inline-flex',
      flexShrink: 0
    }
  }, leftIcon), children, !loading && rightIcon && /*#__PURE__*/React.createElement("span", {
    style: {
      display: 'inline-flex',
      flexShrink: 0
    }
  }, rightIcon));
}

// Inject hover/press behaviour via a global style block, mounted once.
if (typeof document !== 'undefined' && !document.getElementById('pxl-button-style')) {
  const s = document.createElement('style');
  s.id = 'pxl-button-style';
  s.textContent = `
    @keyframes pxl-spin { to { transform: rotate(360deg); } }
    .pxl-button--primary:not(:disabled):hover { background: var(--pxl-bg-brand-hover) !important; border-color: var(--pxl-bg-brand-hover) !important; }
    .pxl-button--primary:not(:disabled):active { background: var(--pxl-bg-brand-pressed) !important; transform: scale(0.98); }
    .pxl-button--secondary:not(:disabled):hover { background: var(--color-background-neutral-hovered) !important; }
    .pxl-button--secondary:not(:disabled):active { background: var(--color-background-neutral-pressed) !important; transform: scale(0.98); }
    .pxl-button--tertiary:not(:disabled):hover { background: var(--color-background-brand) !important; }
    .pxl-button--tertiary:not(:disabled):active { background: var(--color-background-brand-pressed) !important; }
    .pxl-button--destructive:not(:disabled):hover { background: var(--pxl-bg-danger-hover) !important; border-color: var(--pxl-bg-danger-hover) !important; }
    .pxl-button--ghost:not(:disabled):hover { background: var(--color-background-neutral-hovered) !important; }
    .pxl-button:focus-visible { box-shadow: var(--pxl-shadow-focus); }
    .pxl-button--destructive:focus-visible { box-shadow: var(--pxl-shadow-focus-danger); }
  `;
  document.head.appendChild(s);
}
Object.assign(__ds_scope, { Button });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/core/Button.jsx", error: String((e && e.message) || e) }); }

// components/core/Icon.jsx
try { (() => {
/**
 * Mekari Pixel icon set.
 * Uses inline 24×24 SVG paths with 1.5 stroke. Names map closely to Lucide.
 * Stroke = currentColor, fill = none (unless `filled` variant used).
 *
 * If a Pixel-specific icon is needed but absent here, swap a Lucide equivalent
 * and note the substitution in code review.
 */

const PATHS = {
  // Navigation
  home: 'M3 9.5l9-7 9 7M5 8v12a1 1 0 0 0 1 1h4v-7h4v7h4a1 1 0 0 0 1-1V8',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.35-4.35',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  close: 'M18 6L6 18M6 6l12 12',
  check: 'M20 6L9 17l-5-5',
  chevronDown: 'M6 9l6 6 6-6',
  chevronUp: 'M18 15l-6-6-6 6',
  chevronLeft: 'M15 18l-6-6 6-6',
  chevronRight: 'M9 18l6-6-6-6',
  more: 'M12 5.5h.01M12 12h.01M12 18.5h.01',
  moreCircles: 'M5 12a1 1 0 1 0 2 0 1 1 0 0 0-2 0zM11 12a1 1 0 1 0 2 0 1 1 0 0 0-2 0zM17 12a1 1 0 1 0 2 0 1 1 0 0 0-2 0z',
  menu: 'M3 6h18M3 12h18M3 18h18',
  filter: 'M22 3H2l8 9.46V19l4 2v-8.54L22 3z',
  sort: 'M3 7h12M3 12h9M3 17h6M17 4l4 4h-3v12h-2V8h-3l4-4z',
  download: 'M12 3v14M5 10l7 7 7-7M3 21h18',
  upload: 'M12 21V7M5 14l7-7 7 7M3 3h18',
  arrowRight: 'M5 12h14M13 5l7 7-7 7',
  arrowLeft: 'M19 12H5M11 19l-7-7 7-7',
  // People / HR
  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  userPlus: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM20 8v6M23 11h-6',
  briefcase: 'M3 7h18v13H3zM8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
  // Office / Time
  calendar: 'M3 5h18v16H3zM16 3v4M8 3v4M3 11h18',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  bell: 'M18 16v-5a6 6 0 0 0-12 0v5l-2 3h16l-2-3zM10 21a2 2 0 0 0 4 0',
  // Documents / Money
  fileText: 'M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6zM14 3v6h6M16 13H8M16 17H8M10 9H8',
  receipt: 'M4 4h16v17l-3-2-3 2-3-2-3 2-3-2-1 2zM8 9h8M8 13h6',
  creditCard: 'M3 6h18v12H3zM3 10h18',
  dollar: 'M12 2v20M17 6H9.5a3.5 3.5 0 1 0 0 7h5a3.5 3.5 0 1 1 0 7H6',
  // Status
  alertCircle: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 8v4M12 16h.01',
  checkCircle: 'M22 11.08V12a10 10 0 1 1-5.93-9.14M22 4L12 14.01l-3-3',
  infoCircle: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16v-4M12 8h.01',
  helpCircle: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.1 9a3 3 0 1 1 5.83 1c0 2-3 3-3 3M12 17h.01',
  // Settings & objects
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z',
  pieChart: 'M21.21 15.89A10 10 0 1 1 8 2.83M22 12A10 10 0 0 0 12 2v10z',
  barChart: 'M12 20V10M18 20V4M6 20v-6',
  building: 'M3 21h18M5 21V3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v18M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2',
  trash: 'M3 6h18M19 6l-1.5 14a2 2 0 0 1-2 1.84H8.5A2 2 0 0 1 6.5 20L5 6M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2',
  edit: 'M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7M18.5 2.5a2.121 2.121 0 1 1 3 3L12 15l-4 1 1-4 9.5-9.5z',
  send: 'M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z',
  mail: 'M3 5h18v14H3zM3 5l9 8 9-8'
};
function Icon({
  name,
  size = 20,
  filled = false,
  color,
  strokeWidth = 1.5,
  className,
  style
}) {
  const d = PATHS[name];
  if (!d) return null;
  return /*#__PURE__*/React.createElement("svg", {
    xmlns: "http://www.w3.org/2000/svg",
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: filled ? 'currentColor' : 'none',
    stroke: filled ? 'none' : 'currentColor',
    strokeWidth: strokeWidth,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    className: className,
    style: {
      display: 'inline-block',
      color,
      flexShrink: 0,
      ...style
    },
    "aria-hidden": "true"
  }, /*#__PURE__*/React.createElement("path", {
    d: d
  }));
}
Object.assign(__ds_scope, { Icon });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/core/Icon.jsx", error: String((e && e.message) || e) }); }

// components/core/IconButton.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/**
 * Mekari Pixel icon button — 36×36 (md) or 28×28 (sm) square button for icons only.
 */
function IconButton({
  variant = 'ghost',
  size = 'md',
  disabled = false,
  ariaLabel,
  children,
  className,
  style,
  onClick,
  ...rest
}) {
  const dim = size === 'sm' ? 28 : size === 'lg' ? 44 : 36;
  const variantStyle = {
    primary: {
      background: 'var(--pxl-bg-brand)',
      color: 'var(--pxl-text-inverse)',
      border: '1px solid var(--pxl-bg-brand)'
    },
    secondary: {
      background: 'var(--pxl-surface-card)',
      color: 'var(--pxl-icon-default)',
      border: '1px solid var(--pxl-border-default)'
    },
    ghost: {
      background: 'transparent',
      color: 'var(--pxl-icon-default)',
      border: '1px solid transparent'
    },
    destructive: {
      background: 'transparent',
      color: 'var(--pxl-icon-danger)',
      border: '1px solid transparent'
    }
  }[variant];
  return /*#__PURE__*/React.createElement("button", _extends({
    type: "button",
    "aria-label": ariaLabel,
    disabled: disabled,
    onClick: onClick,
    className: `pxl-icon-button pxl-icon-button--${variant} ${className || ''}`,
    style: {
      width: dim,
      height: dim,
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 'var(--pxl-radius-md)',
      cursor: disabled ? 'not-allowed' : 'pointer',
      outline: 'none',
      transition: 'background var(--pxl-duration-fast) var(--pxl-ease-standard)',
      opacity: disabled ? 0.4 : 1,
      flexShrink: 0,
      ...variantStyle,
      ...style
    }
  }, rest), children);
}
if (typeof document !== 'undefined' && !document.getElementById('pxl-iconbutton-style')) {
  const s = document.createElement('style');
  s.id = 'pxl-iconbutton-style';
  s.textContent = `
    .pxl-icon-button--ghost:not(:disabled):hover { background: var(--color-background-neutral-hovered) !important; }
    .pxl-icon-button--ghost:not(:disabled):active { background: var(--color-background-neutral-pressed) !important; }
    .pxl-icon-button--secondary:not(:disabled):hover { background: var(--color-background-neutral-hovered) !important; }
    .pxl-icon-button--primary:not(:disabled):hover { background: var(--pxl-bg-brand-hover) !important; border-color: var(--pxl-bg-brand-hover) !important; }
    .pxl-icon-button--destructive:not(:disabled):hover { background: var(--pxl-bg-danger-subtle) !important; }
    .pxl-icon-button:focus-visible { box-shadow: var(--pxl-shadow-focus); }
  `;
  document.head.appendChild(s);
}
Object.assign(__ds_scope, { IconButton });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/core/IconButton.jsx", error: String((e && e.message) || e) }); }

// components/core/Tag.jsx
try { (() => {
/**
 * Mekari Pixel tag — interactive 24-px pill with optional dismiss button, used in filter bars and selected-item lists.
 */
function Tag({
  variant = 'default',
  icon = null,
  onRemove,
  active = false,
  onClick,
  children,
  className,
  style
}) {
  const isInteractive = !!onClick || !!onRemove;
  const palettes = {
    default: {
      bg: 'var(--color-gray-neutral200)',
      fg: 'var(--color-gray-neutral800)'
    },
    brand: {
      bg: active ? 'var(--color-background-brand-pressed)' : 'var(--color-background-brand)',
      fg: 'var(--pxl-text-brand)'
    },
    success: {
      bg: 'var(--color-background-success)',
      fg: 'var(--pxl-text-success)'
    },
    warning: {
      bg: 'var(--color-background-warning)',
      fg: 'var(--pxl-text-warning)'
    },
    danger: {
      bg: 'var(--color-background-danger)',
      fg: 'var(--pxl-text-danger)'
    }
  };
  const {
    bg,
    fg
  } = palettes[variant] || palettes.default;
  return /*#__PURE__*/React.createElement("span", {
    role: isInteractive ? 'button' : undefined,
    tabIndex: isInteractive ? 0 : undefined,
    onClick: onClick,
    onKeyDown: isInteractive ? e => {
      if (e.key === 'Enter' || e.key === ' ') onClick?.(e);
    } : undefined,
    className: className,
    style: {
      display: 'inline-flex',
      alignItems: 'center',
      gap: 6,
      height: 24,
      paddingLeft: icon ? 6 : 8,
      paddingRight: onRemove ? 4 : 8,
      background: bg,
      color: fg,
      borderRadius: 'var(--pxl-radius-sm)',
      fontFamily: 'var(--pxl-font-family)',
      fontSize: 12,
      fontWeight: 500,
      lineHeight: '16px',
      whiteSpace: 'nowrap',
      cursor: isInteractive ? 'pointer' : 'default',
      userSelect: 'none',
      ...style
    }
  }, icon && /*#__PURE__*/React.createElement("span", {
    style: {
      display: 'inline-flex',
      flexShrink: 0
    }
  }, icon), children, onRemove && /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: e => {
      e.stopPropagation();
      onRemove(e);
    },
    "aria-label": "Remove",
    style: {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      width: 16,
      height: 16,
      padding: 0,
      marginLeft: 0,
      border: 'none',
      background: 'transparent',
      color: fg,
      opacity: 0.7,
      borderRadius: 4,
      cursor: 'pointer'
    }
  }, /*#__PURE__*/React.createElement("svg", {
    width: "10",
    height: "10",
    viewBox: "0 0 10 10",
    fill: "none",
    "aria-hidden": true
  }, /*#__PURE__*/React.createElement("path", {
    d: "M1 1L9 9M9 1L1 9",
    stroke: "currentColor",
    strokeWidth: "1.5",
    strokeLinecap: "round"
  }))));
}
Object.assign(__ds_scope, { Tag });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/core/Tag.jsx", error: String((e && e.message) || e) }); }

// components/feedback/Badge.jsx
try { (() => {
/**
 * Mekari Pixel badge — small status pill, fixed 20-px height with semibold label.
 * Variants: default · brand · success · warning · danger · highlight · info.
 * Shape: rounded ('default') or pill ('full').
 */
function Badge({
  variant = 'default',
  shape = 'default',
  size = 'md',
  emphasis = 'subtle',
  children,
  className,
  style
}) {
  const palette = {
    default: {
      sub: {
        bg: 'var(--color-gray-neutral200)',
        fg: 'var(--color-gray-neutral800)'
      },
      bold: {
        bg: 'var(--color-gray-neutral800)',
        fg: 'var(--pxl-text-inverse)'
      }
    },
    brand: {
      sub: {
        bg: 'var(--color-background-brand)',
        fg: 'var(--pxl-text-brand)'
      },
      bold: {
        bg: 'var(--pxl-bg-brand)',
        fg: 'var(--pxl-text-inverse)'
      }
    },
    success: {
      sub: {
        bg: 'var(--color-background-success)',
        fg: 'var(--pxl-text-success)'
      },
      bold: {
        bg: 'var(--pxl-bg-success)',
        fg: 'var(--pxl-text-inverse)'
      }
    },
    warning: {
      sub: {
        bg: 'var(--color-background-warning)',
        fg: 'var(--pxl-text-warning)'
      },
      bold: {
        bg: 'var(--pxl-bg-warning)',
        fg: 'var(--color-gray-neutral1000)'
      }
    },
    danger: {
      sub: {
        bg: 'var(--color-background-danger)',
        fg: 'var(--pxl-text-danger)'
      },
      bold: {
        bg: 'var(--pxl-bg-danger)',
        fg: 'var(--pxl-text-inverse)'
      }
    },
    highlight: {
      sub: {
        bg: 'var(--color-background-highlight)',
        fg: 'var(--pxl-text-highlight)'
      },
      bold: {
        bg: 'var(--pxl-bg-highlight)',
        fg: 'var(--pxl-text-inverse)'
      }
    },
    info: {
      sub: {
        bg: 'var(--color-background-information)',
        fg: 'var(--pxl-text-brand)'
      },
      bold: {
        bg: 'var(--pxl-bg-info)',
        fg: 'var(--pxl-text-inverse)'
      }
    }
  };
  const {
    bg,
    fg
  } = (palette[variant] || palette.default)[emphasis === 'bold' ? 'bold' : 'sub'];
  const h = size === 'sm' ? 16 : 20;
  const fs = size === 'sm' ? 10 : 12;
  return /*#__PURE__*/React.createElement("span", {
    className: className,
    style: {
      display: 'inline-flex',
      alignItems: 'center',
      gap: 4,
      height: h,
      padding: `0 ${size === 'sm' ? 6 : 8}px`,
      background: bg,
      color: fg,
      borderRadius: shape === 'full' ? 999 : 'var(--pxl-radius-sm)',
      fontFamily: 'var(--pxl-font-family)',
      fontSize: fs,
      lineHeight: '16px',
      fontWeight: 600,
      whiteSpace: 'nowrap',
      ...style
    }
  }, children);
}
Object.assign(__ds_scope, { Badge });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/feedback/Badge.jsx", error: String((e && e.message) || e) }); }

// components/feedback/Banner.jsx
try { (() => {
const icons = {
  info: 'M10 18.333A8.333 8.333 0 1010 1.667a8.333 8.333 0 000 16.666zM10 13.333V10M10 6.667h.008',
  success: 'M16.667 5L7.5 14.167 3.333 10',
  warning: 'M10 6.667v3.333M10 13.333h.008M8.575 2.792l-6.83 11.41A1.667 1.667 0 003.169 16.667h13.66a1.667 1.667 0 001.425-2.464l-6.83-11.411a1.667 1.667 0 00-2.85 0z',
  danger: 'M10 6.667v3.333M10 13.333h.008M18.333 10A8.333 8.333 0 111.667 10a8.333 8.333 0 0116.666 0z'
};

/**
 * Pixel banner / alert — inline strip with icon + dismiss.
 * Variants: info · success · warning · danger.
 */
function Banner({
  variant = 'info',
  title,
  children,
  actions,
  onDismiss,
  emphasis = 'subtle',
  className,
  style
}) {
  const palette = {
    info: {
      bg: 'var(--color-background-information)',
      border: 'var(--color-indigo-indigo200)',
      fg: 'var(--pxl-text-brand)'
    },
    success: {
      bg: 'var(--color-background-success)',
      border: 'var(--color-green-green300)',
      fg: 'var(--pxl-text-success)'
    },
    warning: {
      bg: 'var(--color-background-warning)',
      border: 'var(--color-yellow-yellow300)',
      fg: 'var(--pxl-text-warning)'
    },
    danger: {
      bg: 'var(--color-background-danger)',
      border: 'var(--color-red-red300)',
      fg: 'var(--pxl-text-danger)'
    }
  }[variant];
  return /*#__PURE__*/React.createElement("div", {
    className: className,
    role: "status",
    style: {
      display: 'flex',
      gap: 12,
      padding: 12,
      background: palette.bg,
      border: `1px solid ${palette.border}`,
      borderRadius: 'var(--pxl-radius-md)',
      alignItems: 'flex-start',
      ...style
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      display: 'inline-flex',
      color: palette.fg,
      flexShrink: 0,
      marginTop: 1
    }
  }, /*#__PURE__*/React.createElement("svg", {
    width: "20",
    height: "20",
    viewBox: "0 0 20 20",
    fill: "none"
  }, /*#__PURE__*/React.createElement("path", {
    d: icons[variant],
    stroke: "currentColor",
    strokeWidth: "1.5",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }))), /*#__PURE__*/React.createElement("div", {
    style: {
      flex: 1,
      display: 'flex',
      flexDirection: 'column',
      gap: 4,
      minWidth: 0
    }
  }, title && /*#__PURE__*/React.createElement("span", {
    className: "pxl-label-semibold",
    style: {
      color: 'var(--pxl-text-default)'
    }
  }, title), children && /*#__PURE__*/React.createElement("span", {
    className: "pxl-body-sm",
    style: {
      color: 'var(--pxl-text-secondary)'
    }
  }, children), actions && /*#__PURE__*/React.createElement("div", {
    style: {
      marginTop: 4,
      display: 'flex',
      gap: 8
    }
  }, actions)), onDismiss && /*#__PURE__*/React.createElement("button", {
    onClick: onDismiss,
    "aria-label": "Dismiss",
    type: "button",
    style: {
      background: 'transparent',
      border: 'none',
      cursor: 'pointer',
      color: 'var(--pxl-icon-default)',
      padding: 4,
      borderRadius: 4,
      display: 'inline-flex',
      flexShrink: 0
    }
  }, /*#__PURE__*/React.createElement("svg", {
    width: "14",
    height: "14",
    viewBox: "0 0 14 14",
    fill: "none"
  }, /*#__PURE__*/React.createElement("path", {
    d: "M1 1L13 13M13 1L1 13",
    stroke: "currentColor",
    strokeWidth: "1.5",
    strokeLinecap: "round"
  }))));
}
Object.assign(__ds_scope, { Banner });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/feedback/Banner.jsx", error: String((e && e.message) || e) }); }

// components/feedback/Toast.jsx
try { (() => {
/** Pixel toast — floating notification. Place inside a fixed-position container. */
function Toast({
  variant = 'info',
  title,
  children,
  onDismiss,
  icon,
  action,
  className,
  style
}) {
  const palette = {
    info: {
      fg: 'var(--pxl-text-brand)',
      border: 'var(--color-indigo-indigo200)'
    },
    success: {
      fg: 'var(--pxl-text-success)',
      border: 'var(--color-green-green300)'
    },
    warning: {
      fg: 'var(--pxl-text-warning)',
      border: 'var(--color-yellow-yellow300)'
    },
    danger: {
      fg: 'var(--pxl-text-danger)',
      border: 'var(--color-red-red300)'
    },
    greeting: {
      fg: 'var(--pxl-text-default)',
      border: 'var(--pxl-border-default)'
    }
  }[variant];
  return /*#__PURE__*/React.createElement("div", {
    className: className,
    role: "status",
    style: {
      display: 'flex',
      gap: 12,
      padding: '12px 14px',
      background: 'var(--pxl-surface-card)',
      borderRadius: 'var(--pxl-radius-lg)',
      border: `1px solid ${palette.border}`,
      boxShadow: 'var(--pxl-shadow-md)',
      alignItems: 'flex-start',
      maxWidth: 380,
      ...style
    }
  }, icon && /*#__PURE__*/React.createElement("span", {
    style: {
      display: 'inline-flex',
      color: palette.fg,
      fontSize: 20,
      flexShrink: 0
    }
  }, icon), /*#__PURE__*/React.createElement("div", {
    style: {
      flex: 1,
      display: 'flex',
      flexDirection: 'column',
      gap: 2,
      minWidth: 0
    }
  }, title && /*#__PURE__*/React.createElement("span", {
    className: "pxl-label-semibold",
    style: {
      color: 'var(--pxl-text-default)'
    }
  }, title), children && /*#__PURE__*/React.createElement("span", {
    className: "pxl-body-sm",
    style: {
      color: 'var(--pxl-text-secondary)'
    }
  }, children), action && /*#__PURE__*/React.createElement("div", {
    style: {
      marginTop: 6
    }
  }, action)), onDismiss && /*#__PURE__*/React.createElement("button", {
    onClick: onDismiss,
    "aria-label": "Dismiss",
    type: "button",
    style: {
      background: 'transparent',
      border: 'none',
      cursor: 'pointer',
      color: 'var(--pxl-icon-default)',
      padding: 4,
      display: 'inline-flex',
      flexShrink: 0
    }
  }, /*#__PURE__*/React.createElement("svg", {
    width: "14",
    height: "14",
    viewBox: "0 0 14 14",
    fill: "none"
  }, /*#__PURE__*/React.createElement("path", {
    d: "M1 1L13 13M13 1L1 13",
    stroke: "currentColor",
    strokeWidth: "1.5",
    strokeLinecap: "round"
  }))));
}
Object.assign(__ds_scope, { Toast });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/feedback/Toast.jsx", error: String((e && e.message) || e) }); }

// components/feedback/Tooltip.jsx
try { (() => {
/** Pixel tooltip — hover-only dark pill with white text. */
function Tooltip({
  label,
  placement = 'top',
  children,
  className,
  style
}) {
  const [open, setOpen] = React.useState(false);
  const positionStyle = {
    top: {
      bottom: 'calc(100% + 6px)',
      left: '50%',
      transform: 'translateX(-50%)'
    },
    bottom: {
      top: 'calc(100% + 6px)',
      left: '50%',
      transform: 'translateX(-50%)'
    },
    left: {
      right: 'calc(100% + 6px)',
      top: '50%',
      transform: 'translateY(-50%)'
    },
    right: {
      left: 'calc(100% + 6px)',
      top: '50%',
      transform: 'translateY(-50%)'
    }
  }[placement];
  return /*#__PURE__*/React.createElement("span", {
    className: className,
    onMouseEnter: () => setOpen(true),
    onMouseLeave: () => setOpen(false),
    onFocus: () => setOpen(true),
    onBlur: () => setOpen(false),
    style: {
      position: 'relative',
      display: 'inline-flex',
      ...style
    }
  }, children, open && label && /*#__PURE__*/React.createElement("span", {
    role: "tooltip",
    style: {
      position: 'absolute',
      ...positionStyle,
      background: 'var(--color-gray-neutral1000)',
      color: 'var(--pxl-text-inverse)',
      fontFamily: 'var(--pxl-font-family)',
      fontSize: 12,
      lineHeight: '16px',
      fontWeight: 500,
      padding: '6px 8px',
      borderRadius: 'var(--pxl-radius-sm)',
      whiteSpace: 'nowrap',
      pointerEvents: 'none',
      zIndex: 100,
      boxShadow: 'var(--pxl-shadow-sm)'
    }
  }, label));
}
Object.assign(__ds_scope, { Tooltip });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/feedback/Tooltip.jsx", error: String((e && e.message) || e) }); }

// components/forms/Checkbox.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/** Pixel checkbox — 16×16 square, 4-px radius, indigo when checked. */
function Checkbox({
  checked,
  defaultChecked,
  onChange,
  indeterminate = false,
  disabled = false,
  label,
  description,
  id,
  className,
  style,
  ...rest
}) {
  const ref = React.useRef(null);
  const inputId = id || `pxl-cb-${Math.random().toString(36).slice(2, 9)}`;
  React.useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return /*#__PURE__*/React.createElement("label", {
    htmlFor: inputId,
    className: className,
    style: {
      display: 'inline-flex',
      alignItems: 'flex-start',
      gap: 8,
      cursor: disabled ? 'not-allowed' : 'pointer',
      opacity: disabled ? 0.4 : 1,
      ...style
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      position: 'relative',
      display: 'inline-flex',
      flexShrink: 0,
      marginTop: 2
    }
  }, /*#__PURE__*/React.createElement("input", _extends({
    ref: ref,
    id: inputId,
    type: "checkbox",
    checked: checked,
    defaultChecked: defaultChecked,
    disabled: disabled,
    onChange: onChange
  }, rest, {
    style: {
      position: 'absolute',
      opacity: 0,
      inset: 0,
      width: 16,
      height: 16,
      margin: 0,
      cursor: 'inherit'
    }
  })), /*#__PURE__*/React.createElement("span", {
    "aria-hidden": true,
    style: {
      width: 16,
      height: 16,
      background: checked || indeterminate ? 'var(--pxl-bg-brand)' : 'var(--pxl-surface-card)',
      border: `1px solid ${checked || indeterminate ? 'var(--pxl-bg-brand)' : 'var(--pxl-border-default)'}`,
      borderRadius: 4,
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      transition: 'all var(--pxl-duration-fast) var(--pxl-ease-standard)'
    }
  }, checked && !indeterminate && /*#__PURE__*/React.createElement("svg", {
    width: "10",
    height: "10",
    viewBox: "0 0 10 10",
    fill: "none"
  }, /*#__PURE__*/React.createElement("path", {
    d: "M1.5 5L4 7.5L8.5 2.5",
    stroke: "white",
    strokeWidth: "1.75",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  })), indeterminate && /*#__PURE__*/React.createElement("svg", {
    width: "10",
    height: "2",
    viewBox: "0 0 10 2",
    fill: "none"
  }, /*#__PURE__*/React.createElement("path", {
    d: "M1 1H9",
    stroke: "white",
    strokeWidth: "1.75",
    strokeLinecap: "round"
  })))), (label || description) && /*#__PURE__*/React.createElement("span", {
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: 2
    }
  }, label && /*#__PURE__*/React.createElement("span", {
    className: "pxl-label",
    style: {
      color: 'var(--pxl-text-default)'
    }
  }, label), description && /*#__PURE__*/React.createElement("span", {
    className: "pxl-body-sm",
    style: {
      color: 'var(--pxl-text-secondary)'
    }
  }, description)));
}

/** Pixel radio button — single-select sibling of Checkbox. */
function Radio({
  checked,
  defaultChecked,
  onChange,
  disabled = false,
  label,
  description,
  name,
  value,
  id,
  className,
  style,
  ...rest
}) {
  const inputId = id || `pxl-r-${Math.random().toString(36).slice(2, 9)}`;
  return /*#__PURE__*/React.createElement("label", {
    htmlFor: inputId,
    className: className,
    style: {
      display: 'inline-flex',
      alignItems: 'flex-start',
      gap: 8,
      cursor: disabled ? 'not-allowed' : 'pointer',
      opacity: disabled ? 0.4 : 1,
      ...style
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      position: 'relative',
      display: 'inline-flex',
      flexShrink: 0,
      marginTop: 2
    }
  }, /*#__PURE__*/React.createElement("input", _extends({
    id: inputId,
    type: "radio",
    name: name,
    value: value,
    checked: checked,
    defaultChecked: defaultChecked,
    disabled: disabled,
    onChange: onChange
  }, rest, {
    style: {
      position: 'absolute',
      opacity: 0,
      inset: 0,
      width: 16,
      height: 16,
      margin: 0,
      cursor: 'inherit'
    }
  })), /*#__PURE__*/React.createElement("span", {
    "aria-hidden": true,
    style: {
      width: 16,
      height: 16,
      borderRadius: '50%',
      background: 'var(--pxl-surface-card)',
      border: `1px solid ${checked ? 'var(--pxl-bg-brand)' : 'var(--pxl-border-default)'}`,
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      transition: 'border-color var(--pxl-duration-fast) var(--pxl-ease-standard)'
    }
  }, checked && /*#__PURE__*/React.createElement("span", {
    style: {
      width: 8,
      height: 8,
      borderRadius: '50%',
      background: 'var(--pxl-bg-brand)'
    }
  }))), (label || description) && /*#__PURE__*/React.createElement("span", {
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: 2
    }
  }, label && /*#__PURE__*/React.createElement("span", {
    className: "pxl-label",
    style: {
      color: 'var(--pxl-text-default)'
    }
  }, label), description && /*#__PURE__*/React.createElement("span", {
    className: "pxl-body-sm",
    style: {
      color: 'var(--pxl-text-secondary)'
    }
  }, description)));
}
Object.assign(__ds_scope, { Checkbox, Radio });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/forms/Checkbox.jsx", error: String((e && e.message) || e) }); }

// components/forms/Input.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/**
 * Mekari Pixel input — single-line text field with optional label, caption, prefix/suffix.
 */
function Input({
  label,
  caption,
  error,
  required = false,
  disabled = false,
  size = 'md',
  prefix = null,
  suffix = null,
  fullWidth = true,
  id,
  className,
  style,
  ...inputProps
}) {
  const inputId = id || `pxl-input-${Math.random().toString(36).slice(2, 9)}`;
  const h = size === 'sm' ? 28 : size === 'lg' ? 44 : 36;
  const fs = size === 'sm' ? 12 : 14;
  return /*#__PURE__*/React.createElement("div", {
    className: className,
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: 6,
      width: fullWidth ? '100%' : undefined,
      ...style
    }
  }, label && /*#__PURE__*/React.createElement("label", {
    htmlFor: inputId,
    className: "pxl-label-semibold",
    style: {
      color: 'var(--pxl-text-default)'
    }
  }, label, required && /*#__PURE__*/React.createElement("span", {
    style: {
      color: 'var(--pxl-text-danger)',
      marginLeft: 2
    }
  }, "*")), /*#__PURE__*/React.createElement("div", {
    className: "pxl-input-wrap",
    "data-error": error ? 'true' : undefined,
    "data-disabled": disabled ? 'true' : undefined,
    style: {
      display: 'flex',
      alignItems: 'center',
      height: h,
      padding: '0 12px',
      background: disabled ? 'var(--pxl-surface-disabled)' : 'var(--pxl-surface-card)',
      border: `1px solid ${error ? 'var(--pxl-border-danger)' : 'var(--pxl-border-default)'}`,
      borderBottomWidth: 1.5,
      borderRadius: 'var(--pxl-radius-sm)',
      transition: 'border-color var(--pxl-duration-fast) var(--pxl-ease-standard), box-shadow var(--pxl-duration-fast) var(--pxl-ease-standard)',
      gap: 8
    }
  }, prefix && /*#__PURE__*/React.createElement("span", {
    style: {
      display: 'inline-flex',
      color: 'var(--pxl-icon-default)',
      flexShrink: 0
    }
  }, prefix), /*#__PURE__*/React.createElement("input", _extends({
    id: inputId,
    disabled: disabled,
    "aria-invalid": error ? 'true' : undefined,
    style: {
      flex: 1,
      border: 'none',
      outline: 'none',
      background: 'transparent',
      fontFamily: 'var(--pxl-font-family)',
      fontSize: fs,
      lineHeight: '20px',
      color: 'var(--pxl-text-default)',
      width: '100%',
      padding: 0
    }
  }, inputProps)), suffix && /*#__PURE__*/React.createElement("span", {
    style: {
      display: 'inline-flex',
      color: 'var(--pxl-icon-default)',
      flexShrink: 0
    }
  }, suffix)), (error || caption) && /*#__PURE__*/React.createElement("span", {
    className: "pxl-label-sm",
    style: {
      color: error ? 'var(--pxl-text-danger)' : 'var(--pxl-text-secondary)'
    }
  }, error || caption));
}
if (typeof document !== 'undefined' && !document.getElementById('pxl-input-style')) {
  const s = document.createElement('style');
  s.id = 'pxl-input-style';
  s.textContent = `
    .pxl-input-wrap:focus-within { border-color: var(--pxl-border-focused) !important; box-shadow: var(--pxl-shadow-focus); }
    .pxl-input-wrap[data-error="true"]:focus-within { box-shadow: var(--pxl-shadow-focus-danger); }
    .pxl-input-wrap input::placeholder { color: var(--pxl-text-placeholder); }
  `;
  document.head.appendChild(s);
}
Object.assign(__ds_scope, { Input });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/forms/Input.jsx", error: String((e && e.message) || e) }); }

// components/forms/Select.jsx
try { (() => {
/**
 * Mekari Pixel select — dropdown menu matching the Input field chrome.
 * options: [{ value, label }] or string[]. Controlled via value/onChange.
 */
function Select({
  label,
  caption,
  error,
  required = false,
  disabled = false,
  size = 'md',
  placeholder = 'Select…',
  options = [],
  value,
  defaultValue,
  onChange,
  fullWidth = true,
  id,
  className,
  style
}) {
  const selectId = id || `pxl-select-${Math.random().toString(36).slice(2, 9)}`;
  const [open, setOpen] = React.useState(false);
  const [internal, setInternal] = React.useState(defaultValue ?? '');
  const isControlled = value !== undefined;
  const current = isControlled ? value : internal;
  const wrapRef = React.useRef(null);
  const norm = options.map(o => typeof o === 'string' ? {
    value: o,
    label: o
  } : o);
  const selected = norm.find(o => o.value === current);
  const h = size === 'sm' ? 28 : size === 'lg' ? 44 : 36;
  const fs = size === 'sm' ? 12 : 14;
  React.useEffect(() => {
    if (!open) return;
    const onDoc = e => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);
  const pick = v => {
    if (!isControlled) setInternal(v);
    onChange?.(v);
    setOpen(false);
  };
  return /*#__PURE__*/React.createElement("div", {
    className: className,
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: 6,
      width: fullWidth ? '100%' : undefined,
      ...style
    }
  }, label && /*#__PURE__*/React.createElement("label", {
    htmlFor: selectId,
    className: "pxl-label-semibold",
    style: {
      color: 'var(--pxl-text-default)'
    }
  }, label, required && /*#__PURE__*/React.createElement("span", {
    style: {
      color: 'var(--pxl-text-danger)',
      marginLeft: 2
    }
  }, "*")), /*#__PURE__*/React.createElement("div", {
    ref: wrapRef,
    style: {
      position: 'relative'
    }
  }, /*#__PURE__*/React.createElement("button", {
    id: selectId,
    type: "button",
    disabled: disabled,
    "aria-haspopup": "listbox",
    "aria-expanded": open,
    onClick: () => !disabled && setOpen(o => !o),
    className: "pxl-select-trigger",
    "data-error": error ? 'true' : undefined,
    "data-open": open ? 'true' : undefined,
    style: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      width: '100%',
      height: h,
      padding: '0 10px 0 12px',
      background: disabled ? 'var(--pxl-surface-disabled)' : 'var(--pxl-surface-card)',
      border: `1px solid ${error ? 'var(--pxl-border-danger)' : 'var(--pxl-border-default)'}`,
      borderBottomWidth: 1.5,
      borderRadius: 'var(--pxl-radius-sm)',
      fontFamily: 'var(--pxl-font-family)',
      fontSize: fs,
      lineHeight: '20px',
      color: selected ? 'var(--pxl-text-default)' : 'var(--pxl-text-placeholder)',
      cursor: disabled ? 'not-allowed' : 'pointer',
      textAlign: 'left',
      transition: 'border-color var(--pxl-duration-fast) var(--pxl-ease-standard), box-shadow var(--pxl-duration-fast) var(--pxl-ease-standard)'
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      flex: 1,
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      whiteSpace: 'nowrap'
    }
  }, selected ? selected.label : placeholder), /*#__PURE__*/React.createElement("svg", {
    width: "16",
    height: "16",
    viewBox: "0 0 24 24",
    fill: "none",
    style: {
      flexShrink: 0,
      color: 'var(--pxl-icon-default)',
      transform: open ? 'rotate(180deg)' : 'none',
      transition: 'transform var(--pxl-duration-fast) var(--pxl-ease-standard)'
    },
    "aria-hidden": true
  }, /*#__PURE__*/React.createElement("path", {
    d: "M6 9l6 6 6-6",
    stroke: "currentColor",
    strokeWidth: "1.5",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }))), open && /*#__PURE__*/React.createElement("div", {
    role: "listbox",
    style: {
      position: 'absolute',
      top: 'calc(100% + 4px)',
      left: 0,
      right: 0,
      zIndex: 30,
      maxHeight: 240,
      overflow: 'auto',
      background: 'var(--pxl-surface-card)',
      border: '1px solid var(--pxl-border-default)',
      borderRadius: 'var(--pxl-radius-md)',
      boxShadow: 'var(--pxl-shadow-md)',
      padding: 4
    }
  }, norm.map(o => {
    const active = o.value === current;
    return /*#__PURE__*/React.createElement("button", {
      key: o.value,
      type: "button",
      role: "option",
      "aria-selected": active,
      onClick: () => pick(o.value),
      className: "pxl-select-option",
      style: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        width: '100%',
        padding: '8px 10px',
        background: active ? 'var(--color-background-brand)' : 'transparent',
        color: active ? 'var(--pxl-text-brand)' : 'var(--pxl-text-default)',
        border: 'none',
        borderRadius: 'var(--pxl-radius-sm)',
        cursor: 'pointer',
        fontFamily: 'var(--pxl-font-family)',
        fontSize: fs,
        lineHeight: '20px',
        fontWeight: active ? 600 : 400,
        textAlign: 'left'
      }
    }, /*#__PURE__*/React.createElement("span", {
      style: {
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap'
      }
    }, o.label), active && /*#__PURE__*/React.createElement("svg", {
      width: "16",
      height: "16",
      viewBox: "0 0 24 24",
      fill: "none",
      style: {
        flexShrink: 0
      },
      "aria-hidden": true
    }, /*#__PURE__*/React.createElement("path", {
      d: "M20 6L9 17l-5-5",
      stroke: "currentColor",
      strokeWidth: "1.75",
      strokeLinecap: "round",
      strokeLinejoin: "round"
    })));
  }))), (error || caption) && /*#__PURE__*/React.createElement("span", {
    className: "pxl-label-sm",
    style: {
      color: error ? 'var(--pxl-text-danger)' : 'var(--pxl-text-secondary)'
    }
  }, error || caption));
}
if (typeof document !== 'undefined' && !document.getElementById('pxl-select-style')) {
  const s = document.createElement('style');
  s.id = 'pxl-select-style';
  s.textContent = `
    .pxl-select-trigger[data-open="true"] { border-color: var(--pxl-border-focused) !important; box-shadow: var(--pxl-shadow-focus); }
    .pxl-select-trigger:not(:disabled):hover { border-color: var(--pxl-border-bold); }
    .pxl-select-option:hover { background: var(--color-background-neutral-hovered) !important; }
    .pxl-select-option[aria-selected="true"]:hover { background: var(--color-background-brand-pressed) !important; }
  `;
  document.head.appendChild(s);
}
Object.assign(__ds_scope, { Select });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/forms/Select.jsx", error: String((e && e.message) || e) }); }

// components/forms/Switch.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/** Pixel toggle switch — 32×20 with a 16-px thumb. Indigo when on. */
function Switch({
  checked,
  defaultChecked,
  onChange,
  disabled = false,
  label,
  id,
  className,
  style,
  ...rest
}) {
  const [internalOn, setInternalOn] = React.useState(defaultChecked ?? false);
  const isControlled = checked !== undefined;
  const on = isControlled ? checked : internalOn;
  const handle = e => {
    if (!isControlled) setInternalOn(e.target.checked);
    onChange?.(e);
  };
  const inputId = id || `pxl-sw-${Math.random().toString(36).slice(2, 9)}`;
  return /*#__PURE__*/React.createElement("label", {
    htmlFor: inputId,
    className: className,
    style: {
      display: 'inline-flex',
      alignItems: 'center',
      gap: 8,
      cursor: disabled ? 'not-allowed' : 'pointer',
      opacity: disabled ? 0.4 : 1,
      ...style
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      position: 'relative',
      display: 'inline-flex'
    }
  }, /*#__PURE__*/React.createElement("input", _extends({
    id: inputId,
    type: "checkbox",
    checked: on,
    disabled: disabled,
    onChange: handle
  }, rest, {
    style: {
      position: 'absolute',
      opacity: 0,
      inset: 0,
      margin: 0,
      cursor: 'inherit'
    }
  })), /*#__PURE__*/React.createElement("span", {
    "aria-hidden": true,
    style: {
      width: 32,
      height: 20,
      borderRadius: 999,
      background: on ? 'var(--pxl-bg-brand)' : 'var(--color-gray-neutral400)',
      transition: 'background var(--pxl-duration-base) var(--pxl-ease-standard)',
      padding: 2,
      display: 'inline-flex'
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      width: 16,
      height: 16,
      borderRadius: '50%',
      background: 'white',
      transform: on ? 'translateX(12px)' : 'translateX(0)',
      transition: 'transform var(--pxl-duration-base) var(--pxl-ease-standard)',
      boxShadow: '0 1px 2px rgba(0,0,0,0.2)'
    }
  }))), label && /*#__PURE__*/React.createElement("span", {
    className: "pxl-label",
    style: {
      color: 'var(--pxl-text-default)'
    }
  }, label));
}
Object.assign(__ds_scope, { Switch });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/forms/Switch.jsx", error: String((e && e.message) || e) }); }

// components/navigation/HeaderBar.jsx
try { (() => {
/**
 * Mekari Pixel header bar — full-width white strip across the top of product surfaces.
 * Default lockup is OfficelessLogo on the left + utility icons + user chip on the right.
 */
function HeaderBar({
  logo = /*#__PURE__*/React.createElement(__ds_scope.OfficelessLogo, {
    size: 28
  }),
  search,
  utilities,
  // override: ReactNode list
  user,
  // { name, src, company }
  onAppSwitch,
  onHelp,
  onNotify,
  notificationCount,
  className,
  style
}) {
  const defaultUtilities = /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(__ds_scope.IconButton, {
    ariaLabel: "Help",
    onClick: onHelp
  }, /*#__PURE__*/React.createElement(__ds_scope.Icon, {
    name: "helpCircle",
    size: 20
  })), /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'relative'
    }
  }, /*#__PURE__*/React.createElement(__ds_scope.IconButton, {
    ariaLabel: "Notifications",
    onClick: onNotify
  }, /*#__PURE__*/React.createElement(__ds_scope.Icon, {
    name: "bell",
    size: 20
  })), notificationCount > 0 && /*#__PURE__*/React.createElement("span", {
    style: {
      position: 'absolute',
      top: 4,
      right: 4,
      background: 'var(--pxl-bg-danger)',
      color: 'var(--pxl-text-inverse)',
      fontSize: 10,
      fontWeight: 700,
      lineHeight: 1,
      padding: '2px 4px',
      borderRadius: 999,
      minWidth: 14,
      textAlign: 'center',
      boxShadow: '0 0 0 2px var(--pxl-surface-card)'
    }
  }, notificationCount > 99 ? '99+' : notificationCount)), /*#__PURE__*/React.createElement(__ds_scope.IconButton, {
    ariaLabel: "Switch app",
    onClick: onAppSwitch
  }, /*#__PURE__*/React.createElement(__ds_scope.Icon, {
    name: "grid",
    size: 20
  })));
  return /*#__PURE__*/React.createElement("header", {
    className: className,
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 24,
      height: 56,
      padding: '0 24px',
      background: 'var(--pxl-surface-card)',
      borderBottom: '1px solid var(--pxl-border-default)',
      flexShrink: 0,
      ...style
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 16
    }
  }, logo), /*#__PURE__*/React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, search), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 4
    }
  }, utilities || defaultUtilities), user && /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 10,
      paddingLeft: 12,
      marginLeft: 4,
      borderLeft: '1px solid var(--pxl-border-default)'
    }
  }, /*#__PURE__*/React.createElement(__ds_scope.Avatar, {
    src: user.src,
    name: user.name,
    size: 32,
    status: "online",
    shape: "circle"
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexDirection: 'column',
      lineHeight: 1.3
    }
  }, /*#__PURE__*/React.createElement("span", {
    className: "pxl-label-semibold",
    style: {
      color: 'var(--pxl-text-default)'
    }
  }, user.name), user.company && /*#__PURE__*/React.createElement("span", {
    className: "pxl-label-sm",
    style: {
      color: 'var(--pxl-text-secondary)'
    }
  }, user.company))));
}
Object.assign(__ds_scope, { HeaderBar });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/navigation/HeaderBar.jsx", error: String((e && e.message) || e) }); }

// components/navigation/Sidebar.jsx
try { (() => {
/**
 * Mekari Pixel sidebar — left-edge navigation rail.
 * Two layout modes: 'rail' (compact, 64 px wide, icon-only) and 'expanded' (240 px wide).
 *
 * sections: [{ heading?: string, items: [{ id, label, icon: <IconName>, badge?, active?, onClick? }] }]
 */
function Sidebar({
  sections = [],
  mode = 'expanded',
  logo,
  footer,
  activeId,
  onSelect,
  className,
  style
}) {
  const isRail = mode === 'rail';
  return /*#__PURE__*/React.createElement("aside", {
    className: className,
    style: {
      width: isRail ? 64 : 240,
      height: '100%',
      background: 'var(--pxl-surface-card)',
      borderRight: '1px solid var(--pxl-border-default)',
      display: 'flex',
      flexDirection: 'column',
      flexShrink: 0,
      ...style
    }
  }, logo && /*#__PURE__*/React.createElement("div", {
    style: {
      padding: isRail ? 12 : 16,
      display: 'flex',
      alignItems: 'center',
      gap: 8,
      height: 56,
      borderBottom: '1px solid var(--pxl-border-default)'
    }
  }, logo), /*#__PURE__*/React.createElement("nav", {
    style: {
      flex: 1,
      padding: 8,
      overflow: 'auto',
      display: 'flex',
      flexDirection: 'column',
      gap: 16
    }
  }, sections.map((section, si) => /*#__PURE__*/React.createElement("div", {
    key: si,
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: 2
    }
  }, section.heading && !isRail && /*#__PURE__*/React.createElement("div", {
    className: "pxl-overline",
    style: {
      padding: '8px 12px 4px'
    }
  }, section.heading), section.items.map(item => {
    const active = item.id === activeId || item.active;
    return /*#__PURE__*/React.createElement("button", {
      key: item.id,
      type: "button",
      onClick: () => {
        item.onClick?.();
        onSelect?.(item.id);
      },
      className: "pxl-side-item",
      "data-active": active ? 'true' : undefined,
      style: {
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        width: '100%',
        padding: isRail ? '10px 0' : '8px 12px',
        justifyContent: isRail ? 'center' : 'flex-start',
        background: active ? 'var(--color-background-brand)' : 'transparent',
        color: active ? 'var(--pxl-text-brand)' : 'var(--pxl-text-secondary)',
        border: 'none',
        borderRadius: 'var(--pxl-radius-md)',
        fontFamily: 'var(--pxl-font-family)',
        fontSize: 14,
        fontWeight: 600,
        lineHeight: '20px',
        textAlign: 'left',
        cursor: 'pointer',
        position: 'relative',
        transition: 'background var(--pxl-duration-fast) var(--pxl-ease-standard)'
      }
    }, /*#__PURE__*/React.createElement(__ds_scope.Icon, {
      name: item.icon,
      size: 20
    }), !isRail && /*#__PURE__*/React.createElement("span", {
      style: {
        flex: 1
      }
    }, item.label), !isRail && item.badge != null && /*#__PURE__*/React.createElement("span", {
      style: {
        background: active ? 'var(--pxl-bg-brand)' : 'var(--color-gray-neutral200)',
        color: active ? 'var(--pxl-text-inverse)' : 'var(--pxl-text-secondary)',
        fontSize: 11,
        fontWeight: 600,
        padding: '0 6px',
        borderRadius: 999,
        minWidth: 18,
        height: 18,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center'
      }
    }, item.badge));
  })))), footer && /*#__PURE__*/React.createElement("div", {
    style: {
      padding: 8,
      borderTop: '1px solid var(--pxl-border-default)'
    }
  }, footer));
}
if (typeof document !== 'undefined' && !document.getElementById('pxl-side-style')) {
  const s = document.createElement('style');
  s.id = 'pxl-side-style';
  s.textContent = `
    .pxl-side-item:hover { background: var(--color-background-neutral-hovered) !important; color: var(--pxl-text-default) !important; }
    .pxl-side-item[data-active="true"]:hover { background: var(--color-background-brand-pressed) !important; color: var(--pxl-text-brand) !important; }
  `;
  document.head.appendChild(s);
}
Object.assign(__ds_scope, { Sidebar });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/navigation/Sidebar.jsx", error: String((e && e.message) || e) }); }

// components/navigation/Tabs.jsx
try { (() => {
/**
 * Pixel tabs — bottom-bordered tab row.
 * Pass either { items: [{ id, label, badge }], activeId, onChange } or use Tab as children.
 */
function Tabs({
  items = [],
  activeId,
  onChange,
  className,
  style,
  children
}) {
  return /*#__PURE__*/React.createElement("div", {
    role: "tablist",
    className: className,
    style: {
      display: 'flex',
      gap: 4,
      borderBottom: '1px solid var(--pxl-border-default)',
      ...style
    }
  }, items.length > 0 ? items.map(it => /*#__PURE__*/React.createElement("button", {
    key: it.id,
    role: "tab",
    "aria-selected": activeId === it.id,
    onClick: () => onChange?.(it.id),
    type: "button",
    style: tabStyle(activeId === it.id)
  }, it.label, it.badge != null && /*#__PURE__*/React.createElement("span", {
    style: {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      minWidth: 18,
      height: 18,
      padding: '0 5px',
      background: activeId === it.id ? 'var(--color-background-brand)' : 'var(--color-gray-neutral200)',
      color: activeId === it.id ? 'var(--pxl-text-brand)' : 'var(--pxl-text-secondary)',
      fontSize: 11,
      fontWeight: 600,
      borderRadius: 999
    }
  }, it.badge))) : children);
}
function tabStyle(active) {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    padding: '10px 12px',
    background: 'transparent',
    border: 'none',
    borderBottom: `2px solid ${active ? 'var(--pxl-border-brand)' : 'transparent'}`,
    color: active ? 'var(--pxl-text-brand)' : 'var(--pxl-text-secondary)',
    fontFamily: 'var(--pxl-font-family)',
    fontSize: 14,
    lineHeight: '20px',
    fontWeight: 600,
    cursor: 'pointer',
    marginBottom: -1
  };
}
function Tab({
  active,
  onClick,
  badge,
  children
}) {
  return /*#__PURE__*/React.createElement("button", {
    role: "tab",
    "aria-selected": !!active,
    onClick: onClick,
    type: "button",
    style: tabStyle(active)
  }, children, badge != null && /*#__PURE__*/React.createElement("span", {
    style: {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      minWidth: 18,
      height: 18,
      padding: '0 5px',
      background: active ? 'var(--color-background-brand)' : 'var(--color-gray-neutral200)',
      color: active ? 'var(--pxl-text-brand)' : 'var(--pxl-text-secondary)',
      fontSize: 11,
      fontWeight: 600,
      borderRadius: 999
    }
  }, badge));
}
Object.assign(__ds_scope, { Tabs, Tab });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/navigation/Tabs.jsx", error: String((e && e.message) || e) }); }

// components/surface/Card.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/**
 * Mekari Pixel card — opaque white surface, 8 or 12 px rounded.
 * Seamless by default (no border) — separation comes from the white-on-off-white
 * surface contrast plus a whisper-soft shadow. Opt into a hairline with `bordered`.
 */
function Card({
  padding = 'lg',
  radius = 'lg',
  elevation = 'xs',
  bordered = false,
  as = 'div',
  children,
  className,
  style,
  ...rest
}) {
  const Tag = as;
  const padMap = {
    none: 0,
    sm: 12,
    md: 16,
    lg: 24,
    xl: 32
  };
  const radMap = {
    sm: 'var(--pxl-radius-sm)',
    md: 'var(--pxl-radius-md)',
    lg: 'var(--pxl-radius-lg)',
    xl: 'var(--pxl-radius-xl)'
  };
  const shadMap = {
    none: 'none',
    xs: 'var(--pxl-shadow-xs)',
    sm: 'var(--pxl-shadow-sm)',
    md: 'var(--pxl-shadow-md)',
    lg: 'var(--pxl-shadow-lg)'
  };
  return /*#__PURE__*/React.createElement(Tag, _extends({
    className: className,
    style: {
      background: 'var(--pxl-surface-card)',
      borderRadius: radMap[radius] || radius,
      padding: padMap[padding] != null ? padMap[padding] : padding,
      border: bordered ? '1px solid var(--pxl-border-default)' : 'none',
      boxShadow: shadMap[elevation] || elevation,
      ...style
    }
  }, rest), children);
}
function CardHeader({
  title,
  subtitle,
  action,
  children,
  style
}) {
  return /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 12,
      paddingBottom: 16,
      borderBottom: '1px solid var(--pxl-border-subtle)',
      marginBottom: 16,
      ...style
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: 2
    }
  }, title && /*#__PURE__*/React.createElement("span", {
    className: "pxl-h3",
    style: {
      color: 'var(--pxl-text-default)'
    }
  }, title), subtitle && /*#__PURE__*/React.createElement("span", {
    className: "pxl-body-sm",
    style: {
      color: 'var(--pxl-text-secondary)'
    }
  }, subtitle), children), action && /*#__PURE__*/React.createElement("div", {
    style: {
      flexShrink: 0
    }
  }, action));
}
Object.assign(__ds_scope, { Card, CardHeader });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/surface/Card.jsx", error: String((e && e.message) || e) }); }

// ui_kits/officeless/App.jsx
try { (() => {
// Officeless — top-level app shell wiring together every screen.
(function () {
  const {
    HeaderBar,
    Sidebar,
    OfficelessLogo,
    Icon,
    IconButton,
    Input
  } = window.MekariPixelDesignSystem_513218;
  function App() {
    const {
      SIDEBAR_SECTIONS
    } = window.OFFICELESS_DATA;
    const [active, setActive] = React.useState('home');
    const [person, setPerson] = React.useState(null);
    const Dashboard = window.OfficelessDashboard;
    const Directory = window.OfficelessDirectory;
    const EmployeeDrawer = window.OfficelessEmployeeDrawer;
    let screen;
    if (active === 'home') screen = /*#__PURE__*/React.createElement(Dashboard, null);else if (active === 'directory') screen = /*#__PURE__*/React.createElement(Directory, {
      onOpenEmployee: setPerson
    });else screen = /*#__PURE__*/React.createElement(ComingSoon, {
      id: active
    });
    return /*#__PURE__*/React.createElement("div", {
      className: "app-shell"
    }, /*#__PURE__*/React.createElement(Sidebar, {
      logo: /*#__PURE__*/React.createElement(OfficelessLogo, {
        size: 24
      }),
      sections: SIDEBAR_SECTIONS,
      activeId: active,
      onSelect: setActive,
      footer: /*#__PURE__*/React.createElement("button", {
        onClick: () => setActive('settings'),
        className: "pxl-side-item",
        style: {
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          width: '100%',
          padding: '8px 12px',
          background: 'transparent',
          border: 'none',
          borderRadius: 'var(--pxl-radius-md)',
          color: 'var(--pxl-text-secondary)',
          fontFamily: 'var(--pxl-font-family)',
          fontSize: 14,
          fontWeight: 600,
          cursor: 'pointer'
        }
      }, /*#__PURE__*/React.createElement(Icon, {
        name: "settings",
        size: 20
      }), " Settings")
    }), /*#__PURE__*/React.createElement("div", {
      className: "app-main"
    }, /*#__PURE__*/React.createElement(HeaderBar, {
      search: /*#__PURE__*/React.createElement("div", {
        style: {
          maxWidth: 420
        }
      }, /*#__PURE__*/React.createElement(Input, {
        size: "sm",
        placeholder: "Search people, payslips, requests\u2026",
        prefix: /*#__PURE__*/React.createElement(Icon, {
          name: "search",
          size: 16
        })
      })),
      notificationCount: 3,
      user: {
        name: 'Alexandria Park',
        company: 'PT Central Perk Indonesia'
      },
      onAppSwitch: () => {}
    }), /*#__PURE__*/React.createElement("div", {
      className: "app-scroll"
    }, screen)), person && /*#__PURE__*/React.createElement(EmployeeDrawer, {
      person: person,
      onClose: () => setPerson(null)
    }));
  }
  function ComingSoon({
    id
  }) {
    const titles = {
      org: 'Org chart',
      attendance: 'Attendance',
      leave: 'Time off',
      payroll: 'Payroll',
      expense: 'Expense',
      reports: 'Reports',
      settings: 'Settings'
    };
    return /*#__PURE__*/React.createElement("div", {
      style: {
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
        color: 'var(--pxl-text-secondary)'
      }
    }, /*#__PURE__*/React.createElement("div", {
      style: {
        width: 56,
        height: 56,
        borderRadius: 'var(--pxl-radius-xl)',
        background: 'var(--color-background-brand)',
        color: 'var(--pxl-text-brand)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
      }
    }, /*#__PURE__*/React.createElement(Icon, {
      name: "grid",
      size: 28
    })), /*#__PURE__*/React.createElement("h2", {
      className: "pxl-h2"
    }, titles[id] || 'Page'), /*#__PURE__*/React.createElement("p", {
      className: "pxl-body",
      style: {
        color: 'var(--pxl-text-secondary)'
      }
    }, "This surface isn't part of the kit demo \u2014 open ", /*#__PURE__*/React.createElement("strong", {
      style: {
        fontWeight: 600
      }
    }, "Home"), " or ", /*#__PURE__*/React.createElement("strong", {
      style: {
        fontWeight: 600
      }
    }, "People"), "."));
  }
  ReactDOM.createRoot(document.getElementById('root')).render(/*#__PURE__*/React.createElement(App, null));
})();
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/officeless/App.jsx", error: String((e && e.message) || e) }); }

// ui_kits/officeless/Dashboard.jsx
try { (() => {
// Officeless — Home dashboard screen.
(function () {
  const {
    Card,
    CardHeader,
    Button,
    Badge,
    Avatar,
    AvatarGroup,
    Icon,
    Banner,
    Tag
  } = window.MekariPixelDesignSystem_513218;
  function StatCard({
    label,
    value,
    delta,
    deltaVariant,
    icon
  }) {
    return /*#__PURE__*/React.createElement(Card, {
      padding: "lg",
      elevation: "xs",
      style: {
        flex: 1,
        minWidth: 0
      }
    }, /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-start'
      }
    }, /*#__PURE__*/React.createElement("span", {
      className: "pxl-label",
      style: {
        color: 'var(--pxl-text-secondary)'
      }
    }, label), /*#__PURE__*/React.createElement("span", {
      style: {
        color: 'var(--pxl-icon-default)'
      }
    }, /*#__PURE__*/React.createElement(Icon, {
      name: icon,
      size: 18
    }))), /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        alignItems: 'baseline',
        gap: 8,
        marginTop: 10
      }
    }, /*#__PURE__*/React.createElement("span", {
      className: "pxl-display",
      style: {
        fontSize: 32,
        lineHeight: '40px'
      }
    }, value), delta && /*#__PURE__*/React.createElement(Badge, {
      variant: deltaVariant
    }, delta)));
  }
  function QuickAction({
    icon,
    label,
    onClick
  }) {
    return /*#__PURE__*/React.createElement("button", {
      className: "pxl-quick-action",
      onClick: onClick,
      style: {
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        alignItems: 'flex-start',
        padding: 16,
        background: 'var(--pxl-surface-card)',
        border: '1px solid var(--pxl-border-default)',
        borderRadius: 'var(--pxl-radius-lg)',
        cursor: 'pointer',
        flex: 1,
        textAlign: 'left',
        transition: 'box-shadow var(--pxl-duration-fast) var(--pxl-ease-standard), border-color var(--pxl-duration-fast)'
      }
    }, /*#__PURE__*/React.createElement("span", {
      style: {
        width: 36,
        height: 36,
        borderRadius: 'var(--pxl-radius-md)',
        background: 'var(--color-background-brand)',
        color: 'var(--pxl-text-brand)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
      }
    }, /*#__PURE__*/React.createElement(Icon, {
      name: icon,
      size: 20
    })), /*#__PURE__*/React.createElement("span", {
      className: "pxl-label-semibold"
    }, label));
  }
  function Dashboard() {
    const {
      OFFICELESS_PEOPLE
    } = window.OFFICELESS_DATA;
    const activity = [{
      who: 'Eka Putri',
      what: 'joined as QA Engineer',
      when: '2h ago',
      icon: 'userPlus',
      color: 'var(--pxl-text-success)'
    }, {
      who: 'Andi Pratama',
      what: 'requested 3 days annual leave',
      when: '5h ago',
      icon: 'calendar',
      color: 'var(--pxl-text-warning)'
    }, {
      who: 'Bunga Lestari',
      what: 'submitted an expense claim · Rp 1.250.000',
      when: 'Yesterday',
      icon: 'receipt',
      color: 'var(--pxl-text-brand)'
    }, {
      who: 'Dimas Anggara',
      what: 'updated banking details',
      when: 'Yesterday',
      icon: 'creditCard',
      color: 'var(--pxl-text-secondary)'
    }];
    return /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        flexDirection: 'column',
        gap: 24,
        padding: 32,
        maxWidth: 1100
      }
    }, /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 16
      }
    }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h1", {
      className: "pxl-h1"
    }, "Good afternoon, Alexandria \u26C5\uFE0F"), /*#__PURE__*/React.createElement("p", {
      className: "pxl-body",
      style: {
        color: 'var(--pxl-text-secondary)',
        marginTop: 4
      }
    }, "Here's what's happening at PT Central Perk Indonesia today.")), /*#__PURE__*/React.createElement(Button, {
      variant: "primary",
      leftIcon: /*#__PURE__*/React.createElement(Icon, {
        name: "plus",
        size: 16
      })
    }, "Add employee")), /*#__PURE__*/React.createElement(Banner, {
      variant: "warning",
      title: "3 payslips need your approval before the Dec 25 cutoff",
      actions: /*#__PURE__*/React.createElement(Button, {
        size: "sm",
        variant: "secondary"
      }, "Review payroll"),
      onDismiss: () => {}
    }), /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        gap: 16,
        flexWrap: 'wrap'
      }
    }, /*#__PURE__*/React.createElement(StatCard, {
      label: "Total employees",
      value: "623",
      delta: "+4 this week",
      deltaVariant: "success",
      icon: "users"
    }), /*#__PURE__*/React.createElement(StatCard, {
      label: "Present today",
      value: "591",
      delta: "94.8%",
      deltaVariant: "brand",
      icon: "checkCircle"
    }), /*#__PURE__*/React.createElement(StatCard, {
      label: "On leave",
      value: "18",
      delta: "8 pending",
      deltaVariant: "warning",
      icon: "calendar"
    }), /*#__PURE__*/React.createElement(StatCard, {
      label: "Open roles",
      value: "7",
      icon: "briefcase"
    })), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("span", {
      className: "pxl-overline",
      style: {
        display: 'block',
        marginBottom: 10
      }
    }, "Quick actions"), /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        gap: 12,
        flexWrap: 'wrap'
      }
    }, /*#__PURE__*/React.createElement(QuickAction, {
      icon: "userPlus",
      label: "Add employee"
    }), /*#__PURE__*/React.createElement(QuickAction, {
      icon: "receipt",
      label: "Run payroll"
    }), /*#__PURE__*/React.createElement(QuickAction, {
      icon: "calendar",
      label: "Approve leave"
    }), /*#__PURE__*/React.createElement(QuickAction, {
      icon: "fileText",
      label: "Generate report"
    }), /*#__PURE__*/React.createElement(QuickAction, {
      icon: "send",
      label: "Broadcast"
    }))), /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'grid',
        gridTemplateColumns: '1.6fr 1fr',
        gap: 16
      }
    }, /*#__PURE__*/React.createElement(Card, {
      padding: "lg",
      elevation: "xs"
    }, /*#__PURE__*/React.createElement(CardHeader, {
      title: "Recent activity",
      subtitle: "Across your workspace",
      action: /*#__PURE__*/React.createElement(Button, {
        variant: "tertiary",
        size: "sm"
      }, "View all")
    }), /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        flexDirection: 'column'
      }
    }, activity.map((a, i) => /*#__PURE__*/React.createElement("div", {
      key: i,
      style: {
        display: 'flex',
        gap: 12,
        alignItems: 'flex-start',
        padding: '12px 0',
        borderBottom: i < activity.length - 1 ? '1px solid var(--pxl-border-subtle)' : 'none'
      }
    }, /*#__PURE__*/React.createElement("span", {
      style: {
        color: a.color,
        marginTop: 1
      }
    }, /*#__PURE__*/React.createElement(Icon, {
      name: a.icon,
      size: 18
    })), /*#__PURE__*/React.createElement("div", {
      style: {
        flex: 1
      }
    }, /*#__PURE__*/React.createElement("span", {
      className: "pxl-label"
    }, /*#__PURE__*/React.createElement("strong", {
      style: {
        fontWeight: 600
      }
    }, a.who), " ", a.what), /*#__PURE__*/React.createElement("div", {
      className: "pxl-label-sm",
      style: {
        color: 'var(--pxl-text-placeholder)',
        marginTop: 2
      }
    }, a.when)))))), /*#__PURE__*/React.createElement(Card, {
      padding: "lg",
      elevation: "xs"
    }, /*#__PURE__*/React.createElement(CardHeader, {
      title: "My team",
      subtitle: "9 direct reports"
    }), /*#__PURE__*/React.createElement("div", {
      style: {
        marginBottom: 16
      }
    }, /*#__PURE__*/React.createElement(AvatarGroup, {
      avatars: OFFICELESS_PEOPLE.slice(0, 7),
      max: 6,
      size: 36
    })), /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        flexDirection: 'column',
        gap: 10
      }
    }, OFFICELESS_PEOPLE.slice(0, 4).map(p => /*#__PURE__*/React.createElement("div", {
      key: p.id,
      style: {
        display: 'flex',
        alignItems: 'center',
        gap: 10
      }
    }, /*#__PURE__*/React.createElement(Avatar, {
      name: p.name,
      size: 32,
      status: p.status === 'On leave' ? 'away' : 'online'
    }), /*#__PURE__*/React.createElement("div", {
      style: {
        flex: 1,
        minWidth: 0
      }
    }, /*#__PURE__*/React.createElement("div", {
      className: "pxl-label-semibold",
      style: {
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis'
      }
    }, p.name), /*#__PURE__*/React.createElement("div", {
      className: "pxl-label-sm",
      style: {
        color: 'var(--pxl-text-secondary)'
      }
    }, p.role)), /*#__PURE__*/React.createElement(Badge, {
      variant: window.OFFICELESS_DATA.STATUS_VARIANT[p.status]
    }, p.status)))))));
  }
  if (typeof document !== 'undefined' && !document.getElementById('pxl-quick-style')) {
    const s = document.createElement('style');
    s.id = 'pxl-quick-style';
    s.textContent = `.pxl-quick-action:hover { box-shadow: var(--pxl-shadow-sm); border-color: var(--pxl-border-brand) !important; }`;
    document.head.appendChild(s);
  }
  window.OfficelessDashboard = Dashboard;
})();
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/officeless/Dashboard.jsx", error: String((e && e.message) || e) }); }

// ui_kits/officeless/Directory.jsx
try { (() => {
// Officeless — People directory screen (table + filter bar).
(function () {
  const {
    Card,
    Button,
    Badge,
    Avatar,
    Icon,
    Input,
    Tabs,
    Tag,
    Checkbox,
    IconButton,
    Tooltip
  } = window.MekariPixelDesignSystem_513218;
  function Directory({
    onOpenEmployee
  }) {
    const {
      OFFICELESS_PEOPLE,
      STATUS_VARIANT
    } = window.OFFICELESS_DATA;
    const [tab, setTab] = React.useState('directory');
    const [query, setQuery] = React.useState('');
    const [dept, setDept] = React.useState('All departments');
    const [selected, setSelected] = React.useState([]);
    const rows = OFFICELESS_PEOPLE.filter(p => (dept === 'All departments' || p.dept === dept) && (p.name.toLowerCase().includes(query.toLowerCase()) || p.id.toLowerCase().includes(query.toLowerCase())));
    const allSelected = rows.length > 0 && selected.length === rows.length;
    const toggleAll = () => setSelected(allSelected ? [] : rows.map(r => r.id));
    const toggleOne = id => setSelected(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id]);
    return /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        flexDirection: 'column',
        minHeight: '100%'
      }
    }, /*#__PURE__*/React.createElement("div", {
      style: {
        padding: '24px 32px 0',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-start'
      }
    }, /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        alignItems: 'center',
        gap: 10
      }
    }, /*#__PURE__*/React.createElement("h1", {
      className: "pxl-h1"
    }, "People"), /*#__PURE__*/React.createElement(Badge, {
      variant: "brand",
      emphasis: "bold"
    }, "Beta")), /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        gap: 8
      }
    }, /*#__PURE__*/React.createElement(Button, {
      variant: "secondary",
      leftIcon: /*#__PURE__*/React.createElement(Icon, {
        name: "upload",
        size: 16
      })
    }, "Import"), /*#__PURE__*/React.createElement(Button, {
      variant: "primary",
      leftIcon: /*#__PURE__*/React.createElement(Icon, {
        name: "plus",
        size: 16
      })
    }, "Add employee"))), /*#__PURE__*/React.createElement("div", {
      style: {
        padding: '12px 32px 0'
      }
    }, /*#__PURE__*/React.createElement(Tabs, {
      activeId: tab,
      onChange: setTab,
      items: [{
        id: 'directory',
        label: 'Directory'
      }, {
        id: 'org',
        label: 'Org chart',
        badge: 'Beta'
      }, {
        id: 'transfers',
        label: 'Transfers',
        badge: 12
      }, {
        id: 'requests',
        label: 'Requests',
        badge: 8
      }]
    })), /*#__PURE__*/React.createElement("div", {
      style: {
        padding: 32,
        paddingTop: 20,
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
        flex: 1
      }
    }, /*#__PURE__*/React.createElement(Card, {
      padding: "lg",
      elevation: "xs"
    }, /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        gap: 48,
        alignItems: 'center',
        flexWrap: 'wrap'
      }
    }, /*#__PURE__*/React.createElement(Overview, {
      label: "Overview of period",
      value: "April 2026"
    }), /*#__PURE__*/React.createElement("div", {
      style: {
        width: 1,
        height: 36,
        background: 'var(--pxl-border-default)'
      }
    }), /*#__PURE__*/React.createElement(Overview, {
      label: "Total employees",
      value: "623"
    }), /*#__PURE__*/React.createElement("div", {
      style: {
        width: 1,
        height: 36,
        background: 'var(--pxl-border-default)'
      }
    }), /*#__PURE__*/React.createElement(Overview, {
      label: "New this month",
      value: "20"
    }), /*#__PURE__*/React.createElement("div", {
      style: {
        width: 1,
        height: 36,
        background: 'var(--pxl-border-default)'
      }
    }), /*#__PURE__*/React.createElement(Overview, {
      label: "Resigned",
      value: "3"
    }))), /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        gap: 12,
        alignItems: 'center',
        flexWrap: 'wrap'
      }
    }, /*#__PURE__*/React.createElement("div", {
      style: {
        width: 280
      }
    }, /*#__PURE__*/React.createElement(Input, {
      size: "sm",
      placeholder: "Search by name or ID\u2026",
      value: query,
      onChange: e => setQuery(e.target.value),
      prefix: /*#__PURE__*/React.createElement(Icon, {
        name: "search",
        size: 16
      })
    })), /*#__PURE__*/React.createElement(DeptSelect, {
      value: dept,
      onChange: setDept
    }), /*#__PURE__*/React.createElement(Button, {
      variant: "secondary",
      size: "sm",
      leftIcon: /*#__PURE__*/React.createElement(Icon, {
        name: "filter",
        size: 16
      })
    }, "More filters"), /*#__PURE__*/React.createElement("div", {
      style: {
        flex: 1
      }
    }), /*#__PURE__*/React.createElement(Button, {
      variant: "secondary",
      size: "sm",
      leftIcon: /*#__PURE__*/React.createElement(Icon, {
        name: "sort",
        size: 16
      })
    }, "Sort"), /*#__PURE__*/React.createElement(Tooltip, {
      label: "Export to CSV"
    }, /*#__PURE__*/React.createElement(IconButton, {
      variant: "secondary",
      ariaLabel: "Export"
    }, /*#__PURE__*/React.createElement(Icon, {
      name: "download",
      size: 18
    })))), selected.length > 0 && /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        padding: '10px 16px',
        background: 'var(--color-background-brand)',
        borderRadius: 'var(--pxl-radius-md)'
      }
    }, /*#__PURE__*/React.createElement("span", {
      className: "pxl-label-semibold",
      style: {
        color: 'var(--pxl-text-brand)'
      }
    }, selected.length, " selected"), /*#__PURE__*/React.createElement("div", {
      style: {
        flex: 1
      }
    }), /*#__PURE__*/React.createElement(Button, {
      size: "sm",
      variant: "secondary"
    }, "Transfer"), /*#__PURE__*/React.createElement(Button, {
      size: "sm",
      variant: "secondary"
    }, "Export"), /*#__PURE__*/React.createElement(Button, {
      size: "sm",
      variant: "destructive"
    }, "Deactivate")), /*#__PURE__*/React.createElement(Card, {
      padding: "none",
      elevation: "xs",
      style: {
        overflow: 'hidden'
      }
    }, /*#__PURE__*/React.createElement("table", {
      style: {
        width: '100%',
        borderCollapse: 'collapse',
        fontFamily: 'var(--pxl-font-family)'
      }
    }, /*#__PURE__*/React.createElement("thead", null, /*#__PURE__*/React.createElement("tr", {
      style: {
        background: 'var(--pxl-surface-subtle)',
        textAlign: 'left'
      }
    }, /*#__PURE__*/React.createElement("th", {
      style: thStyle(48)
    }, /*#__PURE__*/React.createElement(Checkbox, {
      checked: allSelected,
      indeterminate: selected.length > 0 && !allSelected,
      onChange: toggleAll
    })), /*#__PURE__*/React.createElement("th", {
      style: thStyle()
    }, "Employee"), /*#__PURE__*/React.createElement("th", {
      style: thStyle()
    }, "ID"), /*#__PURE__*/React.createElement("th", {
      style: thStyle()
    }, "Department"), /*#__PURE__*/React.createElement("th", {
      style: thStyle()
    }, "Branch"), /*#__PURE__*/React.createElement("th", {
      style: thStyle()
    }, "Employment"), /*#__PURE__*/React.createElement("th", {
      style: thStyle()
    }, "Status"), /*#__PURE__*/React.createElement("th", {
      style: thStyle(56)
    }))), /*#__PURE__*/React.createElement("tbody", null, rows.map(p => /*#__PURE__*/React.createElement("tr", {
      key: p.id,
      className: "pxl-trow",
      onClick: () => onOpenEmployee && onOpenEmployee(p),
      style: {
        borderTop: '1px solid var(--pxl-border-subtle)',
        cursor: 'pointer'
      }
    }, /*#__PURE__*/React.createElement("td", {
      style: tdStyle,
      onClick: e => e.stopPropagation()
    }, /*#__PURE__*/React.createElement(Checkbox, {
      checked: selected.includes(p.id),
      onChange: () => toggleOne(p.id)
    })), /*#__PURE__*/React.createElement("td", {
      style: tdStyle
    }, /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        alignItems: 'center',
        gap: 10
      }
    }, /*#__PURE__*/React.createElement(Avatar, {
      name: p.name,
      size: 32,
      status: p.status === 'On leave' ? 'away' : 'online'
    }), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
      className: "pxl-label-semibold"
    }, p.name), /*#__PURE__*/React.createElement("div", {
      className: "pxl-label-sm",
      style: {
        color: 'var(--pxl-text-secondary)'
      }
    }, p.role)))), /*#__PURE__*/React.createElement("td", {
      style: tdStyle
    }, /*#__PURE__*/React.createElement("span", {
      className: "pxl-label",
      style: {
        fontFamily: 'var(--pxl-font-family-mono)',
        color: 'var(--pxl-text-secondary)'
      }
    }, p.id)), /*#__PURE__*/React.createElement("td", {
      style: tdStyle
    }, /*#__PURE__*/React.createElement("span", {
      className: "pxl-label"
    }, p.dept)), /*#__PURE__*/React.createElement("td", {
      style: tdStyle
    }, /*#__PURE__*/React.createElement("span", {
      className: "pxl-label"
    }, p.branch)), /*#__PURE__*/React.createElement("td", {
      style: tdStyle
    }, /*#__PURE__*/React.createElement(Tag, null, p.employment)), /*#__PURE__*/React.createElement("td", {
      style: tdStyle
    }, /*#__PURE__*/React.createElement(Badge, {
      variant: STATUS_VARIANT[p.status]
    }, p.status)), /*#__PURE__*/React.createElement("td", {
      style: tdStyle
    }, /*#__PURE__*/React.createElement(IconButton, {
      ariaLabel: "More",
      size: "sm"
    }, /*#__PURE__*/React.createElement(Icon, {
      name: "more",
      size: 18
    }))))))), /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '12px 16px',
        borderTop: '1px solid var(--pxl-border-default)'
      }
    }, /*#__PURE__*/React.createElement("span", {
      className: "pxl-label-sm",
      style: {
        color: 'var(--pxl-text-secondary)'
      }
    }, "Showing ", rows.length, " of 623 employees"), /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        gap: 4,
        alignItems: 'center'
      }
    }, /*#__PURE__*/React.createElement(IconButton, {
      ariaLabel: "Previous",
      variant: "ghost",
      size: "sm"
    }, /*#__PURE__*/React.createElement(Icon, {
      name: "chevronLeft",
      size: 18
    })), /*#__PURE__*/React.createElement(PageDot, {
      n: "1",
      active: true
    }), /*#__PURE__*/React.createElement(PageDot, {
      n: "2"
    }), /*#__PURE__*/React.createElement(PageDot, {
      n: "3"
    }), /*#__PURE__*/React.createElement("span", {
      className: "pxl-label-sm",
      style: {
        color: 'var(--pxl-text-placeholder)',
        padding: '0 4px'
      }
    }, "\u2026"), /*#__PURE__*/React.createElement(PageDot, {
      n: "63"
    }), /*#__PURE__*/React.createElement(IconButton, {
      ariaLabel: "Next",
      variant: "ghost",
      size: "sm"
    }, /*#__PURE__*/React.createElement(Icon, {
      name: "chevronRight",
      size: 18
    })))))));
  }
  function Overview({
    label,
    value
  }) {
    return /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        flexDirection: 'column',
        gap: 4
      }
    }, /*#__PURE__*/React.createElement("span", {
      className: "pxl-label-sm",
      style: {
        color: 'var(--pxl-text-secondary)'
      }
    }, label), /*#__PURE__*/React.createElement("span", {
      className: "pxl-h2"
    }, value));
  }
  function DeptSelect({
    value,
    onChange
  }) {
    const [open, setOpen] = React.useState(false);
    const opts = ['All departments', 'Engineering', 'Design', 'People', 'Finance', 'Marketing', 'Sales', 'Data'];
    return /*#__PURE__*/React.createElement("div", {
      style: {
        position: 'relative'
      }
    }, /*#__PURE__*/React.createElement("button", {
      onClick: () => setOpen(o => !o),
      style: {
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        height: 28,
        padding: '0 10px',
        background: 'var(--pxl-surface-card)',
        border: '1px solid var(--pxl-border-default)',
        borderRadius: 'var(--pxl-radius-sm)',
        fontFamily: 'var(--pxl-font-family)',
        fontSize: 12,
        fontWeight: 600,
        color: 'var(--pxl-text-default)',
        cursor: 'pointer'
      }
    }, value, /*#__PURE__*/React.createElement(Icon, {
      name: "chevronDown",
      size: 14
    })), open && /*#__PURE__*/React.createElement("div", {
      style: {
        position: 'absolute',
        top: 'calc(100% + 4px)',
        left: 0,
        zIndex: 20,
        minWidth: 180,
        background: 'var(--pxl-surface-card)',
        border: '1px solid var(--pxl-border-default)',
        borderRadius: 'var(--pxl-radius-md)',
        boxShadow: 'var(--pxl-shadow-md)',
        padding: 4
      }
    }, opts.map(o => /*#__PURE__*/React.createElement("button", {
      key: o,
      onClick: () => {
        onChange(o);
        setOpen(false);
      },
      style: {
        display: 'block',
        width: '100%',
        textAlign: 'left',
        padding: '8px 10px',
        background: o === value ? 'var(--color-background-brand)' : 'transparent',
        color: o === value ? 'var(--pxl-text-brand)' : 'var(--pxl-text-default)',
        border: 'none',
        borderRadius: 'var(--pxl-radius-sm)',
        cursor: 'pointer',
        fontFamily: 'var(--pxl-font-family)',
        fontSize: 13,
        fontWeight: o === value ? 600 : 400
      }
    }, o))));
  }
  function PageDot({
    n,
    active
  }) {
    return /*#__PURE__*/React.createElement("button", {
      style: {
        minWidth: 28,
        height: 28,
        padding: '0 6px',
        borderRadius: 'var(--pxl-radius-sm)',
        border: 'none',
        cursor: 'pointer',
        fontFamily: 'var(--pxl-font-family)',
        fontSize: 12,
        fontWeight: 600,
        background: active ? 'var(--pxl-bg-brand)' : 'transparent',
        color: active ? 'var(--pxl-text-inverse)' : 'var(--pxl-text-secondary)'
      }
    }, n);
  }
  const thStyle = w => ({
    padding: '12px 16px',
    fontFamily: 'var(--pxl-font-family)',
    fontSize: 12,
    fontWeight: 600,
    color: 'var(--pxl-text-secondary)',
    width: w,
    whiteSpace: 'nowrap'
  });
  const tdStyle = {
    padding: '10px 16px',
    verticalAlign: 'middle'
  };
  if (typeof document !== 'undefined' && !document.getElementById('pxl-trow-style')) {
    const s = document.createElement('style');
    s.id = 'pxl-trow-style';
    s.textContent = `.pxl-trow:hover { background: var(--pxl-surface-subtle); }`;
    document.head.appendChild(s);
  }
  window.OfficelessDirectory = Directory;
})();
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/officeless/Directory.jsx", error: String((e && e.message) || e) }); }

// ui_kits/officeless/EmployeeDrawer.jsx
try { (() => {
// Officeless — employee detail drawer (slides in from the right).
(function () {
  const {
    Button,
    Badge,
    Avatar,
    Icon,
    Tabs,
    IconButton,
    Card
  } = window.MekariPixelDesignSystem_513218;
  function EmployeeDrawer({
    person,
    onClose
  }) {
    const [tab, setTab] = React.useState('overview');
    if (!person) return null;
    const {
      STATUS_VARIANT
    } = window.OFFICELESS_DATA;
    const fields = [{
      label: 'Employee ID',
      value: person.id,
      mono: true
    }, {
      label: 'Email',
      value: person.email
    }, {
      label: 'Department',
      value: person.dept
    }, {
      label: 'Branch',
      value: person.branch
    }, {
      label: 'Employment',
      value: person.employment
    }, {
      label: 'Date joined',
      value: person.joined
    }];
    return /*#__PURE__*/React.createElement("div", {
      style: {
        position: 'fixed',
        inset: 0,
        zIndex: 80,
        display: 'flex',
        justifyContent: 'flex-end'
      }
    }, /*#__PURE__*/React.createElement("div", {
      onClick: onClose,
      style: {
        position: 'absolute',
        inset: 0,
        background: 'rgba(35,41,51,0.45)',
        animation: 'pxl-fade 200ms ease'
      }
    }), /*#__PURE__*/React.createElement("div", {
      style: {
        position: 'relative',
        width: 440,
        maxWidth: '90vw',
        height: '100%',
        background: 'var(--pxl-surface-card)',
        boxShadow: 'var(--pxl-shadow-lg)',
        display: 'flex',
        flexDirection: 'column',
        animation: 'pxl-slide 240ms var(--pxl-ease-emphasized)'
      }
    }, /*#__PURE__*/React.createElement("div", {
      style: {
        padding: 24,
        borderBottom: '1px solid var(--pxl-border-default)'
      }
    }, /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 16
      }
    }, /*#__PURE__*/React.createElement("span", {
      className: "pxl-overline"
    }, "Employee profile"), /*#__PURE__*/React.createElement(IconButton, {
      ariaLabel: "Close",
      onClick: onClose
    }, /*#__PURE__*/React.createElement(Icon, {
      name: "close",
      size: 18
    }))), /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        gap: 16,
        alignItems: 'center'
      }
    }, /*#__PURE__*/React.createElement(Avatar, {
      name: person.name,
      size: 64,
      status: person.status === 'On leave' ? 'away' : 'online'
    }), /*#__PURE__*/React.createElement("div", {
      style: {
        flex: 1,
        minWidth: 0
      }
    }, /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        alignItems: 'center',
        gap: 8
      }
    }, /*#__PURE__*/React.createElement("h2", {
      className: "pxl-h2"
    }, person.name), /*#__PURE__*/React.createElement(Badge, {
      variant: STATUS_VARIANT[person.status]
    }, person.status)), /*#__PURE__*/React.createElement("p", {
      className: "pxl-body",
      style: {
        color: 'var(--pxl-text-secondary)',
        marginTop: 2
      }
    }, person.role))), /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        gap: 8,
        marginTop: 16
      }
    }, /*#__PURE__*/React.createElement(Button, {
      variant: "primary",
      size: "sm",
      leftIcon: /*#__PURE__*/React.createElement(Icon, {
        name: "mail",
        size: 16
      })
    }, "Message"), /*#__PURE__*/React.createElement(Button, {
      variant: "secondary",
      size: "sm",
      leftIcon: /*#__PURE__*/React.createElement(Icon, {
        name: "edit",
        size: 16
      })
    }, "Edit"), /*#__PURE__*/React.createElement(Button, {
      variant: "secondary",
      size: "sm",
      leftIcon: /*#__PURE__*/React.createElement(Icon, {
        name: "fileText",
        size: 16
      })
    }, "Documents"))), /*#__PURE__*/React.createElement("div", {
      style: {
        padding: '0 24px'
      }
    }, /*#__PURE__*/React.createElement(Tabs, {
      activeId: tab,
      onChange: setTab,
      items: [{
        id: 'overview',
        label: 'Overview'
      }, {
        id: 'payroll',
        label: 'Payroll'
      }, {
        id: 'timeoff',
        label: 'Time off',
        badge: 2
      }]
    })), /*#__PURE__*/React.createElement("div", {
      style: {
        flex: 1,
        overflow: 'auto',
        padding: 24
      }
    }, tab === 'overview' && /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        flexDirection: 'column',
        gap: 20
      }
    }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("span", {
      className: "pxl-overline",
      style: {
        display: 'block',
        marginBottom: 12
      }
    }, "Personal information"), /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        gap: 16
      }
    }, fields.map(f => /*#__PURE__*/React.createElement("div", {
      key: f.label
    }, /*#__PURE__*/React.createElement("div", {
      className: "pxl-label-sm",
      style: {
        color: 'var(--pxl-text-secondary)',
        marginBottom: 2
      }
    }, f.label), /*#__PURE__*/React.createElement("div", {
      className: "pxl-label-semibold",
      style: {
        fontFamily: f.mono ? 'var(--pxl-font-family-mono)' : undefined
      }
    }, f.value))))), /*#__PURE__*/React.createElement(Card, {
      padding: "md",
      style: {
        background: 'var(--pxl-surface-subtle)'
      },
      bordered: false
    }, /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center'
      }
    }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
      className: "pxl-label-sm",
      style: {
        color: 'var(--pxl-text-secondary)'
      }
    }, "Reporting to"), /*#__PURE__*/React.createElement("div", {
      className: "pxl-label-semibold"
    }, "Agung Setiawarman \xB7 Engineering Manager")), /*#__PURE__*/React.createElement(Avatar, {
      name: "Agung Setiawarman",
      size: 36
    })))), tab === 'payroll' && /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        flexDirection: 'column',
        gap: 12
      }
    }, /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'baseline'
      }
    }, /*#__PURE__*/React.createElement("span", {
      className: "pxl-label",
      style: {
        color: 'var(--pxl-text-secondary)'
      }
    }, "Monthly gross"), /*#__PURE__*/React.createElement("span", {
      className: "pxl-h2"
    }, "Rp 18.500.000")), ['December 2025', 'November 2025', 'October 2025'].map((m, i) => /*#__PURE__*/React.createElement("div", {
      key: m,
      style: {
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        padding: '12px 0',
        borderTop: '1px solid var(--pxl-border-subtle)'
      }
    }, /*#__PURE__*/React.createElement("span", {
      style: {
        color: 'var(--pxl-text-brand)'
      }
    }, /*#__PURE__*/React.createElement(Icon, {
      name: "receipt",
      size: 18
    })), /*#__PURE__*/React.createElement("div", {
      style: {
        flex: 1
      }
    }, /*#__PURE__*/React.createElement("div", {
      className: "pxl-label-semibold"
    }, "Payslip \xB7 ", m), /*#__PURE__*/React.createElement("div", {
      className: "pxl-label-sm",
      style: {
        color: 'var(--pxl-text-secondary)'
      }
    }, "Paid on ", 25 - i, " ", m.split(' ')[0].slice(0, 3))), /*#__PURE__*/React.createElement(Badge, {
      variant: "success"
    }, "Paid"), /*#__PURE__*/React.createElement(IconButton, {
      ariaLabel: "Download",
      size: "sm"
    }, /*#__PURE__*/React.createElement(Icon, {
      name: "download",
      size: 16
    }))))), tab === 'timeoff' && /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        flexDirection: 'column',
        gap: 12
      }
    }, /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        gap: 12
      }
    }, /*#__PURE__*/React.createElement(Card, {
      padding: "md",
      style: {
        flex: 1,
        background: 'var(--pxl-surface-subtle)'
      },
      bordered: false
    }, /*#__PURE__*/React.createElement("div", {
      className: "pxl-label-sm",
      style: {
        color: 'var(--pxl-text-secondary)'
      }
    }, "Annual leave"), /*#__PURE__*/React.createElement("div", {
      className: "pxl-h2"
    }, "8", /*#__PURE__*/React.createElement("span", {
      className: "pxl-label",
      style: {
        color: 'var(--pxl-text-secondary)'
      }
    }, " / 12 days"))), /*#__PURE__*/React.createElement(Card, {
      padding: "md",
      style: {
        flex: 1,
        background: 'var(--pxl-surface-subtle)'
      },
      bordered: false
    }, /*#__PURE__*/React.createElement("div", {
      className: "pxl-label-sm",
      style: {
        color: 'var(--pxl-text-secondary)'
      }
    }, "Sick leave"), /*#__PURE__*/React.createElement("div", {
      className: "pxl-h2"
    }, "11", /*#__PURE__*/React.createElement("span", {
      className: "pxl-label",
      style: {
        color: 'var(--pxl-text-secondary)'
      }
    }, " / 12 days")))), /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        padding: '12px 0',
        borderTop: '1px solid var(--pxl-border-subtle)'
      }
    }, /*#__PURE__*/React.createElement("span", {
      style: {
        color: 'var(--pxl-text-warning)'
      }
    }, /*#__PURE__*/React.createElement(Icon, {
      name: "calendar",
      size: 18
    })), /*#__PURE__*/React.createElement("div", {
      style: {
        flex: 1
      }
    }, /*#__PURE__*/React.createElement("div", {
      className: "pxl-label-semibold"
    }, "Annual leave \xB7 3 days"), /*#__PURE__*/React.createElement("div", {
      className: "pxl-label-sm",
      style: {
        color: 'var(--pxl-text-secondary)'
      }
    }, "14\u201316 Apr 2026")), /*#__PURE__*/React.createElement(Badge, {
      variant: "warning"
    }, "Pending"))))));
  }
  if (typeof document !== 'undefined' && !document.getElementById('pxl-drawer-style')) {
    const s = document.createElement('style');
    s.id = 'pxl-drawer-style';
    s.textContent = `
    @keyframes pxl-slide { from { transform: translateX(100%); } to { transform: translateX(0); } }
    @keyframes pxl-fade { from { opacity: 0; } to { opacity: 1; } }
  `;
    document.head.appendChild(s);
  }
  window.OfficelessEmployeeDrawer = EmployeeDrawer;
})();
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/officeless/EmployeeDrawer.jsx", error: String((e && e.message) || e) }); }

// ui_kits/officeless/data.jsx
try { (() => {
// Shared mock data + helpers for the Officeless UI kit.
(function () {
  const OFFICELESS_PEOPLE = [{
    id: 'CPX001',
    name: 'Agung Setiawarman',
    role: 'Engineering Manager',
    dept: 'Engineering',
    branch: 'HQ Jakarta',
    status: 'Active',
    employment: 'Permanent',
    email: 'agung.s@centralperk.id',
    joined: '12 Jan 2021'
  }, {
    id: 'CPX002',
    name: 'Alfian Ramadhan',
    role: 'Backend Engineer',
    dept: 'Engineering',
    branch: 'Surabaya',
    status: 'Active',
    employment: 'Permanent',
    email: 'alfian.r@centralperk.id',
    joined: '03 Mar 2022'
  }, {
    id: 'CPX003',
    name: 'Ali Imran',
    role: 'Product Designer',
    dept: 'Design',
    branch: 'Bandung',
    status: 'Active',
    employment: 'Permanent',
    email: 'ali.i@centralperk.id',
    joined: '21 Aug 2022'
  }, {
    id: 'CPX004',
    name: 'Andi Pratama',
    role: 'People Ops Lead',
    dept: 'People',
    branch: 'Medan',
    status: 'On leave',
    employment: 'Permanent',
    email: 'andi.p@centralperk.id',
    joined: '09 Feb 2020'
  }, {
    id: 'CPX005',
    name: 'Bunga Lestari',
    role: 'Finance Analyst',
    dept: 'Finance',
    branch: 'HQ Jakarta',
    status: 'Active',
    employment: 'Contract',
    email: 'bunga.l@centralperk.id',
    joined: '14 Nov 2023'
  }, {
    id: 'CPX006',
    name: 'Citra Dewi',
    role: 'Content Strategist',
    dept: 'Marketing',
    branch: 'Remote',
    status: 'Active',
    employment: 'Permanent',
    email: 'citra.d@centralperk.id',
    joined: '28 Jun 2021'
  }, {
    id: 'CPX007',
    name: 'Dimas Anggara',
    role: 'Sales Executive',
    dept: 'Sales',
    branch: 'Surabaya',
    status: 'Active',
    employment: 'Permanent',
    email: 'dimas.a@centralperk.id',
    joined: '05 May 2022'
  }, {
    id: 'CPX008',
    name: 'Eka Putri',
    role: 'QA Engineer',
    dept: 'Engineering',
    branch: 'Remote',
    status: 'Probation',
    employment: 'Probation',
    email: 'eka.p@centralperk.id',
    joined: '01 Apr 2026'
  }, {
    id: 'CPX009',
    name: 'Fajar Nugroho',
    role: 'Data Analyst',
    dept: 'Data',
    branch: 'HQ Jakarta',
    status: 'Active',
    employment: 'Permanent',
    email: 'fajar.n@centralperk.id',
    joined: '17 Sep 2021'
  }, {
    id: 'CPX010',
    name: 'Gita Saraswati',
    role: 'Recruiter',
    dept: 'People',
    branch: 'Bandung',
    status: 'Active',
    employment: 'Contract',
    email: 'gita.s@centralperk.id',
    joined: '23 Jan 2024'
  }];
  const STATUS_VARIANT = {
    'Active': 'success',
    'On leave': 'warning',
    'Probation': 'highlight',
    'Resigned': 'danger'
  };
  const SIDEBAR_SECTIONS = [{
    heading: 'Workspace',
    items: [{
      id: 'home',
      label: 'Home',
      icon: 'home'
    }, {
      id: 'directory',
      label: 'People',
      icon: 'users',
      badge: '623'
    }, {
      id: 'org',
      label: 'Org chart',
      icon: 'building'
    }]
  }, {
    heading: 'Time',
    items: [{
      id: 'attendance',
      label: 'Attendance',
      icon: 'clock'
    }, {
      id: 'leave',
      label: 'Time off',
      icon: 'calendar',
      badge: 8
    }]
  }, {
    heading: 'Finance',
    items: [{
      id: 'payroll',
      label: 'Payroll',
      icon: 'receipt'
    }, {
      id: 'expense',
      label: 'Expense',
      icon: 'creditCard',
      badge: 3
    }, {
      id: 'reports',
      label: 'Reports',
      icon: 'barChart'
    }]
  }];
  window.OFFICELESS_DATA = {
    OFFICELESS_PEOPLE,
    STATUS_VARIANT,
    SIDEBAR_SECTIONS
  };
})();
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/officeless/data.jsx", error: String((e && e.message) || e) }); }

__ds_ns.OfficelessLogo = __ds_scope.OfficelessLogo;

__ds_ns.MekariLogo = __ds_scope.MekariLogo;

__ds_ns.Avatar = __ds_scope.Avatar;

__ds_ns.AvatarGroup = __ds_scope.AvatarGroup;

__ds_ns.Button = __ds_scope.Button;

__ds_ns.Icon = __ds_scope.Icon;

__ds_ns.IconButton = __ds_scope.IconButton;

__ds_ns.Tag = __ds_scope.Tag;

__ds_ns.Badge = __ds_scope.Badge;

__ds_ns.Banner = __ds_scope.Banner;

__ds_ns.Toast = __ds_scope.Toast;

__ds_ns.Tooltip = __ds_scope.Tooltip;

__ds_ns.Checkbox = __ds_scope.Checkbox;

__ds_ns.Radio = __ds_scope.Radio;

__ds_ns.Input = __ds_scope.Input;

__ds_ns.Select = __ds_scope.Select;

__ds_ns.Switch = __ds_scope.Switch;

__ds_ns.HeaderBar = __ds_scope.HeaderBar;

__ds_ns.Sidebar = __ds_scope.Sidebar;

__ds_ns.Tabs = __ds_scope.Tabs;

__ds_ns.Tab = __ds_scope.Tab;

__ds_ns.Card = __ds_scope.Card;

__ds_ns.CardHeader = __ds_scope.CardHeader;

})();
