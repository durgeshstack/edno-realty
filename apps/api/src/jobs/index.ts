import cron from 'node-cron';
import { env } from '../config/env.js';
import { logger } from '../core/logger/index.js';
import { recoverStaleJobs } from '../core/queue/index.js';
import { registerEmailJobProcessor } from './email.job.js';
import { registerNotificationJobProcessor } from './notification.job.js';

export function registerAllJobProcessors(): void {
  registerEmailJobProcessor();
  registerNotificationJobProcessor();
}

export function startCronJobs(): cron.ScheduledTask[] {
  if (!env.WORKER_CRON_ENABLED) {
    logger.info('Cron jobs are disabled via WORKER_CRON_ENABLED');
    return [];
  }

  const tasks: cron.ScheduledTask[] = [];

  // Recover stale locked jobs every 5 minutes
  tasks.push(
    cron.schedule('*/5 * * * *', async () => {
      try {
        await recoverStaleJobs(env.WORKER_LOCK_TIMEOUT_MS);
      } catch (error) {
        logger.error({ err: error }, 'Cron task recoverStaleJobs failed');
      }
    }),
  );

  logger.info({ count: tasks.length }, 'Scheduled cron tasks started');
  return tasks;
}
