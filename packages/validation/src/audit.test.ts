import { describe, expect, it } from 'vitest';
import {
  auditExportQuerySchema,
  auditLogQuerySchema,
  loginHistoryQuerySchema,
} from './audit.js';

describe('Audit Logs Zod schemas', () => {
  it('defaults audit pagination to 50/page desc and enforces excel-only export', () => {
    const parsed = auditLogQuerySchema.safeParse({ impersonation_only: 'true' });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.limit).toBe(50);
      expect(parsed.data.sort_order).toBe('desc');
      expect(parsed.data.impersonation_only).toBe(true);
    }

    expect(auditExportQuerySchema.safeParse({ format: 'excel' }).success).toBe(true);
    expect(auditExportQuerySchema.safeParse({ format: 'pdf' }).success).toBe(false);
    expect(loginHistoryQuerySchema.safeParse({ status: 'failed' }).success).toBe(true);
  });
});
