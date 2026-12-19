import { buildApp } from './app.js';
import { env } from './config/env.js';
import { closeDatabase } from './core/database/index.js';
import { logger } from './core/logger/index.js';
import { closeRedis } from './core/redis/index.js';

async function start(): Promise<void> {
  const app = await buildApp();

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Shutting down API server gracefully...');
    try {
      await app.close();
      await Promise.allSettled([closeDatabase(), closeRedis()]);
      process.exit(0);
    } catch (error) {
      logger.error({ err: error }, 'Error during shutdown');
      process.exit(1);
    }
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  try {
    await app.listen({ host: env.API_HOST, port: env.API_PORT });
    logger.info(
      { host: env.API_HOST, port: env.API_PORT, prefix: env.API_PREFIX },
      'API server listening',
    );
  } catch (error) {
    logger.fatal({ err: error }, 'Failed to start API server');
    process.exit(1);
  }
}

void start();
