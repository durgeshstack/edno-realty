import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });

const booleanString = z
  .enum(['true', 'false', '1', '0'])
  .default('false')
  .transform((val) => val === 'true' || val === '1');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_NAME: z.string().default('Real Estate Platform'),

  API_HOST: z.string().default('0.0.0.0'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  API_PREFIX: z.string().default('/api/v1'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),

  // Security / Auth
  JWT_ACCESS_SECRET: z.string().min(16).default('dev-access-secret-change-in-production-32'),
  JWT_REFRESH_SECRET: z.string().min(16).default('dev-refresh-secret-change-in-production-32'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  COOKIE_SECRET: z.string().min(16).default('dev-cookie-secret-change-in-production-32'),
  SETTINGS_ENCRYPTION_KEY: z.string().min(32).default('dev-settings-encryption-key-32-chars!!'),
  COOKIE_SECURE: booleanString,

  // PostgreSQL
  DB_HOST: z.string().default('localhost'),
  DB_PORT: z.coerce.number().int().default(5432),
  DB_NAME: z.string().default('real_estate_dev'),
  DB_USER: z.string().default('postgres'),
  DB_PASSWORD: z.string().default('postgres'),
  DB_POOL_MIN: z.coerce.number().int().min(0).default(2),
  DB_POOL_MAX: z.coerce.number().int().min(1).default(10),
  DB_SSL: booleanString,

  // Redis
  REDIS_HOST: z.string().default('localhost'),
  REDIS_PORT: z.coerce.number().int().default(6379),
  REDIS_PASSWORD: z.string().optional().default(''),
  REDIS_DB: z.coerce.number().int().min(0).default(0),
  REDIS_KEY_PREFIX: z.string().default('re:'),
  REDIS_USERNAME: z.string().default('default'),

  // Storage
  STORAGE_DRIVER: z.enum(['local', 's3', 'other']).default('local'),
  STORAGE_LOCAL_PATH: z.string().default('../../storage/uploads'),
  STORAGE_MAX_FILE_SIZE_MB: z.coerce.number().positive().default(10),
  STORAGE_S3_BUCKET: z.string().default('assets'),
  AWS_ENDPOINT_URL_S3: z.string().optional().default(''),
  AWS_ACCESS_KEY_ID: z.string().optional().default(''),
  AWS_SECRET_ACCESS_KEY: z.string().optional().default(''),
  AWS_REGION: z.string().default('us-east-1'),

  // Queue Worker
  WORKER_POLL_INTERVAL_MS: z.coerce.number().int().min(100).default(2000),
  WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(50).default(5),
  WORKER_LOCK_TIMEOUT_MS: z.coerce.number().int().min(10000).default(300000),
  WORKER_CRON_ENABLED: z
    .enum(['true', 'false', '1', '0'])
    .default('true')
    .transform((val) => val === 'true' || val === '1'),

  // Email (Resend)
  RESEND_API_KEY: z.string().optional().default(''),
  EMAIL_FROM: z.string().email().default('noreply@example.com'),
  EMAIL_FROM_NAME: z.string().default('Real Estate Platform'),

  // Rate limiting
  RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(100),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(60000),

  // Google Maps (Backend Only)
  GOOGLE_MAPS_API_KEY: z.string().optional().default(''),

  // Ola Maps (Backend Only — fallback)
  OLA_MAP_CLIENT_SECRET: z.string().optional().default(''),
  OLA_MAP_CLIENT_ID: z.string().optional().default(''),
  OLA_MAP_API_KEY: z.string().optional().default(''),

  // Cloudflare Workers AI (Backend Only — festival poster generation)
  CLOUDFARE_API_KEY: z.string().optional().default(''),
  CLOUDFLARE_API_KEY: z.string().optional().default(''),
  CLOUDFLARE_ACCOUNT_ID: z.string().optional().default(''),

  // Currents News API (Backend Only — /news page)
  NEWS_API_KEY: z.string().optional().default(''),

  // WhatsApp (Optional — logs and skips gracefully when unset)
  WHATSAPP_API_URL: z.string().optional().default(''),
  WHATSAPP_API_TOKEN: z.string().optional().default(''),
  WHATSAPP_FROM_NUMBER: z.string().optional().default(''),
});

export type EnvConfig = z.infer<typeof envSchema>;

function loadEnv(): EnvConfig {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
    throw new Error('Environment validation failed. Check your .env file.');
  }
  const config = parsed.data;
  if (config.NODE_ENV === 'production') {
    const insecureDefaults: Array<[string, string]> = [
      ['JWT_ACCESS_SECRET', 'dev-access-secret-change-in-production-32'],
      ['JWT_REFRESH_SECRET', 'dev-refresh-secret-change-in-production-32'],
      ['COOKIE_SECRET', 'dev-cookie-secret-change-in-production-32'],
      ['SETTINGS_ENCRYPTION_KEY', 'dev-settings-encryption-key-32-chars!!'],
    ];
    for (const [key, defaultValue] of insecureDefaults) {
      if (config[key as keyof EnvConfig] === defaultValue) {
        throw new Error(`Security error: ${key} must be explicitly configured in production.`);
      }
    }
    if (!config.COOKIE_SECURE) {
      console.warn('Warning: COOKIE_SECURE is false in production. Set COOKIE_SECURE=true behind HTTPS.');
    }
  }
  return config;
}

export const env = loadEnv();
export const isProduction = env.NODE_ENV === 'production';
export const isDevelopment = env.NODE_ENV === 'development';
export const isTest = env.NODE_ENV === 'test';
