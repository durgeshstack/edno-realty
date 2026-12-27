import { Redis } from 'ioredis';
import { env } from '../../config/env.js';
import { logger } from '../logger/index.js';

export const REDIS_TTL = {
  SHORT: 60, // 1 minute
  MEDIUM: 300, // 5 minutes
  LONG: 3600, // 1 hour
  DAY: 86400, // 24 hours
} as const;

let redisInstance: Redis | null = null;

export function getRedisClient(): Redis {
  if (redisInstance) return redisInstance;

  redisInstance = new Redis({
    host: env.REDIS_HOST,
    port: env.REDIS_PORT,
    username: env.REDIS_USERNAME || "default",
    password: env.REDIS_PASSWORD || undefined,
    db: env.REDIS_DB,
    tls: {},
    keyPrefix: env.REDIS_KEY_PREFIX,
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    connectTimeout: 1000,
    commandTimeout: 500,
    enableReadyCheck: true,
    enableOfflineQueue: false,
    retryStrategy(times) {
      if (times > 5) return null;
      return Math.min(times * 200, 2000);
    },
  });

  redisInstance.on('error', (err) => {
    logger.warn({ err }, 'Redis client error');
  });

  redisInstance.on('connect', () => {
    logger.info('Redis client connected');
  });

  return redisInstance;
}

export function buildCacheKey(...parts: Array<string | number>): string {
  return parts
    .map((p) => String(p).trim())
    .filter(Boolean)
    .join(':');
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  try {
    const client = getRedisClient();
    if (client.status !== 'ready') return null;
    const raw = await client.get(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function cacheSet(
  key: string,
  value: unknown,
  ttlSeconds: number = REDIS_TTL.MEDIUM,
): Promise<void> {
  try {
    const client = getRedisClient();
    if (client.status !== 'ready') return;
    const serialized = JSON.stringify(value);
    await client.set(key, serialized, 'EX', ttlSeconds);
  } catch {
    // Non-fatal cache write failure
  }
}

export async function cacheDelete(key: string): Promise<void> {
  try {
    const client = getRedisClient();
    if (client.status !== 'ready') return;
    await client.del(key);
  } catch {
    // Non-fatal cache delete failure
  }
}

export async function cacheInvalidatePattern(pattern: string): Promise<number> {
  try {
    const client = getRedisClient();
    if (client.status !== 'ready') return 0;
    const fullPattern = `${env.REDIS_KEY_PREFIX}${pattern}`;
    let cursor = '0';
    let deleted = 0;

    do {
      const [nextCursor, keys] = await client.scan(cursor, 'MATCH', fullPattern, 'COUNT', 100);
      cursor = nextCursor;
      if (keys.length > 0) {
        const strippedKeys = keys.map((k) =>
          env.REDIS_KEY_PREFIX && k.startsWith(env.REDIS_KEY_PREFIX)
            ? k.slice(env.REDIS_KEY_PREFIX.length)
            : k,
        );
        deleted += await client.del(...strippedKeys);
      }
    } while (cursor !== '0');

    return deleted;
  } catch {
    return 0;
  }
}

export async function checkRedisHealth(): Promise<{
  ok: boolean;
  latencyMs: number;
  error?: string;
}> {
  const start = Date.now();
  try {
    const client = getRedisClient();
    if (client.status === 'wait') {
      await client.connect();
    }
    const pong = await client.ping();
    return { ok: pong === 'PONG', latencyMs: Date.now() - start };
  } catch (error) {
    logger.warn({ err: error }, 'Redis health check failed');
    return {
      ok: false,
      latencyMs: Date.now() - start,
      error: error instanceof Error ? error.message : 'Unknown Redis error',
    };
  }
}

export async function closeRedis(): Promise<void> {
  if (redisInstance) {
    await redisInstance.quit().catch(() => redisInstance?.disconnect());
    redisInstance = null;
    logger.info('Redis connection closed');
  }
}
