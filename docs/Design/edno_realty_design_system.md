---
name: "Edno Realty Design System"
description: "High-contrast light and dark SaaS design system for Edno Realty, inspired by Linear, Vercel, and Stripe UI."
---

## Overview

Edno Realty Design System is a high-precision, dual-theme (light and dark) interface system built for real estate operations, financial configuration, and consumer property discovery. Designed for administrators, partners, and homebuyers who need immediate clarity across projects, unit overrides, and verified listings, it pairs crisp neutral grounds with hairline borders, restrained indigo-blue focus states, and tabular numerals for every percentage and currency figure.

## Colors

The palette supports both **Light** and **Dark** modes via `light-*` and `dark:*` semantic tokens (`darkMode: 'class'`). Dark mode anchors on deep obsidian (`#090D16`) and elevated slate (`#0F1623`) separated by crisp `1px` borders (`#1E293B`). Light mode anchors on cool off-white (`#F8FAFC`) and elevated white cards (`#FFFFFF`) separated by `#E2E8F0` hairline borders. Interactive focus and active selection use a measured indigo-blue (`#3B82F6` dark / `#2563EB` light) paired with subtle active tints (`#131F37` dark / `#EFF6FF` light). Primary actions invert cleanly between modes (`#FFFFFF` with `#0F172A` ink in dark mode; `#0F172A` with `#FFFFFF` ink in light mode).

- **Surface & Ground:** `#090D16` / `#F8FAFC` page ground with `#0F1623` / `#FFFFFF` card surfaces and `#0B101B` / `#F1F5F9` recessed input wells.
- **Active Selection:** `#131F37` / `#EFF6FF` background tint with `#3B82F6` / `#2563EB` border and left accent bar.
- **Primary Action:** `#FFFFFF` / `#0F172A` button fill with `#0F172A` / `#FFFFFF` text.
- **Semantic Badges:** Indigo tint for default project rates, emerald tint for custom unit overrides, and neutral slate tint for inherited defaults.

```yaml
colors:
  light:
    surface: "#F8FAFC"
    on-surface: "#0F172A"
    on-surface-variant: "#475569"
    surface-container-low: "#F1F5F9"
    surface-container: "#FFFFFF"
    on-surface-container: "#0F172A"
    surface-container-high: "#E2E8F0"
    active-tint: "#EFF6FF"
    on-active-tint: "#0F172A"
    outline: "#64748B"
    outline-variant: "#E2E8F0"
    primary: "#0F172A"
    on-primary: "#FFFFFF"
    accent: "#2563EB"
    on-accent: "#FFFFFF"
    indigo-container: "#DBEAFE"
    on-indigo-container: "#1D4ED8"
    emerald-container: "#D1FAE5"
    on-emerald-container: "#047857"
    slate-container: "#F1F5F9"
    on-slate-container: "#334155"
    error: "#DC2626"
    on-error: "#FFFFFF"
    error-container: "#FEE2E2"
    on-error-container: "#B91C1C"
  dark:
    surface: "#090D16"
    on-surface: "#F8FAFC"
    on-surface-variant: "#94A3B8"
    surface-container-low: "#0B101B"
    surface-container: "#0F1623"
    on-surface-container: "#F8FAFC"
    surface-container-high: "#162032"
    active-tint: "#131F37"
    on-active-tint: "#F8FAFC"
    outline: "#64748B"
    outline-variant: "#1E293B"
    primary: "#FFFFFF"
    on-primary: "#0F172A"
    accent: "#3B82F6"
    on-accent: "#090D16"
    indigo-container: "#1E2B4D"
    on-indigo-container: "#93C5FD"
    emerald-container: "#0D2B26"
    on-emerald-container: "#34D399"
    slate-container: "#1E293B"
    on-slate-container: "#CBD5E1"
    error: "#F87171"
    on-error: "#0F172A"
    error-container: "#2D1215"
    on-error-container: "#FCA5A5"
```

## Typography

**Inter** drives all headings, labels, and body copy for clean geometric legibility at high density. **Spline Sans Mono** is reserved for unit identifiers, inline code-like tokens, and diff values. All percentages, currency values (`₹`), counts, and timestamps use `tabular-nums` so columns align vertically.

```yaml
typography:
  headline-lg:
    fontFamily: "Inter"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: -0.4px
  headline-md:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.2px
  headline-sm:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: -0.1px
  body-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
  body-sm:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
  label-lg:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
  label-md:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
  label-sm:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.6px
  mono-sm:
    fontFamily: "Spline Sans Mono"
    fontSize: 13px
    fontWeight: 600
    lineHeight: 18px
```

## Layout & Spacing

The desktop workspace uses a **Fixed-Max-Width Grid** (`max-w-[1360px]`) with a `320px` left sidebar and a fluid right main panel (`grid-cols-1 lg:grid-cols-[320px_1fr]`). Every margin, padding, and gap adheres to a strict `8px` spacing grid (with a `4px` half-step for tight inline controls). Cards use `24px` internal padding and `20px` vertical gaps between stacked workspace panels. On smaller screens (`< 1024px`), the sidebar stacks cleanly above the main panel.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  card-gap: 20px
  card-pad: 24px
  gutter-xl: 32px
```

## Elevation & Depth

Hierarchy relies on tonal surface stepping (`#090D16` → `#0F1623` → `#131F37` in dark mode; `#F8FAFC` → `#FFFFFF` → `#EFF6FF` in light mode) paired with crisp `1px` hairline borders (`#1E293B` / `#E2E8F0`) rather than heavy drop shadows. Active project selection adds a `3px` left accent bar (`#3B82F6` / `#2563EB`) and accent border. Focused inputs display a clear `2px` accent focus ring.

## Shapes

Cards use `12px` rounded corners (`rounded-md`). Inputs, buttons, and table action controls use `8px` (`rounded`). Pills, filter chips, and rate badges use `9999px` (`rounded-full`) or `6px` (`rounded-sm`) for compact inline tags.

```yaml
rounded:
  sm: 6px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  full: 9999px
```

## Motion & Micro-interaction

Transitions are crisp and immediate (`150ms` `ease-out`) on hover, border, and focus ring states. Nothing bounces or animates layout geometry.

```yaml
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

Copy is direct, operational, and audit-clear. Headings use title case (`Builder Commission Rule`, `Unit-Wise Overrides`), while helper text and empty states use concise sentence case. Action buttons use clear verbs (`Save Default`, `Save`, `Refresh`, `Reset`). All percentages (`4%`, `3.5%`), Indian Rupee currency (`₹1,50,000`), and timestamps use `tabular-nums` with Indian numbering format for `₹` amounts.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
