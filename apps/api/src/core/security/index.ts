import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { SignJWT, jwtVerify } from 'jose';
import { env } from '../../config/env.js';
import { UnauthorizedError } from '../errors/index.js';
import { ERROR_CODES } from '@real-estate/shared';

const scryptAsync = promisify(crypto.scrypt);
const KEY_LENGTH = 64;

/**
 * Hashes a plaintext password using Node.js built-in scrypt with a random salt.
 * Output format: `salt:derivedKey` (hex encoded).
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = (await scryptAsync(password, salt, KEY_LENGTH)) as Buffer;
  return `${salt}:${derivedKey.toString('hex')}`;
}

/**
 * Verifies a plaintext password against a stored `salt:derivedKey` hash in constant time.
 */
export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derivedKey = (await scryptAsync(password, salt, KEY_LENGTH)) as Buffer;
  const storedKey = Buffer.from(keyHex, 'hex');
  if (derivedKey.length !== storedKey.length) return false;
  return crypto.timingSafeEqual(derivedKey, storedKey);
}

/**
 * Generates a cryptographically secure random opaque token (e.g. for email verification/reset).
 */
export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

/**
 * Produces a SHA-256 hex digest for storing opaque tokens safely in the database.
 */
export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export interface JwtPayload {
  sub: string;
  email: string;
  role: string;
  permissions: string[];
  type: 'access' | 'refresh';
}

const accessSecret = new TextEncoder().encode(env.JWT_ACCESS_SECRET);
const refreshSecret = new TextEncoder().encode(env.JWT_REFRESH_SECRET);

export async function signAccessToken(payload: Omit<JwtPayload, 'type'>): Promise<string> {
  return new SignJWT({ ...payload, type: 'access' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(env.JWT_ACCESS_EXPIRES_IN)
    .sign(accessSecret);
}

export async function signRefreshToken(payload: Omit<JwtPayload, 'type'>): Promise<string> {
  return new SignJWT({ ...payload, type: 'refresh' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(env.JWT_REFRESH_EXPIRES_IN)
    .sign(refreshSecret);
}

export async function verifyAccessToken(token: string): Promise<JwtPayload> {
  try {
    const { payload } = await jwtVerify(token, accessSecret);
    if (payload.type !== 'access' || typeof payload.sub !== 'string') {
      throw new UnauthorizedError('Invalid access token', ERROR_CODES.TOKEN_INVALID);
    }
    return {
      sub: payload.sub,
      email: String(payload.email ?? ''),
      role: String(payload.role ?? ''),
      permissions: Array.isArray(payload.permissions) ? payload.permissions.map(String) : [],
      type: 'access',
    };
  } catch (err) {
    if (err instanceof UnauthorizedError) throw err;
    throw new UnauthorizedError('Access token expired or invalid', ERROR_CODES.TOKEN_EXPIRED);
  }
}

export async function verifyRefreshToken(token: string): Promise<JwtPayload> {
  try {
    const { payload } = await jwtVerify(token, refreshSecret);
    if (payload.type !== 'refresh' || typeof payload.sub !== 'string') {
      throw new UnauthorizedError('Invalid refresh token', ERROR_CODES.TOKEN_INVALID);
    }
    return {
      sub: payload.sub,
      email: String(payload.email ?? ''),
      role: String(payload.role ?? ''),
      permissions: Array.isArray(payload.permissions) ? payload.permissions.map(String) : [],
      type: 'refresh',
    };
  } catch (err) {
    if (err instanceof UnauthorizedError) throw err;
    throw new UnauthorizedError('Refresh token expired or invalid', ERROR_CODES.TOKEN_INVALID);
  }
}
