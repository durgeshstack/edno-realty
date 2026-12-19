import knex, { type Knex } from 'knex';
import { env } from '../../config/env.js';
import { logger } from '../logger/index.js';

export const db: Knex = knex({
  client: 'pg',
  connection: {
    host: env.DB_HOST,
    port: env.DB_PORT,
    database: env.DB_NAME,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    ssl: env.DB_SSL ? { rejectUnauthorized: true } : false,
  },
  pool: {
    min: env.DB_POOL_MIN,
    max: env.DB_POOL_MAX,
  },
  acquireConnectionTimeout: 10000,
});

export async function checkDatabaseHealth(): Promise<{
  ok: boolean;
  latencyMs: number;
  error?: string;
}> {
  const start = Date.now();
  try {
    await db.raw('SELECT 1');
    return { ok: true, latencyMs: Date.now() - start };
  } catch (error) {
    logger.error({ err: error }, 'Database health check failed');
    return {
      ok: false,
      latencyMs: Date.now() - start,
      error: error instanceof Error ? error.message : 'Unknown database error',
    };
  }
}

export async function closeDatabase(): Promise<void> {
  await db.destroy();
  logger.info('PostgreSQL connection pool closed');
}
