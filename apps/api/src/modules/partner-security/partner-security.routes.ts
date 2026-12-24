import { z } from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { hashToken } from '../../core/security/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import { resolvePartnerScope } from '../partner-dashboard/partner-dashboard.service.js';
import {
  changePartnerPassword,
  confirmPartner2FA,
  disablePartner2FA,
  getPartnerBackupCodesCount,
  getPartnerSecurityOverview,
  listPartnerLoginHistory,
  listPartnerSessions,
  logoutAllOtherPartnerSessions,
  logoutPartnerSession,
  regeneratePartnerBackupCodes,
  setupPartner2FA,
} from './partner-security.service.js';

const sessionIdParamSchema = z.object({ id: z.coerce.number().int().positive() });

const changePasswordSchema = z.object({
  current_password: z.string().min(1),
  new_password: z.string().min(6).max(128),
  confirm_password: z.string().min(6).max(128),
});

const confirm2FASchema = z.object({
  code: z.string().trim().regex(/^\d{6}$/, 'Enter a 6-digit code'),
});

const disable2FASchema = z.object({
  password: z.string().min(1),
  code: z.string().trim().min(6).max(20),
});

const regenBackupSchema = z.object({
  password: z.string().min(1),
});

const loginHistoryQuerySchema = z.object({
  status: z.string().trim().optional(),
  failure_reason: z.string().trim().optional(),
  ip_address: z.string().trim().optional(),
  date_from: z.string().trim().optional(),
  date_to: z.string().trim().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  sort_order: z.enum(['asc', 'desc']).default('desc'),
});

function extractCurrentTokenHash(request: FastifyRequest): string | null {
  const authHeader = request.headers.authorization;
  const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  const cookieToken =
    typeof request.cookies?.access_token === 'string' ? request.cookies.access_token : null;
  const token = bearer || cookieToken;
  return token ? hashToken(token) : null;
}

export async function partnerSecurityRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('partner')];

  app.get('/overview', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    return sendSuccess(reply, await getPartnerSecurityOverview(scope), 'Partner security overview retrieved');
  });

  app.post('/change-password', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const body = parseOrThrow(changePasswordSchema, request.body ?? {});
    const actorUserId = Number(request.authUser!.sub) || scope.id;
    return sendSuccess(
      reply,
      await changePartnerPassword(scope, actorUserId, extractCurrentTokenHash(request), body),
      'Password changed',
    );
  });

  app.post('/2fa/setup', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    return sendSuccess(reply, await setupPartner2FA(scope), '2FA setup initiated');
  });

  app.post('/2fa/confirm', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const body = parseOrThrow(confirm2FASchema, request.body ?? {});
    const actorUserId = Number(request.authUser!.sub) || scope.id;
    return sendSuccess(reply, await confirmPartner2FA(scope, actorUserId, body.code), '2FA enabled');
  });

  app.post('/2fa/disable', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const body = parseOrThrow(disable2FASchema, request.body ?? {});
    const actorUserId = Number(request.authUser!.sub) || scope.id;
    return sendSuccess(reply, await disablePartner2FA(scope, actorUserId, body), '2FA disabled');
  });

  app.post('/2fa/regenerate-backup-codes', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const body = parseOrThrow(regenBackupSchema, request.body ?? {});
    const actorUserId = Number(request.authUser!.sub) || scope.id;
    return sendSuccess(
      reply,
      await regeneratePartnerBackupCodes(scope, actorUserId, body.password),
      'Backup codes regenerated',
    );
  });

  app.get('/backup-codes/count', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    return sendSuccess(reply, await getPartnerBackupCodesCount(scope), 'Backup codes count retrieved');
  });

  app.get('/sessions', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    return sendSuccess(
      reply,
      await listPartnerSessions(scope, extractCurrentTokenHash(request)),
      'Active sessions retrieved',
    );
  });

  app.post('/sessions/:id/logout', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const { id } = parseOrThrow(sessionIdParamSchema, request.params);
    const actorUserId = Number(request.authUser!.sub) || scope.id;
    return sendSuccess(
      reply,
      await logoutPartnerSession(scope, actorUserId, id, extractCurrentTokenHash(request)),
      'Session logged out',
    );
  });

  app.post('/sessions/logout-all', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const actorUserId = Number(request.authUser!.sub) || scope.id;
    return sendSuccess(
      reply,
      await logoutAllOtherPartnerSessions(scope, actorUserId, extractCurrentTokenHash(request)),
      'All other sessions logged out',
    );
  });

  app.get('/login-history', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const q = parseOrThrow(loginHistoryQuerySchema, request.query ?? {});
    return sendSuccess(reply, await listPartnerLoginHistory(scope, q), 'Login history retrieved');
  });
}
