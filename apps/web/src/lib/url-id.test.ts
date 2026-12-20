import { describe, expect, it } from 'vitest';
import { decodeRouteId, encodeRouteId } from './url-id';

describe('url-id hex route obfuscation', () => {
  it('encodes numeric IDs to 10-char lowercase hex and decodes back accurately', () => {
    for (const id of [0, 1, 2, 10, 123, 456, 99999, 12345678]) {
      const token = encodeRouteId(id);
      expect(token).toMatch(/^[0-9a-f]{10}$/);
      expect(token).not.toBe(String(id));
      expect(decodeRouteId(token)).toBe(id);
    }
  });

  it('produces visually distinct hex tokens for sequential IDs', () => {
    const t1 = encodeRouteId(1);
    const t2 = encodeRouteId(2);
    const t3 = encodeRouteId(3);
    expect(t1).not.toBe(t2);
    expect(t2).not.toBe(t3);
  });

  it('rejects raw numeric IDs and tampered tokens', () => {
    expect(decodeRouteId('1')).toBeNull();
    expect(decodeRouteId('123')).toBeNull();
    expect(decodeRouteId('invalid-hex')).toBeNull();

    const valid = encodeRouteId(42);
    const tampered = `${valid.slice(0, 9)}${valid[9] === '0' ? '1' : '0'}`;
    expect(decodeRouteId(tampered)).toBeNull();
  });
});
