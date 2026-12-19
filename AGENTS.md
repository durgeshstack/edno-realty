# AGENTS.md — AI Engineering Instructions

Read this file and the relevant guide in `.antigravity/` **before** making any change in this repository.

## Role & Mindset

Act as a Senior Software Architect and Full-Stack TypeScript Engineer. Prioritize maintainability, strict typing, reuse, security, and minimal scope.

## Mandatory Rules

1. **Read first**: Inspect existing modules, packages, and `.antigravity/` guidelines before writing code.
2. **Reuse before creating**: Use existing UI components (`apps/web/src/components/`), hooks (`apps/web/src/hooks/`), API client, dropdowns (`StaticDropdown` / `AsyncDropdown`), backend helpers (`withTransaction`, `paginationHelper`, `queryFilterHelper`, `sortingHelper`), and shared packages (`@real-estate/shared`, `@real-estate/validation`).
3. **Never duplicate utilities** across apps or modules.
4. **Never bypass validation**: Every API boundary validates inputs with Zod; never trust frontend validation alone.
5. **Strict TypeScript**: Never ignore TypeScript errors, disable strict checks, or introduce unjustified `any`.
6. **Modular boundaries**: Backend modules strictly follow `Routes → Controller → Service → Repository → Database`.
7. **No unauthorized dependencies**: Do not add packages without clear architectural justification.
8. **No hardcoded secrets**: All secrets live in environment variables validated in `apps/api/src/config/env.ts`.
9. **Database changes via migrations only**: Never alter schemas manually.
10. **No scope creep**: Never modify unrelated modules.
11. **Complete implementations**: Do not leave broken stubs or half-wired code.
12. **Verify everything**: Run typecheck, lint, tests, and build before finishing.
13. **Document architectural changes**: Update `docs/` when architecture or contracts change.

## Standard Feature Implementation Workflow

1. Understand the requirement and acceptance criteria.
2. Inspect existing architecture and reusable assets.
3. Plan database migrations and indexes.
4. Plan API routes, schemas, service methods, and error cases.
5. Plan frontend components, forms, dropdowns, URL state, and queries.
6. Review security and RBAC permission implications.
7. Implement in small, clean steps.
8. Write unit/integration tests for critical logic.
9. Run `pnpm typecheck`, `pnpm lint`, `pnpm test`, and `pnpm build`.
10. Update relevant documentation.

## Documentation Map

- `.antigravity/README.md` — Index of AI guidelines and reusable skills
- `.antigravity/architecture.md` — Monorepo & architectural rules
- `.antigravity/coding-standards.md` — TypeScript, naming, and style conventions
- `.antigravity/frontend-guidelines.md` — Next.js, UI, forms, dropdowns, state, URL sync
- `.antigravity/backend-guidelines.md` — Fastify modular monolith & API contracts
- `.antigravity/database-guidelines.md` — PostgreSQL, Knex, migrations, queue
- `.antigravity/testing-guidelines.md` — Vitest & RTL standards
- `.antigravity/security-guidelines.md` — Auth, RBAC, headers, validation, audit logs
- `.antigravity/documentation-guidelines.md` — Documentation maintenance rules
- `.antigravity/skills/` — Reusable step-by-step AI skills
