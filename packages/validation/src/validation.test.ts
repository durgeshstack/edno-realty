import { describe, expect, it } from 'vitest';
import { listQuerySchema, passwordSchema, registerSchema } from './index.js';

describe('validation schemas', () => {
  it('listQuerySchema applies sensible defaults and coerces numbers', () => {
    const parsed = listQuerySchema.parse({ page: '2', limit: '50', search: '  villa ' });
    expect(parsed).toEqual({
      page: 2,
      limit: 50,
      sortOrder: 'desc',
      search: 'villa',
    });
  });

  it('passwordSchema enforces complexity rules', () => {
    expect(passwordSchema.safeParse('weak').success).toBe(false);
    expect(passwordSchema.safeParse('abc123').success).toBe(false);
    expect(passwordSchema.safeParse('abc1@a').success).toBe(true);
    expect(passwordSchema.safeParse('StrongPass1!').success).toBe(true);
  });

  it('registerSchema normalizes email', () => {
    const result = registerSchema.parse({
      email: '  USER@Example.COM ',
      password: 'password123!',
      firstName: 'Ada',
      lastName: 'Lovelace',
    });
    expect(result.email).toBe('user@example.com');
  });
});
