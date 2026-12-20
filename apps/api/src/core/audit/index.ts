import { db } from '../database/index.js';
import { logger } from '../logger/index.js';

export interface AuditLogInput {
  actorType?: string;
  actorId?: string | number | null;
  actorEmail?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | number | null;
  oldValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown> | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
  metadata?: Record<string, unknown>;
}

/**
 * Records an immutable audit log entry aligned with the BIGINT `audit_logs` schema.
 * Failures are logged and do not interrupt caller execution.
 */
export async function recordAuditLog(input: AuditLogInput): Promise<void> {
  try {
    const parsedUserId =
      input.actorId !== undefined && input.actorId !== null && /^\d+$/.test(String(input.actorId))
        ? Number(input.actorId)
        : null;
    const parsedEntityId =
      input.resourceId !== undefined &&
      input.resourceId !== null &&
      /^\d+$/.test(String(input.resourceId))
        ? Number(input.resourceId)
        : 0;

    await db('audit_logs').insert({
      user_type: input.actorType ?? 'user',
      user_id: parsedUserId,
      entity_type: input.resourceType,
      entity_id: parsedEntityId,
      action: input.action,
      old_value: input.oldValue ?? null,
      new_value:
        input.newValue ??
        (input.metadata || input.actorEmail || input.requestId
          ? {
              ...(input.metadata ?? {}),
              ...(input.actorEmail ? { actorEmail: input.actorEmail } : {}),
              ...(input.requestId ? { requestId: input.requestId } : {}),
            }
          : null),
      ip_address: input.ipAddress ?? null,
      user_agent: input.userAgent ?? null,
    });
  } catch (error) {
    logger.error({ err: error, action: input.action }, 'Failed to write audit log');
  }
}
