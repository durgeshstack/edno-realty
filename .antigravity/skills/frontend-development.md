# Skill: Frontend Development

1. Read `AGENTS.md` and `.antigravity/frontend-guidelines.md`.
2. Reuse existing components from `apps/web/src/components/` (`ui`, `common`, `forms`, `data-table`, `layouts`).
3. Create feature code under `apps/web/src/features/<feature>/{components,hooks,services,schemas,types,utils}`.
4. Sync filters, search, sorting, and pagination with URL search params (`useUrl*`).
5. Use TanStack Query wrappers (`useApiQuery`, `useApiMutation`, `usePaginatedQuery`) for server state.
6. Register routes in `apps/web/src/config/navigation.ts`.
7. Run `pnpm --filter @real-estate/web typecheck && pnpm --filter @real-estate/web lint && pnpm --filter @real-estate/web test`.
