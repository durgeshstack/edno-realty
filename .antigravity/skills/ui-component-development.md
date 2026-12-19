# Skill: UI Component Development

1. Check `apps/web/src/components/ui/` and `components/common/` before creating a new component.
2. Use Radix UI primitives for interactive accessibility where applicable.
3. Style with `cva` variants + `cn()` helper + semantic Tailwind CSS theme tokens (**never hardcode reference colors** — always follow the light/dark/system theme tokens).
4. **Card & Surface Geometry Standard** (applies to all cards and future components):
   - **Nested border radius scale** (concentric curves):
     - Outer panel / modal / sheet container: `rounded-3xl` (`24px`) or `rounded-2xl` (`16px`)
     - Standard card (`Card`, `ContentSection`): `rounded-2xl` (`16px`)
     - Nested inner card / metric strip / chart container: `rounded-xl` (`12px`)
     - Icon badge tile (e.g., `h-11 w-11`): `rounded-xl` (`12px`)
     - Filter chips, tag pills, and circular icon buttons (e.g., clear/close): `rounded-full`
   - **Borders & Elevation (Box Shadow)**:
     - Always use a crisp `1px` hairline border (`border border-border`) instead of heavy shadows.
     - Pair with soft, diffused elevation (`shadow-card`: `0 1px 3px 0 rgb(0 0 0 / 0.04), 0 8px 24px -12px rgb(0 0 0 / 0.08)` for outer cards; `shadow-none` or `shadow-card-inner` for nested cards).
     - Use subtle hairline dividers (`border-b border-border` for headers, `divide-x divide-border` for inline metric strips).
   - **Spacing & Hierarchy**:
     - Comfortable padding (`p-5` or `p-6` on cards; `p-4` on nested sub-cards; `gap-4`–`gap-5` between stacked sections).
     - Title row: optional rounded icon tile (`rounded-xl`) beside a `font-semibold tracking-tight` title and a single-line `text-sm text-muted-foreground` subtitle.
     - Metrics inside cards: small muted label (`text-xs text-muted-foreground`), bold `tabular-nums` value (`text-2xl font-bold tracking-tight`), and compact supporting delta/meta text (`text-xs font-medium`).
     - Reuse `apps/web/src/components/ui/card.tsx` (`Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter`, `MetricStrip`, `MetricItem`) rather than ad-hoc bordered `div`s.
5. **Tactile Glass Button Standard** (inspired by tactile glass optics, pure CSS/no WebGL overhead):
   - Always reuse `apps/web/src/components/ui/button.tsx` (`variant`: `default`, `glass`, `outline`, `secondary`, `destructive`, `ghost`, `link`; `size`: `sm`, `default`, `lg`, `pill`, `icon`).
   - Crisp inner top specular highlight + subtle bottom bevel + soft outer lift shadow; tightens on `:active` press (`active:translate-y-[1px] active:scale-[0.97]`).
   - Pointer-origin optical ripple (`tactile-btn-ripple`) triggers smoothly on click without external animation libraries.
   - Use `glass` variant for translucent floating actions and `outline`/`secondary` for secondary controls; keep colors strictly bound to theme tokens for light/dark/system parity.
6. Support both light and dark modes, disabled states, and keyboard focus rings.
7. Add a focused React Testing Library test for interactive behavior.
