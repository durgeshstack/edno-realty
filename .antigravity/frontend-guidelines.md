# Frontend Guidelines

- Use Next.js App Router (`apps/web/src/app/`). Organize features under `apps/web/src/features/<feature>/`.
- Reuse shadcn/ui primitives in `components/ui/`, shared components in `components/common/`, and layouts in `components/layouts/`.
- Cards & future components: Follow the **Card & Surface Geometry Standard** in `.antigravity/skills/ui-component-development.md` (concentric `rounded-2xl`/`rounded-xl`/`rounded-full` radii, `1px` hairline `border-border`, soft `shadow-card` elevation, `divide-x` metric strips, and semantic theme tokens — never hardcoded colors). Use `components/ui/card.tsx`.
- Dropdowns: Always use `StaticDropdown` or `AsyncDropdown` with `{ value, label, extra? }`.
- Forms: Always use `useAppForm`, `useFormField`, `useFormValidation`, `useFormSubmit`, and `FormFieldWrapper`.
- State rules:
  - Server state → TanStack Query (`useApiQuery`, `useApiMutation`, `usePaginatedQuery`, `useApiInfiniteQuery`).
  - Shareable filters/search/sort/pagination → URL search params (`useUrlState`, `useUrlSearch`, `useUrlPagination`, `useUrlSort`, `useUrlFilters`).
  - Global client-only state → Zustand stores (`auth-store`, `theme-store`, `sidebar-store`, `user-preferences-store`).
  - Temporary UI state → local React state.
- Navigation: Register routes in `apps/web/src/config/navigation.ts`; never hardcode sidebar links inside pages.
- Theme: Use semantic CSS variables/Tailwind tokens so light, dark, and system themes stay consistent.
- Typography & Static Assets:
  - Font: Use local **Liberation Sans** from `apps/web/public/fonts/` loaded via `next/font/local` (`--font-sans` in `app/layout.tsx`). Do not switch back to external Google Fonts.
  - Static brand assets (logo, icons): Store in `apps/web/public/images/` and reference via `/images/...` (`next/image`). Dynamic/user-uploaded files go to backend `storage/uploads/` via `storageService`, never `public/`.
