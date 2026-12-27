import { describe, expect, it, vi } from 'vitest';
import { buildCacheKey, cacheDelete, cacheGet, cacheInvalidatePattern, cacheSet } from './index.js';

describe('Redis core helpers', () => {
  it('builds normalized cache keys skipping empty parts', () => {
    expect(buildCacheKey('prefix', ' ', 42, 'detail')).toBe('prefix:42:detail');
    expect(buildCacheKey('', '   ')).toBe('');
  });

  it('fails fast without throwing when Redis client is not ready', async () => {
    const start = Date.now();
    await expect(cacheGet('missing:key')).resolves.toBeNull();
    await expect(cacheSet('missing:key', { ok: true }, 60)).resolves.toBeUndefined();
    await expect(cacheDelete('missing:key')).resolves.toBeUndefined();
    await expect(cacheInvalidatePattern('missing:*')).resolves.toBe(0);
    // Must never hang on connect/command timeouts when not ready.
    expect(Date.now() - start).toBeLessThan(100);
    vi.restoreAllMocks();
  });
});
