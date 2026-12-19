import { describe, expect, it } from 'vitest';
import { buildPaginationMeta, formatFullName, getInitials, omitUndefined } from './index.js';

describe('shared utils', () => {
  it('buildPaginationMeta computes accurate pagination fields', () => {
    expect(buildPaginationMeta(2, 10, 35)).toEqual({
      page: 2,
      limit: 10,
      total: 35,
      totalPages: 4,
      hasNextPage: true,
      hasPrevPage: true,
    });
  });

  it('formatFullName joins non-empty name segments', () => {
    expect(formatFullName('Ada', 'Lovelace')).toBe('Ada Lovelace');
    expect(formatFullName('Ada', null)).toBe('Ada');
  });

  it('getInitials extracts up to two initials', () => {
    expect(getInitials('Ada Lovelace')).toBe('AL');
    expect(getInitials('Admin')).toBe('AD');
    expect(getInitials('')).toBe('?');
  });

  it('omitUndefined strips undefined properties only', () => {
    expect(omitUndefined({ a: 1, b: undefined, c: null, d: '' })).toEqual({
      a: 1,
      c: null,
      d: '',
    });
  });
});
