# Database Guidelines

- PostgreSQL + Knex.js (`apps/api/src/core/database/`).
- Every schema change requires a timestamped Knex migration with working `up` and `down`.
- Primary keys use UUID (`gen_random_uuid()`).
- Include `created_at` and `updated_at` timestamps; use `deleted_at` for soft deletes where appropriate.
- Add explicit indexes for foreign keys and frequent filter/sort columns.
- Always allowlist filter and sort columns using `queryFilterHelper` and `sortingHelper`.
- Wrap multi-step writes in `withTransaction`.
- Background jobs use the single `jobs` table and `FOR UPDATE SKIP LOCKED`.
