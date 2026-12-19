import { db } from '../database/index.js';
import { logger } from '../logger/index.js';

export interface AuditLogInput {
  actorId?: string | null;
  actorEmail?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
  metadata?: Record<string, unknown>;
}

/**
 * Records an audit log entry. Failures are logged but do not break the caller flow.
 */
export async function recordAuditLog(input: AuditLogInput): Promise<void> {
  try {
    await db('audit_logs').insert({
      actor_id: input.actorId ?? null,
      actor_email: input.actorEmail ?? null,
      action: input.action,
      resource_type: input.resourceType,
      resource_id: input.resourceId ?? null,
      ip_address: input.ipAddress ?? null,
      user_agent: input.userAgent ?? null,
      request_id: input.requestId ?? null,
      metadata: input.metadata ?? {},
    });
  } catch (error) {
    logger.error({ err: error, action: input.action }, 'Failed to write audit log');
  }
}
