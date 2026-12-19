# Skill: Backend Module Development

1. Read `AGENTS.md` and `.antigravity/backend-guidelines.md`.
2. Mirror `apps/api/src/modules/auth/`: `routes`, `controller`, `service`, `repository`, `schema`, `types`, `constants`.
3. Put shared Zod schemas in `packages/validation` when reused by frontend.
4. Keep controllers HTTP-only, services business-only, repositories query-only.
5. Return responses using `sendSuccess`, `sendCreated`, or `sendPaginated`.
6. Protect routes with `authenticate`, `requireRoles`, or `requirePermissions`.
7. Register routes in `apps/api/src/app.ts` under `${env.API_PREFIX}/<module>`.
8. Add tests and run `pnpm --filter @real-estate/api typecheck && pnpm --filter @real-estate/api lint && pnpm --filter @real-estate/api test`.
