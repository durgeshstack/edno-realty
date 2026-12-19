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
