import { db, withTransaction } from '../database/index.js';
import { logger } from '../logger/index.js';

export type JobStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled';

export interface JobRecord<TPayload = Record<string, unknown>> {
  id: string;
  job_type: string;
  payload: TPayload;
  status: JobStatus;
  priority: number;
  attempts: number;
  max_attempts: number;
  scheduled_at: Date;
  started_at: Date | null;
  completed_at: Date | null;
  failed_at: Date | null;
  last_error: string | null;
  locked_at: Date | null;
  locked_by: string | null;
  created_at: Date;
  updated_at: Date;
}

export type JobProcessor<TPayload = Record<string, unknown>> = (
  payload: TPayload,
  job: JobRecord<TPayload>,
) => Promise<void>;

const processorRegistry = new Map<string, JobProcessor<Record<string, unknown>>>();

export function registerJobProcessor<TPayload extends Record<string, unknown>>(
  jobType: string,
  processor: JobProcessor<TPayload>,
): void {
  processorRegistry.set(jobType, processor as JobProcessor<Record<string, unknown>>);
  logger.debug({ jobType }, 'Registered job processor');
}

export function getJobProcessor(
  jobType: string,
): JobProcessor<Record<string, unknown>> | undefined {
  return processorRegistry.get(jobType);
}

export interface EnqueueJobOptions {
  priority?: number;
  maxAttempts?: number;
  scheduledAt?: Date;
}

export async function enqueueJob<TPayload extends Record<string, unknown>>(
  jobType: string,
  payload: TPayload,
  options: EnqueueJobOptions = {},
): Promise<JobRecord<TPayload>> {
  const [job] = await db('jobs')
    .insert({
      job_type: jobType,
      payload,
      status: 'pending',
      priority: options.priority ?? 0,
      max_attempts: options.maxAttempts ?? 3,
      scheduled_at: options.scheduledAt ?? new Date(),
    })
    .returning('*');

  logger.info({ jobId: job.id, jobType }, 'Enqueued background job');
  return job as JobRecord<TPayload>;
}

export async function scheduleJob<TPayload extends Record<string, unknown>>(
  jobType: string,
  payload: TPayload,
  runAt: Date,
  options: Omit<EnqueueJobOptions, 'scheduledAt'> = {},
): Promise<JobRecord<TPayload>> {
  return enqueueJob(jobType, payload, { ...options, scheduledAt: runAt });
}

/**
 * Computes exponential backoff delay in milliseconds (capped at 1 hour).
 */
export function calculateBackoffMs(attempts: number, baseMs = 5000): number {
  const delay = baseMs * Math.pow(2, Math.max(0, attempts - 1));
  return Math.min(delay, 3_600_000);
}

/**
 * Safely claims up to `batchSize` ready jobs using PostgreSQL `FOR UPDATE SKIP LOCKED`.
 */
export async function claimNextJobs(workerId: string, batchSize = 1): Promise<JobRecord[]> {
  return withTransaction(async (trx) => {
    const result = await trx.raw<{ rows: JobRecord[] }>(
      `
      WITH claimed AS (
        SELECT id
        FROM jobs
        WHERE status = 'pending'
          AND scheduled_at <= NOW()
        ORDER BY priority DESC, scheduled_at ASC
        FOR UPDATE SKIP LOCKED
        LIMIT ?
      )
      UPDATE jobs
      SET status = 'processing',
          attempts = attempts + 1,
          started_at = COALESCE(started_at, NOW()),
          locked_at = NOW(),
          locked_by = ?,
          updated_at = NOW()
      FROM claimed
      WHERE jobs.id = claimed.id
      RETURNING jobs.*
      `,
      [batchSize, workerId],
    );

    return result.rows ?? [];
  });
}

export async function processJob(job: JobRecord): Promise<void> {
  const processor = getJobProcessor(job.job_type);
  if (!processor) {
    const errorMsg = `No processor registered for job type: ${job.job_type}`;
    logger.error({ jobId: job.id, jobType: job.job_type }, errorMsg);
    await db('jobs').where({ id: job.id }).update({
      status: 'failed',
      failed_at: new Date(),
      last_error: errorMsg,
      locked_at: null,
      locked_by: null,
      updated_at: new Date(),
    });
    return;
  }

  try {
    await processor(job.payload, job);
    await db('jobs').where({ id: job.id }).update({
      status: 'completed',
      completed_at: new Date(),
      locked_at: null,
      locked_by: null,
      updated_at: new Date(),
    });
    logger.info({ jobId: job.id, jobType: job.job_type }, 'Job completed');
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const shouldRetry = job.attempts < job.max_attempts;

    if (shouldRetry) {
      const nextRunAt = new Date(Date.now() + calculateBackoffMs(job.attempts));
      await db('jobs').where({ id: job.id }).update({
        status: 'pending',
        scheduled_at: nextRunAt,
        last_error: message,
        locked_at: null,
        locked_by: null,
        updated_at: new Date(),
      });
      logger.warn(
        { jobId: job.id, jobType: job.job_type, attempts: job.attempts, nextRunAt, err: error },
        'Job failed; scheduled for retry with exponential backoff',
      );
    } else {
      await db('jobs').where({ id: job.id }).update({
        status: 'failed',
        failed_at: new Date(),
        last_error: message,
        locked_at: null,
        locked_by: null,
        updated_at: new Date(),
      });
      logger.error(
        { jobId: job.id, jobType: job.job_type, attempts: job.attempts, err: error },
        'Job permanently failed after max attempts',
      );
    }
  }
}

export async function retryJob(jobId: string): Promise<JobRecord | null> {
  const [updated] = await db('jobs')
    .where({ id: jobId })
    .whereIn('status', ['failed', 'cancelled'])
    .update({
      status: 'pending',
      scheduled_at: new Date(),
      failed_at: null,
      locked_at: null,
      locked_by: null,
      updated_at: new Date(),
    })
    .returning('*');

  return (updated as JobRecord | undefined) ?? null;
}

export async function cancelJob(jobId: string): Promise<JobRecord | null> {
  const [updated] = await db('jobs')
    .where({ id: jobId })
    .whereIn('status', ['pending', 'failed'])
    .update({
      status: 'cancelled',
      locked_at: null,
      locked_by: null,
      updated_at: new Date(),
    })
    .returning('*');

  return (updated as JobRecord | undefined) ?? null;
}

/**
 * Releases stale locks from crashed workers so pending jobs can be retried.
 */
export async function recoverStaleJobs(lockTimeoutMs: number): Promise<number> {
  const cutoff = new Date(Date.now() - lockTimeoutMs);
  const count = await db('jobs')
    .where({ status: 'processing' })
    .where('locked_at', '<', cutoff)
    .update({
      status: 'pending',
      locked_at: null,
      locked_by: null,
      last_error: 'Recovered from stale worker lock',
      updated_at: new Date(),
    });
  if (count > 0) {
    logger.warn({ count }, 'Recovered stale locked jobs');
  }
  return count;
}
