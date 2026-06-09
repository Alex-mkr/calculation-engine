# Mekari Officeless Design System

A design + code system for **Mekari Officeless**, a product in the Mekari business-suite family. Built on top of Mekari's open design language, **Pixel 2.4**.

> **Mekari** is an Indonesian SaaS company. Its suite covers HR, accounting, tax, expense management, sales, e-signature, omnichannel customer engagement, and supporting platforms. Each product is its own brand inside the Mekari family, but they all draw from the shared Pixel design system. **Officeless** is positioned as Mekari's remote/distributed-work surface — the product where people who don't share a single office stay connected to HR, finance and operations.

This project is the working library that design + product agents pull from when building anything for Officeless: tokens, components, screen recreations, slide layouts, and brand guidance.

## Sources

The system is derived from a single artifact:

- **Mekari Pixel 2.4** — internal design system Figma file, surfaced here as a virtual filesystem. Materialized into runnable React components + CSS tokens.
  - 920 Figma Variables → `tokens/fig-tokens.css`
  - Brand palette + product palette → `tokens/fig-tokens.css` ( `--color-brand-*` )
  - 80+ logos + marks → `assets/logos/`
  - Sample product screens → `ui_kits/officeless/`

No additional codebase, repo, or external link was provided. If you have access to Mekari's production codebase or production Figma libraries, drop links into this file so the next contributor can extend further.

---

## Index

```
mekari-officeless-design-system/
├─ readme.md             ← you are here
├─ styles.css            ← root entry: @imports the four files below
├─ SKILL.md              ← Claude-Code-compatible skill manifest
├─ tokens/
│  ├─ fig-tokens.css       Figma variables (920 tokens, Light + Dark)
│  ├─ semantic.css         Short --pxl-* aliases, radii, shadows, motion
│  ├─ typography.css       Type scale + .pxl-h1 / .pxl-body utility classes
│  └─ fonts.css            Inter @font-face via Google Fonts CDN
├─ assets/
│  └─ logos/               Mekari + Officeless marks as inline SVGs
├─ guidelines/             Foundation specimen cards (Type, Colors, Spacing, Brand)
├─ components/             React primitives: Button, Input, Badge, Tag, Avatar, Card, etc.
├─ ui_kits/officeless/     Interactive recreation of the Officeless product
└─ slides/                 (none — Pixel ships no slide template)
```

---

## CONTENT FUNDAMENTALS

Mekari writes like a calm, knowledgeable colleague who happens to work in Bahasa Indonesia and English depending on audience.

**Voice + tone**
- **Direct, never breathless.** "Add employee" beats "Let's get started by adding your first employee!". Mekari interfaces are HR/finance tools — the user is at work, not on vacation.
- **Second person, low warmth.** "You" addresses the operator, not the audience. The product rarely refers to itself as "we" or "I"; it's a tool, not a personality.
- **Reassuring around money + people.** When the action is destructive (resign, delete, deactivate), copy slows down and confirms cost: *"This employee will no longer have access to Officeless after 14 Apr 2026."*

**Casing**
- **Sentence case everywhere** — buttons ("Add employee", "Save changes"), tabs ("Directory", "Employee transfer"), page titles ("Color palette"), section headers.
- **Title Case** is reserved for product / brand names (Mekari Officeless, Talenta, Jurnal).
- **ALL CAPS** only for overline labels (`EMPLOYEE`, `INTEGRATIONS`) — 10–12 px, tracked +4%.

**Punctuation + numbers**
- One space after periods. Sentence-final punctuation in toasts + alerts, omitted in single-word buttons + tags.
- **Numbers always numerals** in product UI: `623 employees`, `2 selected`, `99+` (badge cap).
- Currency is `Rp` prefix Indonesian rupiah: `Rp 12.500.000` — dots, not commas.
- Dates: `14 Apr 2026` in product UI (no commas, abbreviated month). Long form for legal copy.

