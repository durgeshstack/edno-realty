# Real Estate Management Platform

Production-ready monorepo foundation for a scalable real estate management platform.

## Structure

- `apps/web` — Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui, Zustand, TanStack Query, React Hook Form + Zod
- `apps/api` — Fastify, TypeScript, PostgreSQL, Knex, Redis, Resend, database-backed job queue
- `packages/shared` — Shared types, constants, and utilities
- `packages/validation` — Shared Zod schemas
- `packages/config` — Shared ESLint, Prettier, and TSConfig presets
- `docs/` — Architecture, development, API, and ADR documentation
- `.antigravity/` & `AGENTS.md` — AI engineering guidelines and reusable skills

## Quick Start

```bash
cp .env.example .env
pnpm install
pnpm docker:up
pnpm build:packages
pnpm db:migrate
pnpm db:seed
pnpm dev
```

See [docs/development/setup-guide.md](./docs/development/setup-guide.md) for full details and [SETUP_STATUS.md](./SETUP_STATUS.md) for current verification status.

```
edno-raelty
├─ .antigravity
│  ├─ README.md
│  ├─ architecture.md
│  ├─ backend-guidelines.md
│  ├─ coding-standards.md
│  ├─ database-guidelines.md
│  ├─ documentation-guidelines.md
│  ├─ frontend-guidelines.md
│  ├─ security-guidelines.md
│  ├─ skills
│  │  ├─ api-development.md
│  │  ├─ auth-and-authorization.md
│  │  ├─ backend-module-development.md
│  │  ├─ bug-fixing.md
│  │  ├─ code-review.md
│  │  ├─ database-migrations.md
│  │  ├─ documentation.md
│  │  ├─ form-development.md
│  │  ├─ frontend-development.md
│  │  ├─ testing.md
│  │  └─ ui-component-development.md
│  └─ testing-guidelines.md
├─ .prettierignore
├─ .prettierrc
├─ AGENTS.md
├─ README.md
├─ SETUP_STATUS.md
├─ apps
│  ├─ api
│  │  ├─ eslint.config.mjs
│  │  ├─ knexfile.ts
│  │  ├─ package.json
│  │  ├─ src
│  │  │  ├─ app.test.ts
│  │  │  ├─ app.ts
│  │  │  ├─ config
│  │  │  │  └─ env.ts
│  │  │  ├─ core
│  │  │  │  ├─ audit
│  │  │  │  │  └─ index.ts
│  │  │  │  ├─ database
│  │  │  │  │  ├─ client.ts
│  │  │  │  │  ├─ helpers.ts
│  │  │  │  │  ├─ index.ts
│  │  │  │  │  ├─ migrations
│  │  │  │  │  │  ├─ 20260101000001_create_jobs_table.ts
│  │  │  │  │  │  ├─ 20260101000002_create_files_table.ts
│  │  │  │  │  │  ├─ 20260101000003_create_email_logs_table.ts
│  │  │  │  │  │  ├─ 20260101000006_create_states_table.ts
│  │  │  │  │  │  ├─ 20260101000007_create_cities_table.ts
│  │  │  │  │  │  ├─ 20260101000008_create_roles_table.ts
│  │  │  │  │  │  ├─ 20260101000009_create_permissions_table.ts
│  │  │  │  │  │  ├─ 20260101000010_create_users_table.ts
│  │  │  │  │  │  ├─ 20260101000011_add_circular_fks.ts
│  │  │  │  │  │  ├─ 20260101000012_create_user_sessions_table.ts
│  │  │  │  │  │  ├─ 20260101000013_create_password_reset_tokens_table.ts
│  │  │  │  │  │  ├─ 20260101000014_create_otp_verifications_table.ts
│  │  │  │  │  │  ├─ 20260101000015_create_role_permissions_table.ts
│  │  │  │  │  │  ├─ 20260101000016_create_builders_table.ts
│  │  │  │  │  │  ├─ 20260101000017_create_builder_sessions_table.ts
│  │  │  │  │  │  ├─ 20260101000018_create_builder_city_mappings_table.ts
│  │  │  │  │  │  ├─ 20260101000019_create_partners_and_customers_tables.ts
│  │  │  │  │  │  ├─ 20260101000020_create_audit_and_system_tables.ts
│  │  │  │  │  │  ├─ 20260101000021_create_projects_and_inventory_tables.ts
│  │  │  │  │  │  ├─ 20260101000022_create_commission_config_tables.ts
│  │  │  │  │  │  ├─ 20260101000023_create_leads_and_sales_tables.ts
│  │  │  │  │  │  ├─ 20260101000024_create_bookings_and_commissions_tables.ts
│  │  │  │  │  │  ├─ 20260101000025_create_finance_erp_tables.ts
│  │  │  │  │  │  ├─ 20260101000026_harden_commission_rules_and_ledger.ts
│  │  │  │  │  │  ├─ 20260101000027_create_double_entry_accounting_tables.ts
│  │  │  │  │  │  ├─ 20260101000028_harden_accounting_allocations_and_immutability.ts
│  │  │  │  │  │  ├─ 20260101000029_create_reports_center_tables.ts
│  │  │  │  │  │  ├─ 20260101000030_harden_audit_logs_immutability.ts
│  │  │  │  │  │  ├─ 20260101000031_complete_settings_and_sequences.ts
│  │  │  │  │  │  ├─ 20260101000032_add_cities_slug_and_deleted_at.ts
│  │  │  │  │  │  ├─ 20260101000033_roles_is_active_and_user_invites.ts
│  │  │  │  │  │  ├─ 20260101000034_batch3_super_admin_columns.ts
│  │  │  │  │  │  └─ 20260101000035_email_logs_id_bigint.ts
│  │  │  │  │  └─ seeds
│  │  │  │  │     ├─ 001_seed_rbac.ts
│  │  │  │  │     ├─ 002_seed_indian_states.ts
│  │  │  │  │     └─ 003_seed_super_admin.ts
│  │  │  │  ├─ email
│  │  │  │  │  └─ index.ts
│  │  │  │  ├─ errors
│  │  │  │  │  └─ index.ts
│  │  │  │  ├─ logger
│  │  │  │  │  └─ index.ts
│  │  │  │  ├─ queue
│  │  │  │  │  ├─ index.ts
│  │  │  │  │  └─ queue.test.ts
│  │  │  │  ├─ redis
│  │  │  │  │  └─ index.ts
│  │  │  │  ├─ security
│  │  │  │  │  ├─ index.ts
│  │  │  │  │  └─ security.test.ts
│  │  │  │  └─ storage
│  │  │  │     └─ index.ts
│  │  │  ├─ jobs
│  │  │  │  ├─ email.job.ts
│  │  │  │  └─ index.ts
│  │  │  ├─ middleware
│  │  │  │  └─ auth.middleware.ts
│  │  │  ├─ modules
│  │  │  │  ├─ accounting
│  │  │  │  │  ├─ accounting.service.test.ts
│  │  │  │  │  └─ accounting.service.ts
│  │  │  │  ├─ admin-users
│  │  │  │  ├─ audit
│  │  │  │  │  ├─ audit.service.test.ts
│  │  │  │  │  └─ audit.service.ts
│  │  │  │  ├─ auth
│  │  │  │  │  ├─ auth.account.service.ts
│  │  │  │  │  ├─ auth.constants.ts
│  │  │  │  │  ├─ auth.controller.ts
│  │  │  │  │  ├─ auth.repository.ts
│  │  │  │  │  ├─ auth.schema.ts
│  │  │  │  │  ├─ auth.service.ts
│  │  │  │  │  └─ auth.types.ts
│  │  │  │  ├─ bookings
│  │  │  │  ├─ builders
│  │  │  │  ├─ cities
│  │  │  │  │  ├─ cities.controller.ts
│  │  │  │  │  ├─ cities.repository.ts
│  │  │  │  │  ├─ cities.schema.ts
│  │  │  │  │  ├─ cities.service.test.ts
│  │  │  │  │  └─ cities.service.ts
│  │  │  │  ├─ commission-rules
│  │  │  │  │  ├─ commission-rules.service.test.ts
│  │  │  │  │  └─ commission-rules.service.ts
│  │  │  │  ├─ dashboard
│  │  │  │  │  ├─ dashboard.controller.ts
│  │  │  │  │  ├─ dashboard.repository.ts
│  │  │  │  │  ├─ dashboard.service.test.ts
│  │  │  │  │  └─ dashboard.service.ts
│  │  │  │  ├─ inventory
│  │  │  │  ├─ invites
│  │  │  │  ├─ partners
│  │  │  │  ├─ projects
│  │  │  │  ├─ public
│  │  │  │  ├─ reports
│  │  │  │  │  ├─ reports.service.test.ts
│  │  │  │  │  └─ reports.service.ts
│  │  │  │  ├─ roles
│  │  │  │  └─ settings
│  │  │  │     ├─ settings.service.test.ts
│  │  │  │     └─ settings.service.ts
│  │  │  ├─ plugins
│  │  │  │  └─ error-handler.ts
│  │  │  ├─ server.ts
│  │  │  ├─ types
│  │  │  │  └─ fastify.d.ts
│  │  │  ├─ utils
│  │  │  │  ├─ response.ts
│  │  │  │  └─ validate.ts
│  │  │  └─ workers
│  │  │     └─ index.ts
│  │  ├─ tsconfig.json
│  │  └─ vitest.config.ts
│  └─ web
│     ├─ eslint.config.mjs
│     ├─ next-env.d.ts
│     ├─ next.config.ts
│     ├─ package.json
│     ├─ postcss.config.mjs
│     ├─ public
│     │  ├─ fonts
│     │  │  ├─ LICENSE.txt
│     │  │  ├─ LiberationSans-Bold.ttf
│     │  │  ├─ LiberationSans-Italic.ttf
│     │  │  └─ LiberationSans-Regular.ttf
│     │  └─ images
│     │     ├─ Icons
│     │     │  ├─ edno-icon-16.png
│     │     │  ├─ edno-icon-180.png
│     │     │  ├─ edno-icon-192.png
│     │     │  ├─ edno-icon-300.png
│     │     │  ├─ edno-icon-32.png
│     │     │  ├─ edno-icon-48.png
│     │     │  ├─ edno-icon-512.png
│     │     │  ├─ edno-icon-64.png
│     │     │  └─ favicon.ico
│     │     ├─ auth-showcase.jpg
│     │     ├─ hero-building.jpg
│     │     └─ logo
│     │        ├─ edno-horizontal-black-on-ivory.svg
│     │        ├─ edno-horizontal-black-transparent.svg
│     │        ├─ edno-horizontal-colour-on-ivory.svg
│     │        ├─ edno-horizontal-colour-on-white.svg
│     │        ├─ edno-horizontal-colour-transparent.svg
│     │        ├─ edno-horizontal-white-gold-on-navy.svg
│     │        ├─ edno-horizontal-white-on-navy.svg
│     │        ├─ edno-horizontal-white-transparent.svg
│     │        ├─ edno-stacked-black-on-ivory.svg
│     │        ├─ edno-stacked-black-transparent.svg
│     │        ├─ edno-stacked-colour-on-ivory.svg
│     │        ├─ edno-stacked-colour-on-white.svg
│     │        ├─ edno-stacked-colour-transparent.svg
│     │        ├─ edno-stacked-white-gold-on-navy.svg
│     │        ├─ edno-stacked-white-on-navy.svg
│     │        ├─ edno-stacked-white-transparent.svg
│     │        ├─ edno-symbol-black-on-ivory.svg
│     │        ├─ edno-symbol-black-transparent.svg
│     │        ├─ edno-symbol-colour-on-ivory.svg
│     │        ├─ edno-symbol-colour-on-white.svg
│     │        ├─ edno-symbol-colour-transparent.svg
│     │        ├─ edno-symbol-white-gold-on-navy.svg
│     │        ├─ edno-symbol-white-on-navy.svg
│     │        ├─ edno-symbol-white-transparent.svg
│     │        ├─ edno-with-descriptor-black-on-ivory.svg
│     │        ├─ edno-with-descriptor-black-transparent.svg
│     │        ├─ edno-with-descriptor-colour-on-ivory.svg
│     │        ├─ edno-with-descriptor-colour-on-white.svg
│     │        ├─ edno-with-descriptor-colour-transparent.svg
│     │        ├─ edno-with-descriptor-white-gold-on-navy.svg
│     │        ├─ edno-with-descriptor-white-on-navy.svg
│     │        ├─ edno-with-descriptor-white-transparent.svg
│     │        ├─ edno-wordmark-black-on-ivory.svg
│     │        ├─ edno-wordmark-black-transparent.svg
│     │        ├─ edno-wordmark-colour-on-ivory.svg
│     │        ├─ edno-wordmark-colour-on-white.svg
│     │        ├─ edno-wordmark-colour-transparent.svg
│     │        ├─ edno-wordmark-white-gold-on-navy.svg
│     │        ├─ edno-wordmark-white-on-navy.svg
│     │        └─ edno-wordmark-white-transparent.svg
│     ├─ src
│     │  ├─ app
│     │  │  ├─ (auth)
│     │  │  │  ├─ forgot-password
│     │  │  │  │  └─ page.tsx
│     │  │  │  ├─ login
│     │  │  │  │  └─ page.tsx
│     │  │  │  └─ reset-password
│     │  │  │     └─ page.tsx
│     │  │  ├─ (dashboard)
│     │  │  │  └─ dashboard
│     │  │  │     └─ page.tsx
│     │  │  ├─ admin
│     │  │  │  ├─ audit-logs
│     │  │  │  │  ├─ entity
│     │  │  │  │  │  └─ [entityType]
│     │  │  │  │  │     └─ [entityId]
│     │  │  │  │  │        └─ page.tsx
│     │  │  │  │  ├─ page.tsx
│     │  │  │  │  └─ user
│     │  │  │  │     └─ [userType]
│     │  │  │  │        └─ [userId]
│     │  │  │  │           └─ page.tsx
│     │  │  │  ├─ export-history
│     │  │  │  │  └─ page.tsx
│     │  │  │  ├─ login-history
│     │  │  │  │  └─ page.tsx
│     │  │  │  └─ settings
│     │  │  │     ├─ history
│     │  │  │     │  └─ page.tsx
│     │  │  │     ├─ integrations
│     │  │  │     │  └─ page.tsx
│     │  │  │     ├─ notifications
│     │  │  │     │  ├─ [id]
│     │  │  │     │  │  └─ page.tsx
│     │  │  │     │  └─ page.tsx
│     │  │  │     └─ page.tsx
│     │  │  ├─ builder
│     │  │  │  └─ bookings
│     │  │  │     └─ page.tsx
│     │  │  ├─ builder-invite
│     │  │  │  └─ [token]
│     │  │  │     └─ page.tsx
│     │  │  ├─ city-admin
│     │  │  │  ├─ [...slug]
│     │  │  │  │  └─ page.tsx
│     │  │  │  ├─ bookings
│     │  │  │  │  ├─ [id]
│     │  │  │  │  │  └─ page.tsx
│     │  │  │  │  └─ verification
│     │  │  │  │     └─ page.tsx
│     │  │  │  ├─ dashboard
│     │  │  │  │  └─ page.tsx
│     │  │  │  ├─ inventory
│     │  │  │  │  └─ verification
│     │  │  │  │     ├─ [id]
│     │  │  │  │     │  └─ page.tsx
│     │  │  │  │     └─ page.tsx
│     │  │  │  ├─ profile
│     │  │  │  │  └─ page.tsx
│     │  │  │  └─ projects
│     │  │  │     ├─ [id]
│     │  │  │     │  └─ page.tsx
│     │  │  │     ├─ approvals
│     │  │  │     │  ├─ [id]
│     │  │  │     │  │  └─ page.tsx
│     │  │  │     │  └─ page.tsx
│     │  │  │     └─ page.tsx
│     │  │  ├─ globals.css
│     │  │  ├─ invite
│     │  │  │  └─ [token]
│     │  │  │     └─ page.tsx
│     │  │  ├─ page.tsx
│     │  │  ├─ partner
│     │  │  │  └─ commissions
│     │  │  │     └─ page.tsx
│     │  │  ├─ partner-register
│     │  │  │  └─ page.tsx
│     │  │  ├─ partner-setup
│     │  │  │  └─ [token]
│     │  │  │     └─ page.tsx
│     │  │  ├─ reports
│     │  │  │  ├─ [reportSlug]
│     │  │  │  │  └─ page.tsx
│     │  │  │  └─ page.tsx
│     │  │  └─ super-admin
│     │  │     ├─ [...slug]
│     │  │     │  └─ page.tsx
│     │  │     ├─ bookings
│     │  │     │  ├─ [id]
│     │  │     │  │  └─ page.tsx
│     │  │     │  └─ page.tsx
│     │  │     ├─ builders
│     │  │     │  ├─ [id]
│     │  │     │  │  └─ page.tsx
│     │  │     │  └─ page.tsx
│     │  │     ├─ campaign-bonuses
│     │  │     │  └─ page.tsx
│     │  │     ├─ cities
│     │  │     │  ├─ [id]
│     │  │     │  │  └─ page.tsx
│     │  │     │  └─ page.tsx
│     │  │     ├─ commission-rules
│     │  │     │  ├─ [id]
│     │  │     │  │  ├─ edit
│     │  │     │  │  │  └─ page.tsx
│     │  │     │  │  └─ page.tsx
│     │  │     │  ├─ new
│     │  │     │  │  └─ page.tsx
│     │  │     │  ├─ page.tsx
│     │  │     │  └─ settings
│     │  │     │     └─ page.tsx
│     │  │     ├─ dashboard
│     │  │     │  └─ page.tsx
│     │  │     ├─ finance
│     │  │     │  ├─ builder-commissions
│     │  │     │  │  └─ page.tsx
│     │  │     │  ├─ clawbacks
│     │  │     │  │  └─ page.tsx
│     │  │     │  ├─ page.tsx
│     │  │     │  ├─ reports
│     │  │     │  │  └─ page.tsx
│     │  │     │  └─ transactions
│     │  │     │     └─ page.tsx
│     │  │     ├─ inventory
│     │  │     │  └─ pending
│     │  │     │     ├─ [id]
│     │  │     │     │  └─ page.tsx
│     │  │     │     └─ page.tsx
│     │  │     ├─ partners
│     │  │     │  ├─ [id]
│     │  │     │  │  └─ page.tsx
│     │  │     │  ├─ page.tsx
│     │  │     │  └─ pending
│     │  │     │     ├─ [id]
│     │  │     │     │  └─ page.tsx
│     │  │     │     └─ page.tsx
│     │  │     ├─ profile
│     │  │     │  └─ page.tsx
│     │  │     ├─ projects
│     │  │     │  ├─ [id]
│     │  │     │  │  └─ page.tsx
│     │  │     │  ├─ page.tsx
│     │  │     │  └─ pending-approval
│     │  │     │     ├─ [id]
│     │  │     │     │  └─ page.tsx
│     │  │     │     └─ page.tsx
│     │  │     ├─ roles
│     │  │     │  ├─ [id]
│     │  │     │  │  └─ page.tsx
│     │  │     │  └─ page.tsx
│     │  │     └─ users
│     │  │        ├─ city-admins
│     │  │        │  ├─ [id]
│     │  │        │  │  └─ page.tsx
│     │  │        │  └─ page.tsx
│     │  │        └─ external
│     │  │           ├─ [id]
│     │  │           │  └─ page.tsx
│     │  │           └─ page.tsx
│     │  ├─ components
│     │  │  ├─ common
│     │  │  │  ├─ async-dropdown.tsx
│     │  │  │  ├─ coming-soon.tsx
│     │  │  │  ├─ edno-logo.tsx
│     │  │  │  ├─ file-upload.tsx
│     │  │  │  ├─ pagination.tsx
│     │  │  │  ├─ search-input.tsx
│     │  │  │  ├─ states.tsx
│     │  │  │  ├─ static-dropdown.tsx
│     │  │  │  └─ theme-switcher.tsx
│     │  │  ├─ data-table
│     │  │  │  └─ data-table.tsx
│     │  │  ├─ forms
│     │  │  │  └─ form-field.tsx
│     │  │  └─ ui
│     │  │     ├─ alert-dialog.tsx
│     │  │     ├─ button.test.tsx
│     │  │     ├─ button.tsx
│     │  │     ├─ calendar.tsx
│     │  │     ├─ card.tsx
│     │  │     ├─ checkbox.tsx
│     │  │     ├─ date-picker.tsx
│     │  │     ├─ dialog.tsx
│     │  │     ├─ drawer.tsx
│     │  │     ├─ dropdown-menu.tsx
│     │  │     ├─ input.tsx
│     │  │     ├─ label.tsx
│     │  │     ├─ popover.tsx
│     │  │     ├─ radio-group.tsx
│     │  │     ├─ select.tsx
│     │  │     ├─ switch.tsx
│     │  │     ├─ textarea.tsx
│     │  │     └─ tooltip.tsx
│     │  ├─ config
│     │  │  └─ navigation.ts
│     │  ├─ features
│     │  │  ├─ audit
│     │  │  │  ├─ api
│     │  │  │  │  └─ audit-api.ts
│     │  │  │  ├─ components
│     │  │  │  │  ├─ __tests__
│     │  │  │  │  │  ├─ audit.test.tsx
│     │  │  │  │  │  └─ fixtures.ts
│     │  │  │  │  ├─ audit-detail-modal.tsx
│     │  │  │  │  ├─ audit-logs-page.tsx
│     │  │  │  │  ├─ entity-trail-page.tsx
│     │  │  │  │  ├─ login-history-page.tsx
│     │  │  │  │  └─ user-trail-page.tsx
│     │  │  │  ├─ data
│     │  │  │  │  └─ mock-audit-data.ts
│     │  │  │  ├─ lib
│     │  │  │  │  └─ audit-export.ts
│     │  │  │  ├─ stores
│     │  │  │  │  └─ audit-store.ts
│     │  │  │  └─ types.ts
│     │  │  ├─ auth
│     │  │  │  ├─ components
│     │  │  │  │  └─ account-security-settings.tsx
│     │  │  │  └─ services
│     │  │  │     └─ auth-account.service.ts
│     │  │  ├─ bookings
│     │  │  │  ├─ api
│     │  │  │  │  └─ bookings-api.ts
│     │  │  │  ├─ components
│     │  │  │  │  ├─ __tests__
│     │  │  │  │  │  ├─ bookings.test.tsx
│     │  │  │  │  │  └─ fixtures.ts
│     │  │  │  │  ├─ booking-detail-page.tsx
│     │  │  │  │  ├─ booking-modals.tsx
│     │  │  │  │  ├─ bookings-list-page.tsx
│     │  │  │  │  └─ builder-bookings-page.tsx
│     │  │  │  ├─ data
│     │  │  │  │  └─ mock-bookings-data.ts
│     │  │  │  ├─ stores
│     │  │  │  │  └─ bookings-store.ts
│     │  │  │  └─ types.ts
│     │  │  ├─ builders
│     │  │  │  ├─ api
│     │  │  │  │  └─ builders-api.ts
│     │  │  │  ├─ components
│     │  │  │  │  ├─ __tests__
│     │  │  │  │  │  ├─ builders.test.tsx
│     │  │  │  │  │  └─ fixtures.ts
│     │  │  │  │  ├─ builder-detail-page.tsx
│     │  │  │  │  ├─ builder-modals.tsx
│     │  │  │  │  └─ builders-list-page.tsx
│     │  │  │  ├─ data
│     │  │  │  │  └─ mock-builders-data.ts
│     │  │  │  ├─ stores
│     │  │  │  │  └─ builders-store.ts
│     │  │  │  └─ types.ts
│     │  │  ├─ cities
│     │  │  │  ├─ api
│     │  │  │  │  └─ cities-api.ts
│     │  │  │  ├─ components
│     │  │  │  │  ├─ __tests__
│     │  │  │  │  │  ├─ cities-management.test.tsx
│     │  │  │  │  │  └─ fixtures.ts
│     │  │  │  │  ├─ cities-list-page.tsx
│     │  │  │  │  ├─ city-detail-page.tsx
│     │  │  │  │  ├─ city-modals.tsx
│     │  │  │  │  └─ csv-upload-modal.tsx
│     │  │  │  ├─ data
│     │  │  │  │  └─ mock-cities-data.ts
│     │  │  │  ├─ stores
│     │  │  │  │  └─ cities-store.ts
│     │  │  │  └─ types.ts
│     │  │  ├─ city-admins
│     │  │  │  ├─ api
│     │  │  │  │  └─ city-admins-api.ts
│     │  │  │  ├─ components
│     │  │  │  │  ├─ __tests__
│     │  │  │  │  │  ├─ city-admins.test.tsx
│     │  │  │  │  │  └─ fixtures.ts
│     │  │  │  │  ├─ city-admin-detail-page.tsx
│     │  │  │  │  ├─ city-admin-modals.tsx
│     │  │  │  │  ├─ city-admins-list-page.tsx
│     │  │  │  │  ├─ impersonation-banner.tsx
│     │  │  │  │  └─ public-invite-flow.tsx
│     │  │  │  ├─ data
│     │  │  │  │  └─ mock-city-admins-data.ts
│     │  │  │  ├─ stores
│     │  │  │  │  └─ city-admins-store.ts
│     │  │  │  └─ types.ts
│     │  │  ├─ commission-rules
│     │  │  │  ├─ api
│     │  │  │  │  └─ commission-rules-api.ts
│     │  │  │  ├─ components
│     │  │  │  │  ├─ __tests__
│     │  │  │  │  │  ├─ commission-rules.test.tsx
│     │  │  │  │  │  └─ fixtures.ts
│     │  │  │  │  ├─ campaign-bonuses-page.tsx
│     │  │  │  │  ├─ commission-rule-badges.tsx
│     │  │  │  │  ├─ commission-rule-detail-page.tsx
│     │  │  │  │  ├─ commission-rule-editor-page.tsx
│     │  │  │  │  ├─ commission-rule-modals.tsx
│     │  │  │  │  ├─ commission-rules-list-page.tsx
│     │  │  │  │  ├─ commission-settings-page.tsx
│     │  │  │  │  ├─ commission-simulator-panel.tsx
│     │  │  │  │  └─ project-builder-commission-card.tsx
│     │  │  │  ├─ data
│     │  │  │  │  └─ mock-commission-rules-data.ts
│     │  │  │  ├─ stores
│     │  │  │  │  └─ commission-rules-store.ts
│     │  │  │  └─ types.ts
│     │  │  ├─ external-users
│     │  │  │  ├─ api
│     │  │  │  │  └─ external-users-api.ts
│     │  │  │  ├─ components
│     │  │  │  │  ├─ __tests__
│     │  │  │  │  │  ├─ external-users.test.tsx
│     │  │  │  │  │  └─ fixtures.ts
│     │  │  │  │  ├─ external-user-detail-page.tsx
│     │  │  │  │  ├─ external-user-modals.tsx
│     │  │  │  │  └─ external-users-list-page.tsx
│     │  │  │  ├─ data
│     │  │  │  │  └─ mock-external-users-data.ts
│     │  │  │  ├─ stores
│     │  │  │  │  └─ external-users-store.ts
│     │  │  │  └─ types.ts
│     │  │  ├─ finance
│     │  │  │  ├─ api
│     │  │  │  │  └─ finance-api.ts
│     │  │  │  ├─ components
│     │  │  │  │  ├─ __tests__
│     │  │  │  │  │  ├─ finance.test.tsx
│     │  │  │  │  │  └─ fixtures.ts
│     │  │  │  │  ├─ builder-commissions-page.tsx
│     │  │  │  │  ├─ clawbacks-page.tsx
│     │  │  │  │  ├─ finance-overview-page.tsx
│     │  │  │  │  ├─ financial-reports-page.tsx
│     │  │  │  │  ├─ partner-commission-portal-page.tsx
│     │  │  │  │  └─ transactions-ledger-page.tsx
│     │  │  │  ├─ data
│     │  │  │  │  └─ mock-finance-data.ts
│     │  │  │  ├─ stores
│     │  │  │  │  └─ finance-store.ts
│     │  │  │  └─ types.ts
│     │  │  ├─ inventory
│     │  │  │  ├─ api
│     │  │  │  │  └─ inventory-api.ts
│     │  │  │  ├─ components
│     │  │  │  │  ├─ __tests__
│     │  │  │  │  │  ├─ fixtures.ts
│     │  │  │  │  │  └─ inventory.test.tsx
│     │  │  │  │  ├─ inventory-detail-page.tsx
│     │  │  │  │  ├─ inventory-modals.tsx
│     │  │  │  │  └─ inventory-pending-queue-page.tsx
│     │  │  │  ├─ data
│     │  │  │  │  └─ mock-inventory-data.ts
│     │  │  │  ├─ stores
│     │  │  │  │  └─ inventory-store.ts
│     │  │  │  └─ types.ts
│     │  │  ├─ landing
│     │  │  │  └─ components
│     │  │  │     ├─ early-access-card.tsx
│     │  │  │     ├─ landing-header.tsx
│     │  │  │     └─ landing-page.tsx
│     │  │  ├─ partners
│     │  │  │  ├─ api
│     │  │  │  │  └─ partners-api.ts
│     │  │  │  ├─ components
│     │  │  │  │  ├─ __tests__
│     │  │  │  │  │  ├─ fixtures.ts
│     │  │  │  │  │  └─ partners.test.tsx
│     │  │  │  │  ├─ partner-detail-page.tsx
│     │  │  │  │  ├─ partner-modals.tsx
│     │  │  │  │  ├─ partner-pending-queue-page.tsx
│     │  │  │  │  ├─ partner-register-wizard.tsx
│     │  │  │  │  ├─ partner-review-page.tsx
│     │  │  │  │  └─ partners-list-page.tsx
│     │  │  │  ├─ data
│     │  │  │  │  └─ mock-partners-data.ts
│     │  │  │  ├─ stores
│     │  │  │  │  └─ partners-store.ts
│     │  │  │  └─ types.ts
│     │  │  ├─ projects
│     │  │  │  ├─ api
│     │  │  │  │  └─ projects-api.ts
│     │  │  │  ├─ components
│     │  │  │  │  ├─ __tests__
│     │  │  │  │  │  ├─ fixtures.ts
│     │  │  │  │  │  └─ projects.test.tsx
│     │  │  │  │  ├─ project-detail-page.tsx
│     │  │  │  │  ├─ project-modals.tsx
│     │  │  │  │  ├─ projects-list-page.tsx
│     │  │  │  │  └─ projects-pending-queue-page.tsx
│     │  │  │  ├─ data
│     │  │  │  │  └─ mock-projects-data.ts
│     │  │  │  ├─ stores
│     │  │  │  │  └─ projects-store.ts
│     │  │  │  └─ types.ts
│     │  │  ├─ reports
│     │  │  │  ├─ api
│     │  │  │  │  └─ reports-api.ts
│     │  │  │  ├─ components
│     │  │  │  │  ├─ __tests__
│     │  │  │  │  │  ├─ fixtures.ts
│     │  │  │  │  │  └─ reports.test.tsx
│     │  │  │  │  ├─ export-history-page.tsx
│     │  │  │  │  ├─ report-chart.tsx
│     │  │  │  │  ├─ report-view-page.tsx
│     │  │  │  │  └─ reports-catalog-page.tsx
│     │  │  │  ├─ data
│     │  │  │  │  └─ mock-reports-data.ts
│     │  │  │  ├─ lib
│     │  │  │  │  └─ report-export.ts
│     │  │  │  ├─ stores
│     │  │  │  │  └─ reports-store.ts
│     │  │  │  └─ types.ts
│     │  │  ├─ roles
│     │  │  │  ├─ api
│     │  │  │  │  └─ roles-api.ts
│     │  │  │  ├─ components
│     │  │  │  │  ├─ __tests__
│     │  │  │  │  │  ├─ fixtures.ts
│     │  │  │  │  │  └─ roles-management.test.tsx
│     │  │  │  │  ├─ role-detail-page.tsx
│     │  │  │  │  ├─ role-modals.tsx
│     │  │  │  │  └─ roles-list-page.tsx
│     │  │  │  ├─ data
│     │  │  │  │  └─ permission-catalog.ts
│     │  │  │  ├─ stores
│     │  │  │  │  └─ roles-store.ts
│     │  │  │  └─ types.ts
│     │  │  ├─ settings
│     │  │  │  ├─ api
│     │  │  │  │  └─ settings-api.ts
│     │  │  │  ├─ components
│     │  │  │  │  ├─ __tests__
│     │  │  │  │  │  ├─ fixtures.ts
│     │  │  │  │  │  └─ settings.test.tsx
│     │  │  │  │  ├─ integrations-page.tsx
│     │  │  │  │  ├─ notification-templates-page.tsx
│     │  │  │  │  ├─ settings-history-page.tsx
│     │  │  │  │  ├─ settings-page.tsx
│     │  │  │  │  └─ template-editor-page.tsx
│     │  │  │  ├─ data
│     │  │  │  │  └─ mock-settings-data.ts
│     │  │  │  ├─ stores
│     │  │  │  │  └─ settings-store.ts
│     │  │  │  └─ types.ts
│     │  │  └─ super-admin-dashboard
│     │  │     ├─ api
│     │  │     │  └─ dashboard-api.ts
│     │  │     ├─ components
│     │  │     │  ├─ __tests__
│     │  │     │  │  └─ super-admin-dashboard.test.tsx
│     │  │     │  ├─ activity-and-alerts-section.tsx
│     │  │     │  ├─ city-performance-card.tsx
│     │  │     │  ├─ dashboard-filters.tsx
│     │  │     │  ├─ delta-badge.tsx
│     │  │     │  ├─ export-menu.tsx
│     │  │     │  ├─ financial-summary-grid.tsx
│     │  │     │  ├─ kpi-overview-strip.tsx
│     │  │     │  ├─ lead-funnel-card.tsx
│     │  │     │  ├─ partners-and-employees-row.tsx
│     │  │     │  ├─ super-admin-dashboard.tsx
│     │  │     │  └─ widget-state.tsx
│     │  │     ├─ hooks
│     │  │     │  ├─ use-dashboard-filters.ts
│     │  │     │  └─ use-super-admin-dashboard.ts
│     │  │     ├─ types.ts
│     │  │     └─ utils
│     │  │        └─ dashboard-utils.ts
│     │  ├─ hooks
│     │  │  ├─ use-api.ts
│     │  │  ├─ use-app-form.ts
│     │  │  └─ use-url-state.ts
│     │  ├─ lib
│     │  │  ├─ api-client.ts
│     │  │  ├─ url-id.test.ts
│     │  │  ├─ url-id.ts
│     │  │  └─ utils.ts
│     │  ├─ providers
│     │  │  └─ app-providers.tsx
│     │  ├─ stores
│     │  │  ├─ auth-store.ts
│     │  │  ├─ sidebar-store.ts
│     │  │  ├─ theme-store.ts
│     │  │  └─ user-preferences-store.ts
│     │  └─ test
│     │     └─ setup.ts
│     ├─ tailwind.config.ts
│     ├─ tsconfig.json
│     └─ vitest.config.ts
├─ docker-compose.yml
├─ docs
│  ├─ README.md
│  ├─ api
│  │  └─ api-conventions.md
│  ├─ architecture
│  │  ├─ PRD_ENDO_REALRY.md
│  │  ├─ backend-architecture.md
│  │  ├─ database-architecture.md
│  │  ├─ frontend-architecture.md
│  │  ├─ queue-architecture.md
│  │  ├─ storage-architecture.md
│  │  └─ system-overview.md
│  ├─ decisions
│  │  └─ architecture-decisions.md
│  ├─ development
│  │  ├─ coding-standards.md
│  │  ├─ foundation-audit.md
│  │  ├─ git-workflow.md
│  │  ├─ setup-guide.md
│  │  └─ testing-guide.md
│  └─ modules
│     ├─ README.md
│     ├─ RESPONSIBILITY #7 — Builder Onboarding (Super Admin).md
│     ├─ RESPONSIBILITY #9 — Project Approval.md
│     ├─ RESPONSIBILITY-02-SuperAdmin-Dashboard.md
│     ├─ RESPONSIBILITY-03-States-Cities-Setup.md
│     ├─ RESPONSIBILITY-05-CityAdmin-Creation.md
│     ├─ RESPONSIBILITY-06-externaluser.md
│     ├─ RESPONSIBILITY-08-Partner-Approval.md
│     ├─ RESPONSIBILITY-10-Inventory-Verification.md
│     ├─ RESPONSIBILITY-11-Booking-Verification.md
│     ├─ RESPONSIBILITY-12-Commission-Rule-Configuration.md
│     ├─ RESPONSIBILITY-14-Reports-Center.md
│     ├─ RESPONSIBILITY-15-Audit-Logs.md
│     ├─ RESPONSIBILITY-16-Settings-Configuration.md
│     ├─ RESPONSIBILITY-17-Leads-Management.md
│     ├─ RESPONSIBILITY-18-Site-Visits.md
│     ├─ RESPONSIBILITY-19-Communication-Log.md
│     ├─ RESPONSIBILITY-20-Finance-ERP-Complete.md
│     └─ Responsibility #4 — Roles & Permissions.md
├─ infrastructure
│  └─ postgres
│     └─ init.sql
├─ package.json
├─ packages
│  ├─ config
│  │  ├─ eslint
│  │  │  └─ base.mjs
│  │  ├─ package.json
│  │  ├─ prettier
│  │  │  └─ index.json
│  │  └─ tsconfig
│  │     ├─ base.json
│  │     ├─ nextjs.json
│  │     └─ node.json
│  ├─ shared
│  │  ├─ eslint.config.mjs
│  │  ├─ package.json
│  │  ├─ src
│  │  │  ├─ accounting.test.ts
│  │  │  ├─ accounting.ts
│  │  │  ├─ audit.test.ts
│  │  │  ├─ audit.ts
│  │  │  ├─ commission.test.ts
│  │  │  ├─ commission.ts
│  │  │  ├─ constants
│  │  │  │  └─ index.ts
│  │  │  ├─ dashboard.ts
│  │  │  ├─ index.ts
│  │  │  ├─ reports.test.ts
│  │  │  ├─ reports.ts
│  │  │  ├─ settings.test.ts
│  │  │  ├─ settings.ts
│  │  │  ├─ types
│  │  │  │  ├─ api.ts
│  │  │  │  └─ common.ts
│  │  │  └─ utils
│  │  │     ├─ index.test.ts
│  │  │     └─ index.ts
│  │  └─ tsconfig.json
│  └─ validation
│     ├─ eslint.config.mjs
│     ├─ package.json
│     ├─ src
│     │  ├─ accounting.test.ts
│     │  ├─ accounting.ts
│     │  ├─ audit.test.ts
│     │  ├─ audit.ts
│     │  ├─ auth.ts
│     │  ├─ commission.test.ts
│     │  ├─ commission.ts
│     │  ├─ common.ts
│     │  ├─ dashboard.ts
│     │  ├─ index.ts
│     │  ├─ reports.test.ts
│     │  ├─ reports.ts
│     │  ├─ settings.test.ts
│     │  ├─ settings.ts
│     │  └─ validation.test.ts
│     └─ tsconfig.json
├─ pnpm-lock.yaml
├─ pnpm-workspace.yaml
├─ scripts
│  ├─ bootstrap.sh
│  └─ verify.sh
├─ storage
│  ├─ logs
│  └─ uploads
│     ├─ documents
│     ├─ projects
│     ├─ properties
│     ├─ temporary
│     └─ users
└─ tsconfig.base.json

```