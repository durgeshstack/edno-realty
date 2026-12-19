# Backend Architecture

Located in `apps/api/src/`.

- **Framework**: Fastify 5 with strict TypeScript and Pino structured logging.
- **Module Pattern**: Every module follows `Routes → Controller → Service → Repository → Database`.
- **Core Services**:
  - `core/database/`: Knex pool, `withTransaction`, `paginationHelper`, `queryFilterHelper`, `sortingHelper`.
  - `core/redis/`: `ioredis` singleton, cache helpers, TTL constants, pattern invalidation.
  - `core/queue/`: PostgreSQL `jobs` table queue using `FOR UPDATE SKIP LOCKED`.
  - `core/storage/`: `StorageAdapter` interface + `LocalStorageAdapter` + PostgreSQL metadata table `files`.
  - `core/email/`: Resend integration with HTML/text templates, `email_logs` table, and queue-backed delivery.
  - `core/security/`: `node:crypto` scrypt password hashing, SHA-256 token hashing, `jose` JWT signing/verification.
  - `core/audit/`: Audit event logger writing to `audit_logs`.
  - `core/errors/`: Typed `AppError` hierarchy handled globally in `plugins/error-handler.ts`.
- **Reference Module**: `modules/auth/` (register, login, refresh rotation, logout, me).
