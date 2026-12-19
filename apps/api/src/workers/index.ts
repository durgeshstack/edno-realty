import os from 'node:os';
import { env } from '../config/env.js';
import { closeDatabase } from '../core/database/index.js';
import { logger } from '../core/logger/index.js';
import { claimNextJobs, processJob, recoverStaleJobs } from '../core/queue/index.js';
import { registerAllJobProcessors, startCronJobs } from '../jobs/index.js';

const workerId = `${os.hostname()}-${process.pid}`;
let isShuttingDown = false;
let pollTimer: NodeJS.Timeout | null = null;

async function pollLoop(): Promise<void> {
  if (isShuttingDown) return;

  try {
    const jobs = await claimNextJobs(workerId, env.WORKER_CONCURRENCY);
    if (jobs.length > 0) {
      await Promise.allSettled(jobs.map((job) => processJob(job)));
    }
  } catch (error) {
    logger.error({ err: error, workerId }, 'Worker poll cycle failed');
  }

  if (!isShuttingDown) {
    pollTimer = setTimeout(pollLoop, env.WORKER_POLL_INTERVAL_MS);
  }
}

async function startWorker(): Promise<void> {
  registerAllJobProcessors();
  await recoverStaleJobs(env.WORKER_LOCK_TIMEOUT_MS);
  const cronTasks = startCronJobs();

  logger.info(
    { workerId, concurrency: env.WORKER_CONCURRENCY, pollIntervalMs: env.WORKER_POLL_INTERVAL_MS },
    'Background job worker started',
  );

  const shutdown = async (signal: string) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    logger.info({ signal, workerId }, 'Shutting down worker gracefully...');

    if (pollTimer) clearTimeout(pollTimer);
    for (const task of cronTasks) {
      task.stop();
    }

    await closeDatabase();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await pollLoop();
}

void startWorker();