**Microcopy patterns** (lifted from the Pixel sample frames)
- Empty states ask, don't apologize: *"No employees yet."* — never "Oops!"
- Errors name the field: *"Email is required"*, not "Please fill in this field."
- Loading is silent — no "Loading..." string; the page loader (Pixel's spinner) carries the meaning.
- Greeting toast: *"Good afternoon, Alexandria"* + weather emoji (the only sanctioned emoji in the whole system).

**Vibe**
- Warm where it touches people (greetings, avatars, profile), neutral where it touches money or compliance (tax, payslip, e-signature).
- Bahasa Indonesia is the source language; English copy is a faithful translation, not localized marketing.
- Zero exclamation marks. Zero hype words ("powerful", "seamless", "unlock"). Zero emoji outside the morning-greeting toast.

---

## VISUAL FOUNDATIONS

### Color
The palette is built on a 10-step neutral ramp (`Neutral 100 – 1000`) plus two parallel grey ramps (`Slate` for Light theme, `Dark` for Dark theme) and ten hue ramps (Indigo, Violet, Fuchsia, Red, Orange, Yellow, Lime, Green, Teal, Emerald, Blue) each 10 steps deep. Tokens are addressed semantically — `--color-background-brand-bold`, `--color-text-secondary` — never by raw step in production.

- **Primary brand color** for the parent Mekari Pixel system: **Indigo 700** `rgb(75,97,220)` — the dominant fill across selected states, focus rings, links, primary buttons.
- **Officeless product accent: violet `rgb(101,31,255)`** — used for the hexagonal mark and Officeless-specific marketing surfaces.
- **Status pairs** always come as a subtle/bold duo: `--bg-success-subtle` (Emerald 200) + `--bg-success` (Emerald 700), same pattern for warning (Yellow), danger (Red), info/brand (Indigo), highlight (Violet).
- **Backgrounds.** Pages sit on `--color-background-surface` `rgb(241,245,249)` — a very cool off-white. Cards lift to `rgb(255,255,255)`. The product never uses a coloured page background.
- **Dark mode** is fully tokenized (`:root[data-theme="dark"]` block in `fig-tokens.css`). Officeless ships dark-mode for the marketing site but light-mode-only for the in-product app today.

### Type
- **Inter** is the *only* product typeface. Marketing surfaces in the Figma source occasionally use SF Pro — substituted with Inter in this system to keep one family.
- Five sizes carry the entire UI: 10 (overline), 12 (body small), 14 (label/body — the workhorse), 16 (H3), 20 (H2), 24 (H1). 32 + 40 only appear in marketing display.
- **Weights**: 400 (body), 500 (medium — rarely), 600 (semibold — all UI emphasis), 700 (bold — only marketing display).
- Letter-spacing is `0` everywhere except `-0.01em` on H1/display (subtle tighten) and `+0.04em` UPPERCASE overline.
- **No serif. No mono in the product UI.** A mono is exposed for code samples in docs.

### Spacing & layout
- **8-px baseline** for sections and layouts; **4-px baseline** for component-internal spacing.
- The full token scale: `4 / 6 / 8 / 12 / 16 / 20 / 24 / 32 / 40 / 80`. Anything between is wrong.
- **Container is rectangular, not constrained.** Product screens go edge-to-edge inside a fixed left sidebar (240–280 px), with content padding of 24 px on small and 40 px on dashboards.
- **Two implementation methods** are explicitly documented in the Figma: *Element-first* (fixed height — navbars, page headers, table rows) and *Content-first* (only set padding — cells whose height should track content). When in doubt, use Element-first for the chrome and Content-first for the body.

### Backgrounds + imagery
- **No full-bleed photography in product surfaces.** Photos appear only as user avatars (square photo, 32–80 px, rounded 8 px) and inside marketing hero blocks.
- **Illustrations are flat, geometric, light.** Pixel's "blank slate" pattern uses a small (~140 px) line illustration on white — no characters, no gradients.
- **No patterns, no textures, no noise**, ever. Cards are always solid white on solid surface.
- **No gradients in component states.** The single sanctioned gradient is the brand-mark hexagon itself, and only when colored — most UI uses the mark in solid indigo or in `currentColor`.

### Corners + borders
- Radii: `4 / 6 / 8 / 12 / 16 / 24 / 999`. Inputs and badges use 4. Buttons use 6. Cards use 8. Modal/drawer surfaces use 12. The hero card on the Pixel README uses 24. `999` (full) is for pills + avatar + circular icon buttons.
- **Cards are seamless** — no border by default. Separation comes from white-on-off-white surface contrast plus a whisper-soft shadow; add a hairline only on pure-white backgrounds.
- Border width: **1 px** for default chrome (table cells, inputs, dividers), **1.5 px** on the bottom edge of inputs to indicate it's the input baseline, **2 px** for card outlines of foundation cards.
- Border color always semantic: `--color-border-default` (Neutral 300) for normal chrome, `--color-border-focused` (Indigo 500) for focus, `--color-border-danger` for error.

### Elevation
Four levels, all neutral-grey shadows. No coloured shadows.
- **XS** `0 1px 2px rgba(29,31,36,.06)` — hover lift on cards and rows.
- **S** `0 2px 4px ... + 0 1px 2px ...` — dropdowns, hovered popovers.
- **M** `0 8px 16px ... + 0 2px 4px ...` — popovers, tooltips, floating action.
- **L** `0 16px 32px ... + 0 4px 8px ...` — modals, drawers (paired with a dimming overlay).
- **Focus ring** is `0 0 0 3px` of Indigo 500 at 24% opacity, applied *outside* the existing border. Danger variant uses Red 600 at 24%.

### Motion
- Transitions are short (`120ms` for hover, `200ms` for state changes, `320ms` for entry/exit of large surfaces).
- Easing is custom: `cubic-bezier(0.2, 0, 0, 1)` (standard) and `cubic-bezier(0.3, 0, 0, 1)` (emphasised, for modals).
- **Never bouncy.** No spring overshoots, no rotation, no scale > 1.02 on press.
- Press state: `transform: scale(0.98)` on primary buttons, opacity 0.85 on icon buttons. Hover state: 1-shade darker bg, no scale.
- The Pixel loading animation is a 4-keyframe horizontal dot sequencer — not a spinner — used only at page-load.

### Use of transparency + blur
- Transparency only for overlays (`rgba(35,41,51,0.8)` for modal scrim) and for "A" colour ramps (`Neutral200A`, `Dark300A`) used as borders / disabled fills.
- **No backdrop-blur.** Pixel's surfaces are opaque. (This is one of the rules that sets Mekari apart from Apple-influenced systems.)

### Iconography
See **ICONOGRAPHY** below.

---

## ICONOGRAPHY

Mekari Pixel uses a custom in-house icon set, exported from the Figma library as both *fill=false* (outlined) and *fill=true* (filled) variants. Stroke weight is **1.5 px** at 24×24 base; icons are designed on a 24-px grid with 2-px padding all around.

The icon library in the Figma file is enormous (hundreds of icons across business-trip, calendar, kebab-menu, search, chevrons, brand marks, and product-family logos). **For this design system we provide the Mekari + Officeless brand marks as inline SVGs**, and substitute the rest with **Lucide** (https://lucide.dev) — a free, MIT-licensed icon set whose 1.5-px stroke and 24-px grid match Pixel's spec very closely.

**Substitution flagged.** When the production design uses a Pixel-specific icon (`business-trip`, `payslip`, `shift-pattern`), Lucide will not have an exact match — pick the nearest semantic equivalent (`briefcase`, `receipt`, `calendar-clock`) and note it in code comments. The user should replace these with real Pixel SVGs before shipping.

**Brand marks in `assets/logos/`:**
- `mekari-mark.svg` — the 6-point asterisk that sits in front of "mekari" in every product lockup. Single path, `fill=currentColor`.
- `officeless-mark.svg` — the hexagonal-with-circle mark used in the Officeless lockup. Single path, `fill=currentColor`.
- `mekari-officeless.svg` — the full horizontal lockup (mark + "mekari officeless" wordmark).

**Emoji** is used **once** in the entire system: the weather emoji in the morning-greeting toast (`⛅️`, `☀️`, `🌙`). No other emoji are sanctioned. Unicode chars like `→`, `•`, `…` may appear in copy.

**Loading SVG** is the Pixel page loader — a 4-dot horizontal sequencer (`tokens/`-adjacent CSS animation). For inline use we recreate it from scratch since it's pure CSS.

---

## How to use this system (consumer cheat sheet)

```html
<link rel="stylesheet" href="<path-to-this-project>/styles.css">

<button class="pxl-button pxl-button--primary">Add employee</button>
<p class="pxl-body">Body copy uses --pxl-text-default by default.</p>
<div style="background: var(--pxl-surface-card); padding: var(--pxl-space-xl);
            border-radius: var(--pxl-radius-xl); box-shadow: var(--pxl-shadow-sm);">
  A Pixel card.
</div>
```

In React, components are bundled and available via `window.<Namespace>` after loading `_ds_bundle.js`. Call `check_design_system` (the compiler tool) to confirm the namespace (currently `MekariPixelDesignSystem_513218`).

See `SKILL.md` for the Claude Code-compatible invocation manifest.

---

## Component manifest

React primitives (each `<Name>.jsx` + `.d.ts` + `.prompt.md`, with a `@dsCard` HTML per directory):

| Group | Components |
|---|---|
| `components/core/` | `Button`, `IconButton`, `Icon`, `Avatar` + `AvatarGroup`, `Tag` |
| `components/forms/` | `Input`, `Select`, `Checkbox` + `Radio`, `Switch` |
| `components/feedback/` | `Badge`, `Banner`, `Toast`, `Tooltip` |
| `components/surface/` | `Card` + `CardHeader` |
| `components/navigation/` | `Tabs` + `Tab`, `Sidebar`, `HeaderBar` |
| `components/brand/` | `OfficelessLogo`, `MekariLogo` |

**UI kits**
- `ui_kits/officeless/` — interactive Officeless workspace: Home dashboard, People directory (filter/search/bulk-select/pagination), and a slide-in employee drawer. Entry: `index.html` (also registered as a Starting Point).

**Foundation cards** (`guidelines/`) — Brand (logo, marks), Colors (brand, indigo, neutral, status, text), Type (display, body), Spacing (scale, radii, elevation). These populate the Design System tab.

**Slides** — none. The Pixel source ships no slide/deck template, so none were fabricated.
