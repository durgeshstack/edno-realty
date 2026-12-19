# Queue Architecture

Background jobs run on PostgreSQL without external brokers (no BullMQ, RabbitMQ, or Kafka).

## Table: `jobs`

Tracks `job_type`, `payload` (JSONB), `status` (`pending | processing | completed | failed | cancelled`), `priority`, `attempts`, `max_attempts`, `scheduled_at`, `started_at`, `completed_at`, `failed_at`, `last_error`, `locked_at`, `locked_by`, and timestamps.

## Safe Claiming & Retries

- Workers claim batches inside a transaction using `FOR UPDATE SKIP LOCKED`.
- Failures retry with exponential backoff (`calculateBackoffMs`, capped at 1 hour) until `attempts >= max_attempts`.
- `recoverStaleJobs()` reclaims jobs left in `processing` past `WORKER_LOCK_TIMEOUT_MS`.
- Recurring tasks run via `node-cron` in `apps/api/src/jobs/index.ts`.
