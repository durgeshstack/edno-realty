# Foundation Audit Report

**Audit Date**: 2026-12-20  
**Scope**: Full monorepo foundation verification (no business modules implemented).  
**Status Legend**: `Working` | `Partially Implemented` | `Missing` | `Needs Improvement`

---

## Executive Summary

The monorepo foundation is clean, strictly typed, and architecturally sound across `apps/web`, `apps/api`, `packages/shared`, `packages/validation`, and `packages/config`. During the audit, **3 concrete issues** were identified and fixed immediately (`STORAGE_LOCAL_PATH` resolution relative to monorepo root, single-flight 401 refresh lock in `api-client.ts`, and HTML escaping in email templates), Prettier formatting was normalized across 50 files, and Fastify `app.inject()` foundation tests were added.

---

## Item-by-Item Audit

| # | Area | Status | Evidence & Notes |
|---|------|--------|------------------|
| 1 | Project Structure | **Working** | Clean pnpm workspace with `apps/{web,api}`, `packages/{shared,validation,config}`, `docs/`, `infrastructure/`, `scripts/`, `storage/`, `.antigravity/`, and `AGENTS.md`. |
| 2 | `AGENTS.md` & AI Instructions | **Working** | `AGENTS.md`, 9 guideline docs in `.antigravity/`, and 11 reusable skills in `.antigravity/skills/` are present and aligned (including Card Geometry and Tactile Glass Button standards). |
| 3 | Frontend Architecture | **Working** | Next.js 15 App Router with feature-ready structure, route groups `(auth)` and `(dashboard)`, providers, strict TS, and clean production build. |
| 4 | Backend Architecture | **Working** | Fastify 5 modular monolith with strict `Routes → Controller → Service → Repository → Database` blueprint demonstrated in `modules/auth/`. |
| 5 | PostgreSQL Connectivity | **Partially Implemented** | Verified live earlier (`SELECT 1` + `GET /api/v1/health` returned `ok: true`). Currently **stopped** because Docker was shut down on request and `pg_isready` is not installed locally. `.env` uses `DB_USER=edno` / `DB_NAME=endo_realty` whereas the prior container volume used `postgres` / `real_estate_dev`. |
| 6 | Redis Connectivity | **Partially Implemented** | Verified live earlier (`PONG` + `GET /api/v1/health` returned `ok: true`). Currently **stopped** alongside Docker (`redis-cli` not installed locally). |
| 7 | Knex Config & Migrations | **Working** | ESM `__dirname` fix applied to `apps/api/knexfile.ts`. All 5 foundation migrations (`jobs`, `files`, `email_logs`, `audit_logs`, RBAC/auth tables) and `001_seed_rbac.ts` verified through migrate → seed → rollback → re-migrate → re-seed. |
| 8 | Reusable Frontend Components | **Working** | Radix/shadcn primitives (`Button` with tactile glass optics & ripple, `Card`/`MetricStrip`, `Input`, `Textarea`, `Label`, `Select`, `Checkbox`, `RadioGroup`, `Switch`, `Dialog`, `AlertDialog`, `Drawer`, `DropdownMenu`, `Popover`, `Tooltip`, `Calendar`, `DatePicker`), `DataTable`, `Pagination`, `SearchInput`, `FileUpload`, and state components. |
| 9 | Theme Architecture | **Working** | Light/dark/system via `next-themes`, semantic HSL CSS variables in `globals.css`, persisted via `theme-store.ts`, custom `shadow-card` / `shadow-card-inner` tokens. |
| 10 | Form & Dropdown Architecture | **Working** | `useAppForm`, `useFormField`, `useFormValidation`, `useFormSubmit`, `FormFieldWrapper`, plus `StaticDropdown` and `AsyncDropdown` following `{ value, label, extra? }`. |
| 11 | API Client & Error Handling | **Working** *(Fixed)* | Centralized `api-client.ts` with timeout, cancellation, bearer injection, typed `ApiClientError`, and standardized backend error handler. **Fixed**: added single-flight `refreshInFlight` lock to prevent concurrent 401 refresh rotation races. |
| 12 | Zustand & TanStack Query | **Working** | Separate focused stores (`auth`, `theme`, `sidebar`, `user-preferences`) and reusable TanStack Query hooks (`useApiQuery`, `useApiMutation`, `usePaginatedQuery`, `useApiInfiniteQuery`). |
| 13 | URL Synchronization | **Working** | `useUrlState`, `useUrlSearch`, `useUrlPagination`, `useUrlSort`, `useUrlFilters` (Zod-validated) implemented with refresh & back/forward support. |
| 14 | Queue & Worker Architecture | **Working** | PostgreSQL `jobs` table using `FOR UPDATE SKIP LOCKED`, exponential backoff retries, stale lock recovery, standalone worker (`src/workers/index.ts`), and `node-cron` task registry (`src/jobs/index.ts`). |
| 15 | Local File Storage | **Working** *(Fixed)* | `StorageAdapter` + `LocalStorageAdapter` + PostgreSQL `files` table + path traversal guard + MIME/size validation. **Fixed**: `resolveStorageRoot()` now anchors `./storage/uploads` to the monorepo root even when `apps/api` runs from `apps/api/`. |
| 16 | Resend Email Integration | **Working** *(Fixed)* | Queue-backed `emailService`, HTML/text templates, `email_logs` table, local simulation mode when API key is unset. **Fixed**: added `escapeHtml()` to prevent HTML injection in email templates. |
| 17 | TypeScript, ESLint & Prettier | **Working** *(Fixed)* | `pnpm typecheck` (0 errors), `pnpm lint` (0 errors), `pnpm format` applied across 50 files. Minor informational note: `@next/eslint-plugin-next` is not installed in the shared flat ESLint config. |
| 18 | Development Commands & Tests | **Working** *(Improved)* | Verified `pnpm typecheck`, `pnpm lint`, `pnpm test` (**15/15 passing** including new Fastify `app.inject()` tests in `apps/api/src/app.test.ts`), and `pnpm build`. |

