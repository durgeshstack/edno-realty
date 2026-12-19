# Database Architecture

PostgreSQL 16 managed via Knex.js (`apps/api/knexfile.ts`).

## Foundation Tables

1. `jobs` — Shared background job queue table.
2. `files` — Metadata for uploaded files (binaries stored outside DB).
3. `email_logs` — Delivery tracking for queued/sent/failed emails.
4. `audit_logs` — Security and activity audit trail.
5. `roles`, `permissions`, `role_permissions`, `users`, `refresh_tokens`, `verification_tokens` — RBAC and authentication foundation.

## Commands

- `pnpm db:migrate` — Apply latest migrations.
- `pnpm db:rollback` — Roll back last batch.
- `pnpm db:seed` — Run idempotent seed scripts (initializes system roles & foundation permissions).
- `pnpm db:make:migration <name>` — Create a new migration file.
