# System Overview

This repository is a pnpm workspace monorepo providing the production-ready foundation for a Real Estate Management Platform.

## Applications & Packages

- `apps/web` (`@real-estate/web`): Next.js 15 App Router frontend.
- `apps/api` (`@real-estate/api`): Fastify 5 modular monolith backend and standalone worker process.
- `packages/shared` (`@real-estate/shared`): Shared TypeScript types, error codes, pagination helpers, and utilities.
- `packages/validation` (`@real-estate/validation`): Shared Zod schemas for common query/auth payloads.
- `packages/config` (`@real-estate/config`): Shared ESLint flat config, Prettier config, and TSConfig presets.

## Infrastructure Services (Local Dev via Docker Compose)

- PostgreSQL 16 (primary relational store + transactional job queue).
- Redis 7 (optional caching, rate-limit backing, temporary state).
- Local filesystem storage (`storage/uploads/`) behind a `StorageAdapter` interface.
- Resend API for outbound email delivery (simulated in local dev when API key is unset).
