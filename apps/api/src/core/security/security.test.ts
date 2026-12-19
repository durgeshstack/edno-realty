import { describe, expect, it } from 'vitest';
import {
  generateOpaqueToken,
  hashPassword,
  hashToken,
  signAccessToken,
  verifyAccessToken,
  verifyPassword,
} from './index.js';

describe('security utilities', () => {
  it('hashes and verifies passwords correctly', async () => {
    const hash = await hashPassword('StrongPass123!');
    expect(hash).toContain(':');
    expect(await verifyPassword('StrongPass123!', hash)).toBe(true);
    expect(await verifyPassword('WrongPass123!', hash)).toBe(false);
  });

  it('signs and verifies access JWTs', async () => {
    const token = await signAccessToken({
      sub: '00000000-0000-0000-0000-000000000001',
      email: 'test@example.com',
      role: 'admin',
      permissions: ['audit:read'],
    });
    const decoded = await verifyAccessToken(token);
    expect(decoded.sub).toBe('00000000-0000-0000-0000-000000000001');
    expect(decoded.role).toBe('admin');
    expect(decoded.permissions).toEqual(['audit:read']);
  });

  it('generates opaque tokens and deterministic SHA-256 hashes', () => {
    const raw = generateOpaqueToken(16);
    expect(raw).toHaveLength(32);
    expect(hashToken(raw)).toHaveLength(64);
    expect(hashToken(raw)).toBe(hashToken(raw));
  });
});
