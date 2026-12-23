import crypto from 'node:crypto';
import { z } from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import {
  changeCityAdminPassword,
  confirmCityAdmin2FA,
  disableCityAdmin2FA,
  getCityAdminProfile,
  getCityAllSettings,
  getCityBusinessRules,
  getCityCategorySettings,
  getCityFeatureFlags,
  getCityInfo,
  getCityIntegrationsStatus,
  getCityNotificationTemplate,
  listCityAdminSessions,
  listCityNotificationTemplates,
  previewCityNotificationTemplate,
  resolveCitySettingsScope,
  revokeAllOtherCityAdminSessions,
  revokeCityAdminSession,
  setupCityAdmin2FA,
  updateCityAdminProfile,
} from './city-settings.service.js';

const idParamSchema = z.object({ id: z.coerce.number().int().positive() });
const categoryParamSchema = z.object({ category: z.string().trim().min(1) });

const templatesQuerySchema = z.object({
  search: z.string().trim().optional(),
  channel: z.string().trim().optional(),
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
});

const previewSchema = z.object({
  sample_data: z.record(z.string()).optional().default({}),
});

const updateProfileSchema = z.object({
  first_name: z.string().trim().min(1).max(100),
  last_name: z.string().trim().max(100).nullable().optional(),
});

const changePasswordSchema = z.object({
  current_password: z.string().min(1),
  new_password: z.string().min(8),
  confirm_password: z.string().min(8),
});

const confirm2faSchema = z.object({
  totp_code: z.string().trim().length(6),
});

const disable2faSchema = z.object({
  password: z.string().min(1),
  totp_code: z.string().trim().min(6).max(16),
});

function getCurrentTokenHash(request: FastifyRequest): string | null {
  const auth = request.headers.authorization;
  if (!auth?.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  if (!token) return null;
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function citySettingsRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('city_admin')];

  app.get('/settings', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveCitySettingsScope(Number(request.authUser!.sub));
    return sendSuccess(reply, await getCityAllSettings(scope), 'City settings retrieved');
  });

  app.get('/settings/company', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveCitySettingsScope(Number(request.authUser!.sub));
    return sendSuccess(reply, await getCityCategorySettings('company', scope), 'Company settings retrieved');
  });

  app.get('/settings/tax', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveCitySettingsScope(Number(request.authUser!.sub));
    return sendSuccess(reply, await getCityCategorySettings('tax', scope), 'Tax settings retrieved');
  });

  app.get('/settings/business-rules', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    await resolveCitySettingsScope(Number(request.authUser!.sub));
    return sendSuccess(reply, await getCityBusinessRules(), 'Business rules retrieved');
  });

  app.get('/settings/numbering', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveCitySettingsScope(Number(request.authUser!.sub));
    return sendSuccess(reply, await getCityCategorySettings('numbering', scope), 'Numbering settings retrieved');
  });

  app.get('/settings/integrations-status', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    await resolveCitySettingsScope(Number(request.authUser!.sub));
    return sendSuccess(reply, await getCityIntegrationsStatus(), 'Integration status retrieved');
  });

  app.get('/settings/features', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    await resolveCitySettingsScope(Number(request.authUser!.sub));
    return sendSuccess(reply, await getCityFeatureFlags(), 'Feature flags retrieved');
  });

  app.get('/settings/:category', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveCitySettingsScope(Number(request.authUser!.sub));
    const { category } = parseOrThrow(categoryParamSchema, request.params);
    return sendSuccess(reply, await getCityCategorySettings(category, scope), 'Category settings retrieved');
  });

  app.get('/notification-templates', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    await resolveCitySettingsScope(Number(request.authUser!.sub));
    const query = parseOrThrow(templatesQuerySchema, request.query ?? {});
    return sendSuccess(reply, await listCityNotificationTemplates(query), 'Notification templates retrieved');
  });

  app.get('/notification-templates/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    await resolveCitySettingsScope(Number(request.authUser!.sub));
    const { id } = parseOrThrow(idParamSchema, request.params);
    return sendSuccess(reply, await getCityNotificationTemplate(id), 'Notification template retrieved');
  });

  app.post('/notification-templates/:id/preview', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    await resolveCitySettingsScope(Number(request.authUser!.sub));
    const { id } = parseOrThrow(idParamSchema, request.params);
    const body = parseOrThrow(previewSchema, request.body ?? {});
    return sendSuccess(reply, await previewCityNotificationTemplate(id, body.sample_data), 'Template preview rendered');
  });

  app.get('/info', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveCitySettingsScope(Number(request.authUser!.sub));
    return sendSuccess(reply, await getCityInfo(scope), 'City info retrieved');
  });

  app.get('/profile', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveCitySettingsScope(Number(request.authUser!.sub));
    return sendSuccess(reply, await getCityAdminProfile(scope), 'City Admin profile retrieved');
  });

  app.patch('/profile', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveCitySettingsScope(Number(request.authUser!.sub));
    const input = parseOrThrow(updateProfileSchema, request.body);
    return sendSuccess(reply, await updateCityAdminProfile(scope, input), 'Profile updated');
  });

  app.post('/profile/change-password', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveCitySettingsScope(Number(request.authUser!.sub));
    const input = parseOrThrow(changePasswordSchema, request.body);
    return sendSuccess(
      reply,
      await changeCityAdminPassword(scope, input, getCurrentTokenHash(request)),
      'Password changed',
    );
  });

  app.post('/profile/2fa/setup', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveCitySettingsScope(Number(request.authUser!.sub));
    return sendSuccess(reply, await setupCityAdmin2FA(scope), '2FA setup generated');
  });

  app.post('/profile/2fa/confirm', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveCitySettingsScope(Number(request.authUser!.sub));
    const input = parseOrThrow(confirm2faSchema, request.body);
    return sendSuccess(reply, await confirmCityAdmin2FA(scope, input.totp_code), '2FA enabled');
  });

  app.post('/profile/2fa/disable', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveCitySettingsScope(Number(request.authUser!.sub));
    const input = parseOrThrow(disable2faSchema, request.body);
    return sendSuccess(reply, await disableCityAdmin2FA(scope, input), '2FA disabled');
  });

  app.get('/profile/sessions', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveCitySettingsScope(Number(request.authUser!.sub));
    return sendSuccess(
      reply,
      await listCityAdminSessions(scope, getCurrentTokenHash(request)),
      'Sessions retrieved',
    );
  });

  app.delete('/profile/sessions/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveCitySettingsScope(Number(request.authUser!.sub));
    const { id } = parseOrThrow(idParamSchema, request.params);
    return sendSuccess(
      reply,
      await revokeCityAdminSession(scope, id, getCurrentTokenHash(request)),
      'Session logged out',
    );
  });

  app.post('/profile/logout-all', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveCitySettingsScope(Number(request.authUser!.sub));
    return sendSuccess(
      reply,
      await revokeAllOtherCityAdminSessions(scope, getCurrentTokenHash(request)),
      'All other sessions logged out',
    );
  });
}
