# Frontend Architecture

Located in `apps/web/src/`.

- **App Router**: Route groups `(auth)` and `(dashboard)` with dedicated layouts.
- **UI System**: Radix UI primitives styled with Tailwind CSS v3 + CSS variables (light/dark/system themes via `next-themes`).
- **Reusable Components**: `components/ui/`, `components/common/` (`StaticDropdown`, `AsyncDropdown`, `SearchInput`, `Pagination`, `FileUpload`, `LoadingState`, `EmptyState`, `ErrorState`, `ThemeSwitcher`), `components/forms/form-field.tsx`, `components/data-table/data-table.tsx`, `components/layouts/`.
- **API & Server State**: Centralized `lib/api-client.ts` with timeout, cancellation, bearer token injection, and 401 refresh hook, paired with TanStack Query wrappers in `hooks/use-api.ts`.
- **Forms**: `useAppForm`, `useFormField`, `useFormValidation`, `useFormSubmit` in `hooks/use-app-form.ts`.
- **Client State**: Focused Zustand stores in `stores/` (`auth-store`, `theme-store`, `sidebar-store`, `user-preferences-store`).
- **URL Synchronization**: `useUrlState`, `useUrlSearch`, `useUrlPagination`, `useUrlSort`, `useUrlFilters` in `hooks/use-url-state.ts`.
- **Navigation**: Centralized in `config/navigation.ts` with role/permission filtering and breadcrumb generation.
