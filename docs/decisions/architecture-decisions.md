# Architecture Decision Records (ADRs)

## ADR-001: pnpm Workspace Monorepo

- **Decision**: Use a pnpm workspace (`apps/web`, `apps/api`, `packages/shared`, `packages/validation`, `packages/config`).
- **Rationale**: Keeps frontend and backend independently deployable while sharing types, Zod schemas, and lint/TS configs with minimal tooling overhead.

## ADR-002: PostgreSQL-Backed Job Queue (`FOR UPDATE SKIP LOCKED`)

- **Decision**: Use a single `jobs` table in PostgreSQL instead of BullMQ, RabbitMQ, or Kafka.
- **Rationale**: Eliminates extra infrastructure dependencies, supports transactional enqueueing, and safely scales across multiple workers via `FOR UPDATE SKIP LOCKED`.

## ADR-003: Built-in `node:crypto` scrypt for Password Hashing

- **Decision**: Use Node.js built-in `scrypt` + per-user random salt + `timingSafeEqual`.
- **Rationale**: Memory-hard, cryptographically strong, and avoids native addon build issues or unnecessary dependencies.

## ADR-004: Modular Monolith Backend

- **Decision**: Structure Fastify modules as `Routes → Controller → Service → Repository → Database`.
- **Rationale**: Enforces clear boundaries, enables unit testing, and allows future extraction only if genuinely needed.

## ADR-005: Storage Adapter Pattern (Local First)

- **Decision**: Store files locally under `storage/uploads/` outside `apps/web/public/` behind `StorageAdapter`, with metadata in PostgreSQL.
- **Rationale**: Supports secure local development and seamless future migration to cloud object storage.

## ADR-006: Tailwind CSS v3 + Radix Primitives

- **Decision**: Use Tailwind CSS v3.4 with semantic HSL CSS variables and Radix UI primitives.
- **Rationale**: Proven stability with shadcn/ui component patterns and Next.js 15, clean light/dark/system theme switching.
