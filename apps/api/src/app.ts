import crypto from 'node:crypto';
import Fastify, { type FastifyInstance } from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import { HTTP_STATUS } from '@real-estate/shared';
import { env } from './config/env.js';
import { checkDatabaseHealth } from './core/database/index.js';
import { loggerOptions } from './core/logger/index.js';
import { checkRedisHealth } from './core/redis/index.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import errorHandlerPlugin from './plugins/error-handler.js';
import { sendSuccess } from './utils/response.js';

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: loggerOptions,
    genReqId: (req) => {
      const headerId = req.headers['x-request-id'];
      return typeof headerId === 'string' && headerId.trim()
        ? headerId.trim()
        : crypto.randomUUID();
    },
    trustProxy: true,
  });

  // Security headers
  await app.register(helmet, {
    contentSecurityPolicy: false,
  });

  // CORS
  const allowedOrigins = env.CORS_ORIGIN.split(',').map((origin) => origin.trim());
  await app.register(cors, {
    origin: allowedOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  // Cookies
  await app.register(cookie, {
    secret: env.COOKIE_SECRET,
  });

  // Rate limiting
  await app.register(rateLimit, {
    max: env.RATE_LIMIT_MAX,
    timeWindow: env.RATE_LIMIT_WINDOW_MS,
  });

  // Multipart uploads
  await app.register(multipart, {
    limits: {
      fileSize: env.STORAGE_MAX_FILE_SIZE_MB * 1024 * 1024,
    },
  });

  // Propagate request id in response headers
  app.addHook('onSend', async (request, reply) => {
    reply.header('x-request-id', request.id);
  });

  // Centralized error & 404 handling
  await app.register(errorHandlerPlugin);

  // Health endpoints
  app.get('/health', async (_request, reply) => {
    return sendSuccess(reply, { status: 'ok', uptime: process.uptime() }, 'Service is healthy');
  });

  app.get(`${env.API_PREFIX}/health`, async (_request, reply) => {
    const [database, redis] = await Promise.all([checkDatabaseHealth(), checkRedisHealth()]);
    const allHealthy = database.ok && redis.ok;
    return sendSuccess(
      reply,
      {
        status: allHealthy ? 'ok' : 'degraded',
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
        dependencies: {
          database,
          redis,
        },
      },
      allHealthy ? 'All dependencies healthy' : 'One or more dependencies degraded',
      allHealthy ? HTTP_STATUS.OK : HTTP_STATUS.SERVICE_UNAVAILABLE,
    );
  });

  // Foundation modules
  await app.register(authRoutes, { prefix: `${env.API_PREFIX}/auth` });

  return app;
}