---

## Fixes Applied During This Audit

1. **`apps/api/src/core/storage/index.ts`**: Anchored relative `./storage/...` paths to the monorepo root so uploads never land inside `apps/api/storage/uploads/` when running from `apps/api`.
2. **`apps/web/src/lib/api-client.ts`**: Added single-flight `refreshInFlight` locking so parallel `401` responses share one refresh request instead of racing against rotated refresh tokens.
3. **`apps/api/src/core/email/index.ts`**: Added `escapeHtml()` helper for safe template interpolation (`name`, `url`, `title`, `message`).
4. **`apps/api/src/app.test.ts`**: Added Fastify `app.inject()` integration tests verifying `GET /health` and standardized `404` error envelopes.
5. **Prettier formatting**: Normalized code and markdown formatting via `pnpm format`.

---

## Remaining Non-Critical Gaps (Intentional / Deferred)

- **Auth endpoints**: `forgot-password`, `reset-password`, and `verify-email` Zod schemas and email templates exist, but the corresponding backend routes/controller/service methods are not wired yet.
- **Navigation routes**: `/foundation`, `/system-health`, and `/settings` are defined in `apps/web/src/config/navigation.ts` as future route placeholders; only `/`, `/dashboard`, and `/login` pages exist right now.
- **Frontend `/login` wiring**: Form validation works, while the submit handler is intentionally stubbed until end-to-end auth integration begins.
- **Database/Redis runtime**: Currently stopped per user preference ("run locally" without Docker). Align `.env` DB credentials with Docker (`pnpm docker:reset` if changing init credentials) when starting containers again.
- **Next.js ESLint plugin**: Optional addition of `@next/eslint-plugin-next` to eliminate the informational `next build` warning.
