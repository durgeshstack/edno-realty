import { describe, expect, it } from 'vitest';
import { calculateBackoffMs } from './index.js';

describe('queue backoff calculation', () => {
  it('applies exponential backoff starting at base delay', () => {
    expect(calculateBackoffMs(1, 5000)).toBe(5000);
    expect(calculateBackoffMs(2, 5000)).toBe(10000);
    expect(calculateBackoffMs(3, 5000)).toBe(20000);
  });

  it('caps backoff at one hour', () => {
    expect(calculateBackoffMs(20, 5000)).toBe(3_600_000);
  });
});
