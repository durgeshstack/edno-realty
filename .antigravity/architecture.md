# Architecture Guidelines

## Monorepo Layout

- `apps/web` (`@real-estate/web`): Next.js App Router frontend.
- `apps/api` (`@real-estate/api`): Fastify modular monolith backend + PostgreSQL worker.
- `packages/shared` (`@real-estate/shared`): Shared types, constants, and pure utilities.
- `packages/validation` (`@real-estate/validation`): Shared Zod schemas.
- `packages/config` (`@real-estate/config`): Shared ESLint, Prettier, and TSConfig presets.

## Core Principles

- Frontend and backend must remain independently runnable and deployable.
- Prefer composition and small focused helpers over deep abstractions.
- Use a single PostgreSQL-backed job queue (`jobs` table) — never add external brokers (BullMQ/RabbitMQ/Kafka) without explicit ADR approval.
- Use the storage adapter interface (`apps/api/src/core/storage/`) so cloud storage can replace local storage later without touching business modules.
